import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { AiToolDescription, ServiceDb } from '@life-island/be-common';
import {
  AiAssistant,
  describeAiSteps,
  type AiAssistantStep,
} from '@life-island/be-nest';
import {
  STUDY_BRIEF_TOOL,
  weekOf,
  weeklyBriefOutputSchema,
  type LearningPath,
  type StudyBriefDto,
  type StudyBriefStatusDto,
} from '@life-island/contracts';
import { and, desc, eq, gte } from 'drizzle-orm';
import { CONFIG, SERVICE_DB, type StudiesConfig } from '../config.js';
import {
  pathProgress,
  stepProgress,
  studyBriefs,
  type StudyBriefRow,
} from '../db/schema.js';
import {
  BRIEF_FORMAT,
  BRIEF_RESEARCH,
  briefItems,
  briefRequest,
} from './brief.js';
import { ResourceScout } from './resource-scout.js';
import { localToday } from './today.js';

const SERVICE = 'svc-studies';
/** How often the scheduler looks whether this week's brief is written. */
const TICK_MS = 60 * 60_000;
/** A brief still "running" after this long was cut off (a restart). */
const STALE_MS = 30 * 60_000;
/** After a failed brief, wait this long before trying again. */
const RETRY_AFTER_MS = 12 * 3600_000;

const RESEARCH_STEP: AiAssistantStep = {
  stepId: 'research',
  label: 'Search the week',
  system: BRIEF_RESEARCH,
  userTemplate:
    'Today: {date}\n\n<paths>\n{each path you follow: id, name, topic, the stage you are on and its step ids}\n</paths>',
  outputFormat: null,
  effort: 'medium',
  maxTokens: 12000,
  tools: ['web_search (up to 8 searches)'],
};

const FORMAT_STEP: AiAssistantStep = {
  stepId: 'format',
  label: 'Write the brief',
  system: BRIEF_FORMAT,
  userTemplate: '{the same request}\n\n<notes>\n{the research notes}\n</notes>',
  outputFormat: 'weeklyBriefOutput',
  effort: 'low',
  maxTokens: 6000,
};

/**
 * The weekly brief (AI tool studies.weekly-brief): once a week, what changed
 * in the topics of the paths you follow, each item with one thing to try.
 * Written by the scheduler in the first hour it finds none for the week, or
 * when you ask for it.
 */
