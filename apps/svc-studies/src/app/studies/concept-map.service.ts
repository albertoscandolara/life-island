import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ServiceDb } from '@life-island/be-common';
import {
  conceptKey,
  learningPath,
  pathSteps,
  type ConceptDraftDto,
  type ConceptMapDto,
  type ConceptMerge,
  type ConceptUpdate,
} from '@life-island/contracts';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { SERVICE_DB } from '../config.js';
import { conceptLinks, concepts, stepProgress } from '../db/schema.js';
import { ConceptCoach } from './concept-coach.js';
import {
  conceptDto,
  conceptLinkDto,
  planMerge,
  type MapEntry,
} from './concept-map.js';
import { findStep, stepMaterial } from './recall.js';
import { ResourceScout } from './resource-scout.js';

type MergeRequest = ConceptMerge;
type UpdateRequest = ConceptUpdate;

/**
 * The concept map of each path: its concepts, their links and the draft. A
 * step you mark done adds its core concepts (when the draft is on); Rebuild
 * drafts the map again from your completed steps. Claude's work on a map runs
 * one job at a time, in the background, and the map says while it does.
 */
@Injectable()
export class ConceptMapService {
  private readonly logger = new Logger(ConceptMapService.name);
  /** The job running or waiting on each path's map. */
  private readonly jobs = new Map<string, Promise<void>>();

  constructor(
    @Inject(SERVICE_DB) private readonly svc: ServiceDb,
    @Inject(ResourceScout) private readonly scout: ResourceScout,
    @Inject(ConceptCoach) private readonly coach: ConceptCoach,
  ) {}

  private get db() {
    return this.svc.db;
  }

  async map(pathId: string): Promise<ConceptMapDto> {
    await this.requirePath(pathId);
    const [conceptRows, linkRows, ai] = await Promise.all([
      this.db
        .select()
        .from(concepts)
        .where(eq(concepts.pathId, pathId))
        .orderBy(asc(concepts.createdAt), asc(concepts.name)),
      this.db
        .select()
        .from(conceptLinks)
        .where(eq(conceptLinks.pathId, pathId))
        .orderBy(asc(conceptLinks.createdAt)),
      this.coach.usesAi(),
    ]);
    return {
      pathId,
      concepts: conceptRows.map(conceptDto),
      links: linkRows.map(conceptLinkDto),
      ai,
      building: this.jobs.has(pathId),
    };
  }

  /** Waits for the map's jobs (for tests and a clean shutdown). */
  async settled(pathId: string): Promise<void> {
    while (this.jobs.has(pathId)) await this.jobs.get(pathId);
  }

  /**
   * A step you completed: its core concepts join the map, linked to the
   * earlier steps' ones. Nothing when the draft is off or the step is
   * already on the map. Runs in the background.
   */
  addCompletedStep(stepId: string, pathId: string): void {
    this.enqueue(pathId, async () => {
      if (!(await this.coach.usesAi())) return;
      const [onMap] = await this.db
        .select({ id: concepts.id })
        .from(concepts)
        .where(and(eq(concepts.pathId, pathId), eq(concepts.stepId, stepId)))
        .limit(1);
      if (onMap) return;
      await this.addStep(stepId);
    });
  }

  /**
   * Drafts the map again from your completed steps, in the path's order: the
   * concepts Claude added go, the ones you added yourself stay. Runs in the
   * background; the map says it is building until it is done.
   */
  async rebuild(pathId: string): Promise<ConceptMapDto> {
    const path = learningPath(pathId, await this.scout.catalogue());
    if (!path) throw new NotFoundException('Path not found');
    if (!(await this.coach.usesAi()))
      throw new ServiceUnavailableException(
        'Rebuilding the map needs the concept map draft on in Settings → AI tools, and a Claude API key.',
      );
    const done = await this.db
      .select({ stepId: stepProgress.stepId })
      .from(stepProgress)
      .where(
        and(eq(stepProgress.pathId, pathId), eq(stepProgress.status, 'done')),
      );
    const doneIds = new Set(done.map((d) => d.stepId));
    const order = pathSteps(path)
      .map((s) => s.id)
      .filter((id) => doneIds.has(id));
    this.enqueue(pathId, async () => {
      // Links go with their concepts (on delete cascade).
      await this.db
        .delete(concepts)
        .where(and(eq(concepts.pathId, pathId), eq(concepts.ai, true)));
      for (const stepId of order) await this.addStep(stepId);
    });
    return this.map(pathId);
  }

  /** Drafts one step against the map and keeps the draft. */
  private async addStep(stepId: string): Promise<void> {
    try {
      const draft = await this.draft(stepId);
      if (!draft.concepts.length && !draft.links.length) return;
      const found = findStep(stepId, await this.scout.catalogue());
      if (!found) return;
      await this.merge(found.path.id, {
        stepId,
        concepts: draft.concepts.map((c) => ({ name: c.name, note: c.note })),
        links: draft.links,
        ai: true,
      });
    } catch (error) {
      this.logger.warn(`Concepts of ${stepId} not added: ${String(error)}`);
    }
  }

