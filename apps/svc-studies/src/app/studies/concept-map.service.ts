import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ServiceDb } from '@life-island/be-common';
import {
  conceptKey,
  learningPath,
  type ConceptDraftDto,
  type ConceptMapDto,
  type ConceptMerge,
  type ConceptUpdate,
} from '@life-island/contracts';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { SERVICE_DB } from '../config.js';
import { conceptLinks, concepts, stepProgress } from '../db/schema.js';
import { ConceptCoach } from './concept-coach.js';
import { conceptDto, conceptLinkDto, planMerge } from './concept-map.js';
import { findStep, stepMaterial } from './recall.js';
import { ResourceScout } from './resource-scout.js';

type MergeRequest = ConceptMerge;
type UpdateRequest = ConceptUpdate;

/** The concept map of each path: its concepts, their links and the draft. */
@Injectable()
export class ConceptMapService {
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
    };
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
    const [progress, names] = await Promise.all([
      this.db
        .select({ notes: stepProgress.notes })
        .from(stepProgress)
        .where(eq(stepProgress.stepId, stepId)),
      this.db
        .select({ name: concepts.name })
        .from(concepts)
        .where(eq(concepts.pathId, found.path.id))
        .orderBy(asc(concepts.createdAt))
        .limit(200),
    ]);
    const draft = await this.coach.draft(
      stepMaterial(found.path, found.stage, found.step),
      progress[0]?.notes ?? null,
      names.map((n) => n.name),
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