@Injectable()
export class WeeklyBrief implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WeeklyBrief.name);
  private readonly ai: AiAssistant;
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;

  constructor(
    @Inject(CONFIG) private readonly config: StudiesConfig,
    @Inject(SERVICE_DB) private readonly svc: ServiceDb,
    @Inject(ResourceScout) private readonly scout: ResourceScout,
  ) {
    this.ai = new AiAssistant({
      toolId: STUDY_BRIEF_TOOL,
      service: SERVICE,
      apiKey: config.anthropicApiKey,
      defaultModel: config.coachModel,
      svc,
    });
  }

  private get db() {
    return this.svc.db;
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.ai.describe([RESEARCH_STEP, FORMAT_STEP]);
    if (!this.config.scoutSchedule) return;
    const tick = () =>
      void this.tick().catch((error: unknown) =>
        this.logger.warn(`Weekly brief check failed: ${String(error)}`),
      );
    this.first = setTimeout(tick, 60_000);
    this.timer = setInterval(tick, TICK_MS);
    this.first.unref();
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  usesAi(): Promise<boolean> {
    return this.ai.active();
  }

  async status(): Promise<StudyBriefStatusDto> {
    const [rows, ai] = await Promise.all([
      this.db
        .select()
        .from(studyBriefs)
        .orderBy(desc(studyBriefs.startedAt))
        .limit(5),
      this.ai.active(),
    ]);
    const done = rows.find((r) => r.status === 'done');
    return {
      latest: done ? briefDto(done) : null,
      running: rows.some((r) => this.isRunning(r)),
      ai,
    };
  }

  /** Writes this week's brief when it is due: none yet, none running, no recent failure. */
  async tick(now = new Date()): Promise<string | null> {
    if (!(await this.ai.active())) return null;
    const week = weekOf(localToday(undefined, now));
    const rows = await this.db
      .select()
      .from(studyBriefs)
      .where(gte(studyBriefs.weekOf, week));
    if (rows.some((r) => r.status === 'done' || this.isRunning(r, now)))
      return null;
    if (
      rows.some(
        (r) =>
          r.status === 'error' &&
          now.getTime() - r.startedAt.getTime() < RETRY_AFTER_MS,
      )
    )
      return null;
    if (!(await this.followed()).length) return null;
    return this.write(now);
  }

  /** Writes a brief now (you asked for it). */
  async refresh(): Promise<{ id: string }> {
    if (!(await this.ai.active()))
      throw new ServiceUnavailableException(
        this.ai.configured
          ? 'The weekly brief is turned off in Settings → AI tools. Turn it on there to get one.'
          : 'The weekly brief searches the web with the Claude API: set ANTHROPIC_API_KEY in .env and restart svc-studies.',
      );
    const running = await this.db
      .select()
      .from(studyBriefs)
      .where(eq(studyBriefs.status, 'running'));
    if (running.some((r) => this.isRunning(r)))
      throw new ConflictException('A brief is being written already.');
    if (!(await this.followed()).length)
      throw new ConflictException(
        'Follow a path first: the brief covers the topics of the paths you follow.',
      );
    const id = await this.write(new Date(), false);
    return { id };
  }

  private isRunning(row: StudyBriefRow, now = new Date()): boolean {
    return (
      row.status === 'running' &&
      now.getTime() - row.startedAt.getTime() < STALE_MS
    );
  }

  private async followed(): Promise<LearningPath[]> {
    const [rows, catalogue] = await Promise.all([
      this.db
        .select({ pathId: pathProgress.pathId })
        .from(pathProgress)
        .where(eq(pathProgress.status, 'following')),
      this.scout.catalogue(),
    ]);
    const ids = new Set(rows.map((r) => r.pathId));
    return catalogue.filter((p) => ids.has(p.id));
  }

  /** Starts a brief; waits for it when `wait`, else lets it run. */
  private async write(now: Date, wait = true): Promise<string> {
    const today = localToday(undefined, now);
    const [row] = await this.db
      .insert(studyBriefs)
      .values({ weekOf: weekOf(today), status: 'running', startedAt: now })
      .returning({ id: studyBriefs.id });
    const job = this.run(row.id, today);
    if (wait) await job;
    else
      job.catch((error: unknown) =>
        this.logger.warn(`Weekly brief failed: ${String(error)}`),
      );
    return row.id;
  }

  private async run(id: string, today: string): Promise<void> {
    try {
      const paths = await this.followed();
      const done = await this.db
        .select({ stepId: stepProgress.stepId })
        .from(stepProgress)
        .where(eq(stepProgress.status, 'done'));
      const user = briefRequest({
        today,
        paths,
        done: new Set(done.map((d) => d.stepId)),
      });
      let notes = '';
      const { output, model } = await this.ai.research({
        research: { step: RESEARCH_STEP, user, maxSearches: 8 },
        format: {
          step: FORMAT_STEP,
          user: (found) => {
            notes = found;
            return `${user}\n\n<notes>\n${found}\n</notes>`;
          },
          output: weeklyBriefOutputSchema,
        },
      });
      await this.db
        .update(studyBriefs)
        .set({
          status: 'done',
          items: briefItems(output, notes, paths),
          model,
          finishedAt: new Date(),
        })
        .where(and(eq(studyBriefs.id, id), eq(studyBriefs.status, 'running')));
    } catch (error) {
      await this.db
        .update(studyBriefs)
        .set({
          status: 'error',
          error: String(error).slice(0, 500),
          finishedAt: new Date(),
        })
        .where(eq(studyBriefs.id, id));
      throw error;
    }
  }
}

function briefDto(row: StudyBriefRow): StudyBriefDto {
  return {
    id: row.id,
    weekOf: row.weekOf,
    items: row.items,
    createdAt: (row.finishedAt ?? row.startedAt).toISOString(),
    model: row.model ?? '',
  };
}

/** How the brief calls the model, as Settings' info button shows it. */
export function describeWeeklyBrief(
  config: Pick<StudiesConfig, 'coachModel'>,
  available: boolean,
): AiToolDescription[] {
  return [
    describeAiSteps(STUDY_BRIEF_TOOL, available, config.coachModel, [
      RESEARCH_STEP,
      FORMAT_STEP,
    ]),
  ];
}