  private enqueue(pathId: string, job: () => Promise<void>): void {
    const before = this.jobs.get(pathId) ?? Promise.resolve();
    const next = before
      .then(job)
      .catch((error: unknown) =>
        this.logger.warn(`Concept map job failed: ${String(error)}`),
      )
      .finally(() => {
        if (this.jobs.get(pathId) === next) this.jobs.delete(pathId);
      });
    this.jobs.set(pathId, next);
  }

  /** Adds concepts and links by name; a name already on the map is reused. */
  async merge(pathId: string, request: MergeRequest): Promise<ConceptMapDto> {
    await this.requirePath(pathId, request.stepId ?? null);
    await this.svc.db.transaction(async (tx) => {
      const existing = await tx
        .select({
          id: concepts.id,
          nameKey: concepts.nameKey,
          note: concepts.note,
        })
        .from(concepts)
        .where(eq(concepts.pathId, pathId));
      const plan = planMerge(existing, request);
      const ids = new Map(existing.map((c) => [c.nameKey, c.id]));
      if (plan.add.length) {
        const added = await tx
          .insert(concepts)
          .values(
            plan.add.map((c) => ({
              pathId,
              stepId: request.stepId ?? null,
              name: c.name,
              nameKey: c.nameKey,
              note: c.note,
              ai: request.ai,
            })),
          )
          .returning({ id: concepts.id, nameKey: concepts.nameKey });
        for (const c of added) ids.set(c.nameKey, c.id);
      }
      for (const n of plan.notes)
        await tx
          .update(concepts)
          .set({ note: n.note, updatedAt: new Date() })
          .where(eq(concepts.id, n.id));
      const links = plan.links.flatMap((l) => {
        const fromId = ids.get(l.fromKey);
        const toId = ids.get(l.toKey);
        return fromId && toId
          ? [{ pathId, fromId, toId, label: l.label, ai: request.ai }]
          : [];
      });
      if (links.length)
        await tx
          .insert(conceptLinks)
          .values(links)
          .onConflictDoUpdate({
            target: [conceptLinks.fromId, conceptLinks.toId],
            set: { label: sql`excluded.label` },
          });
    });
    return this.map(pathId);
  }

  async update(id: string, request: UpdateRequest): Promise<void> {
    const [row] = await this.db
      .select()
      .from(concepts)
      .where(eq(concepts.id, id));
    if (!row) throw new NotFoundException('Concept not found');
    await this.requirePath(row.pathId, request.stepId ?? null);
    const nameKey = conceptKey(request.name);
    const [clash] = await this.db
      .select({ id: concepts.id })
      .from(concepts)
      .where(
        and(
          eq(concepts.pathId, row.pathId),
          eq(concepts.nameKey, nameKey),
          ne(concepts.id, id),
        ),
      );
    if (clash)
      throw new BadRequestException(
        `“${request.name}” is already on this map.`,
      );
    await this.db
      .update(concepts)
      .set({
        name: request.name,
        nameKey,
        note: request.note,
        stepId: request.stepId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(concepts.id, id));
  }

  /** Removes a concept and the links that touch it. */
  async remove(id: string): Promise<void> {
    const removed = await this.db
      .delete(concepts)
      .where(eq(concepts.id, id))
      .returning({ id: concepts.id });
    if (!removed.length) throw new NotFoundException('Concept not found');
  }

  async removeLink(id: string): Promise<void> {
    const removed = await this.db
      .delete(conceptLinks)
      .where(eq(conceptLinks.id, id))
      .returning({ id: conceptLinks.id });
    if (!removed.length) throw new NotFoundException('Link not found');
  }

  /** The draft (AI tool) for one step: nothing is saved until you keep it. */
  async draft(stepId: string): Promise<ConceptDraftDto> {
    const found = findStep(stepId, await this.scout.catalogue());
    if (!found) throw new NotFoundException('Step not found');
    const [progress, rows] = await Promise.all([
      this.db
        .select({ notes: stepProgress.notes })
        .from(stepProgress)
        .where(eq(stepProgress.stepId, stepId)),
      this.db
        .select({ name: concepts.name, stepId: concepts.stepId })
        .from(concepts)
        .where(eq(concepts.pathId, found.path.id))
        .orderBy(asc(concepts.createdAt))
        .limit(200),
    ]);
    const titles = new Map(
      pathSteps(found.path).map((s) => [s.id, s.title] as const),
    );
    const existing: MapEntry[] = rows.map((r) => ({
      name: r.name,
      step: (r.stepId && titles.get(r.stepId)) || null,
    }));
    const draft = await this.coach.draft(
      stepMaterial(found.path, found.stage, found.step),
      progress[0]?.notes ?? null,
      existing,
    );
    return { stepId, ...draft };
  }

  /** A path of yours, and a step of it when one is given. */
  private async requirePath(
    pathId: string,
    stepId: string | null = null,
  ): Promise<void> {
    const path = learningPath(pathId, await this.scout.catalogue());
    if (!path) throw new NotFoundException('Path not found');
    if (
      stepId &&
      !path.stages.some((stage) => stage.steps.some((s) => s.id === stepId))
    )
      throw new BadRequestException('That step is not on this path.');
  }
}
