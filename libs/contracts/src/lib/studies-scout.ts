import { z } from 'zod';
import {
  LEARNING_PATHS,
  pathSteps,
  type LearningPath,
  type PathStep,
  type StepKind,
  type StudyTopic,
} from './studies-paths.js';

/*
 * The resource scout of Studies (AI tool `studies.resource-scout`): it keeps
 * the resources of every path you follow current. It scans the stage you
 * are on and the next one when you start following a path, then every few
 * months, within a number of scans a month (Settings), the most overdue path
 * first; you can stop it for one path. Each scan:
 *
 * - suggests fresh resources for each step, which you pin or dismiss;
 * - checks the resources you pinned and flags the outdated ones;
 * - marks each step fast-moving or evergreen, so only fast-moving steps
 *   insist on recent sources;
 * - may propose a change to the path's outline (a step to add, one to
 *   retire), which changes nothing until you accept it.
 *
 * With the tool off, the hand-picked resources of each path stay, and so
 * does everything you pinned.
 */

export const STUDY_SCOUT_TOOL = 'studies.resource-scout';

/**
 * The most scans the scout starts in a calendar month, over every path it
 * watches: each one searches the web, so this is what bounds its cost.
 */
export const STUDY_SCOUT_BUDGET_SETTING = 'studies.scout-monthly-scans';
export const STUDY_SCOUT_BUDGETS = [1, 2, 4, 6, 8, 12] as const;
export const STUDY_SCOUT_BUDGET_DEFAULT = 4;
/** How often the scout scans: `auto`, or a number of months. */
export const STUDY_SCOUT_CADENCE_SETTING = 'studies.scout-cadence';
export const STUDY_SCOUT_CADENCES = ['auto', '1', '2', '3', '6', '12'] as const;
export type StudyScoutCadence = (typeof STUDY_SCOUT_CADENCES)[number];

/** Topics that change fast enough to scan every two months; the rest every six. */
export const FAST_MOVING_TOPICS: readonly StudyTopic[] = [
  'ai',
  'ai-internals',
  'frameworks',
  'infrastructure',
];

/** Months between two scans of a path. */
export function scoutCadenceMonths(
  cadence: string,
  topic: StudyTopic | null,
): number {
  const months = Number(cadence);
  if (Number.isInteger(months) && months > 0) return months;
  return topic && FAST_MOVING_TOPICS.includes(topic) ? 2 : 6;
}

/** The date a scan is due: `months` after the last one (YYYY-MM-DD). */
export function nextScanOn(lastScanOn: string, months: number): string {
  const [y, m, d] = lastScanOn.slice(0, 10).split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// What the scout trusts: sources first, content farms never, fresh when fast
// ---------------------------------------------------------------------------

/**
 * Months a fast-moving resource stays current: older dated material is
 * dropped, whatever the model says. Evergreen steps keep their classics.
 */
export const SCOUT_FRESH_MONTHS = 18;

/**
 * Sites the scout never suggests, and the web search never returns: content
 * farms, SEO tutorials, copies of other sites' docs, paywalls, forums and
 * social posts. A domain also covers its subdomains.
 */
export const SCOUT_BLOCKED_DOMAINS: readonly string[] = [
  'medium.com',
  'towardsdatascience.com',
  'dev.to',
  'hashnode.dev',
  'geeksforgeeks.org',
  'w3schools.com',
  'tutorialspoint.com',
  'javatpoint.com',
  'analyticsvidhya.com',
  'simplilearn.com',
  'datacamp.com',
  'sourceforge.net',
  'mintlify.com',
  'unpkg.com',
  'jsdelivr.net',
  'scribd.com',
  'slideshare.net',
  'coursehero.com',
  'quora.com',
  'reddit.com',
  'linkedin.com',
  'x.com',
  'twitter.com',
  'facebook.com',
  'pinterest.com',
  'intercom.help',
];

/**
 * The primary sources of each fast-moving topic: official docs, specs and
 * the engineering blogs of the people who build the tools. The scout starts
 * from them and lists their material first. A path may name its own.
 */
export const SCOUT_TOPIC_SOURCES: Partial<
  Record<StudyTopic, readonly string[]>
> = {
  ai: [
    'docs.claude.com',
    'platform.claude.com',
    'code.claude.com',
    'anthropic.com',
    'claude.com',
    'modelcontextprotocol.io',
    'agentskills.io',
    'github.com/anthropics',
    'github.com/modelcontextprotocol',
    'platform.openai.com',
    'openai.github.io',
    'ai.google.dev',
    'docs.langchain.com',
    'a2a-protocol.org',
    'opentelemetry.io',
    'owasp.org',
    'genai.owasp.org',
    'simonwillison.net',
  ],
  'ai-internals': [
    'anthropic.com',
    'transformer-circuits.pub',
    'arxiv.org',
    'huggingface.co',
    'karpathy.ai',
    'distill.pub',
  ],
  frameworks: [
    'angular.dev',
    'blog.angular.dev',
    'nx.dev',
    'nodejs.org',
    'docs.nestjs.com',
    'developer.mozilla.org',
    'web.dev',
    'typescriptlang.org',
  ],
  infrastructure: [
    'kubernetes.io',
    'docs.docker.com',
    'postgresql.org',
    'opentelemetry.io',
    'docs.github.com',
    'cloud.google.com',
    'docs.aws.amazon.com',
    'learn.microsoft.com',
  ],
};

/** The sources the scout starts from for a path: its own, else its topic's. */
export function scoutSources(
  path: Pick<LearningPath, 'topic' | 'sources'>,
): readonly string[] {
  return path.sources?.length
    ? path.sources
    : (SCOUT_TOPIC_SOURCES[path.topic] ?? []);
}

/** Whether `url` is on one of the `sources` (a host, or a host and path prefix). */
export function fromSource(url: string, sources: readonly string[]): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const where = `${host}${u.pathname.toLowerCase()}`;
  return sources.some((source) => {
    const s = source.toLowerCase().replace(/^www\./, '');
    const [sHost, ...rest] = s.split('/');
    const hostOk = host === sHost || host.endsWith(`.${sHost}`);
    if (!rest.length) return hostOk;
    return hostOk && where.startsWith(`${host}/${rest.join('/')}`);
  });
}

/** Whether the scout must never suggest `url` (SCOUT_BLOCKED_DOMAINS). */
export function blockedSource(url: string): boolean {
  return fromSource(url, SCOUT_BLOCKED_DOMAINS);
}

const TRACKING_PARAMS = new Set([
  'ref',
  'ref_src',
  'from',
  'via',
  'source',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'shem',
  'cam',
]);

/** The address without tracking parameters (utm_*, ref, from…). */
export function cleanUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    for (const key of [...u.searchParams.keys()])
      if (key.startsWith('utm_') || TRACKING_PARAMS.has(key.toLowerCase()))
        u.searchParams.delete(key);
    return u.toString();
  } catch {
    return url.trim();
  }
}

/** The first day of the month `months` before `today` (YYYY-MM-DD). */
export function freshSince(today: string, months = SCOUT_FRESH_MONTHS): string {
  const [y, m] = today.slice(0, 10).split('-').map(Number);
  const since = new Date(Date.UTC(y, m - 1 - months, 1));
  return since.toISOString().slice(0, 10);
}

/**
 * Why a resource the scout found is not good enough to suggest, or null
 * when it is. On a fast-moving step a dated resource must be recent, and an
 * article or video must carry its date: docs, courses and repositories are
 * kept up to date by their owners, so they may go without one.
 */
export function scoutRejects(
  resource: {
    url: string;
    kind: ScoutResourceKind;
    publishedOn: string | null;
  },
  pace: StepPace,
  today: string,
): string | null {
  if (blockedSource(resource.url)) return 'blocked site';
  if (pace !== 'fast') return null;
  if (resource.publishedOn) {
    const on =
      resource.publishedOn.length === 7
        ? `${resource.publishedOn}-01`
        : resource.publishedOn;
    return on < freshSince(today) ? 'outdated' : null;
  }
  return resource.kind === 'article' || resource.kind === 'video'
    ? 'undated'
    : null;
}

// ---------------------------------------------------------------------------
// What the scout keeps
// ---------------------------------------------------------------------------

export const STEP_PACES = ['fast', 'evergreen'] as const;
export type StepPace = (typeof STEP_PACES)[number];
export const STEP_PACE_LABELS: Record<StepPace, string> = {
  fast: 'Fast-moving',
  evergreen: 'Evergreen',
};

export const SCOUT_RESOURCE_KINDS = [
  'docs',
  'article',
  'video',
  'course',
  'book',
  'repo',
  'other',
] as const;
export type ScoutResourceKind = (typeof SCOUT_RESOURCE_KINDS)[number];
export const SCOUT_RESOURCE_KIND_LABELS: Record<ScoutResourceKind, string> = {
  docs: 'Docs',
  article: 'Article',
  video: 'Video',
  course: 'Course',
  book: 'Book',
  repo: 'Repository',
  other: 'Link',
};

/** suggested: new from a scan. pinned: you keep it. dismissed: never again. */
export const SCOUT_RESOURCE_STATUSES = [
  'suggested',
  'pinned',
  'dismissed',
] as const;
export type ScoutResourceStatus = (typeof SCOUT_RESOURCE_STATUSES)[number];

export interface ScoutResourceDto {
  id: string;
  pathId: string;
  stepId: string;
  title: string;
  url: string;
  kind: ScoutResourceKind;
  /** YYYY-MM or YYYY-MM-DD, when the source says. */
  publishedOn: string | null;
  free: boolean;
  /** Why the scout picked it, in one line. */
  why: string;
  status: Exclude<ScoutResourceStatus, 'dismissed'>;
  /** Set on a pinned resource the last scan found outdated: why. */
  outdated: string | null;
  foundAt: string;
}

export const OUTLINE_CHANGE_KINDS = ['add-step', 'retire-step'] as const;
export type OutlineChangeKind = (typeof OUTLINE_CHANGE_KINDS)[number];
export const OUTLINE_DECISIONS = ['accepted', 'declined'] as const;
export type OutlineDecision = (typeof OUTLINE_DECISIONS)[number];

/** A change to a path's outline the scout proposes; nothing changes until you accept. */
export interface OutlineChangeDto {
  id: string;
  pathId: string;
  kind: OutlineChangeKind;
  stageId: string;
  /** The step to retire, or the id the new step gets. */
  stepId: string;
  /** The new step (add-step); null for a retirement. */
  title: string | null;
  detail: string | null;
  outcome: string | null;
  stepKind: StepKind | null;
  hours: number | null;
  reason: string;
  status: 'proposed' | OutlineDecision;
  createdAt: string;
}

export type ScoutScanReason = 'subject' | 'schedule' | 'manual';
export type ScoutScanStatus = 'running' | 'done' | 'error';

export interface ScoutScanDto {
  id: string;
  pathId: string;
  reason: ScoutScanReason;
  status: ScoutScanStatus;
  /** The steps it scanned. */
  stepIds: string[];
  found: number;
  flagged: number;
  proposed: number;
  error: string | null;
  model: string | null;
  startedAt: string;
  finishedAt: string | null;
}

/** The scout's part of the Studies overview. */
/** How the scout keeps one of the paths you follow current. */
export interface ScoutWatchDto {
  pathId: string;
  /** false when you stopped it for this path. */
  watching: boolean;
  /** Months between its scans (the cadence, by its topic). */
  cadenceMonths: number;
  /** When it is next due (YYYY-MM-DD); today when never scanned; null when not watched. */
  nextScanOn: string | null;
  /** Its latest scan. */
  lastScan: ScoutScanDto | null;
}

export interface StudyScoutDto {
  cadence: StudyScoutCadence;
  /** Every path you follow, watched or not, in catalogue order. */
  watched: ScoutWatchDto[];
  /** The most scans a calendar month (Settings), and those started this month. */
  monthlyScans: number;
  scansThisMonth: number;
  /** Whether a scan can call Claude now (key and Settings switches). */
  ai: boolean;
  /** The latest scan of any path. */
  lastScan: ScoutScanDto | null;
  /** Every resource found and not dismissed, of every path. */
  resources: ScoutResourceDto[];
  /** Proposed outline changes, waiting for you. */
  proposals: OutlineChangeDto[];
  /** Fast-moving or evergreen, per step the scout has scanned. */
  paces: Record<string, StepPace>;
}

/** Refresh now, for one path you follow. */
export const scoutScanRequestSchema = z.object({
  pathId: z.string().min(1).max(60),
});
export type ScoutScanRequest = z.input<typeof scoutScanRequestSchema>;

export const scoutResourceRequestSchema = z.object({
  status: z.enum(['pinned', 'dismissed']),
});
export type ScoutResourceRequest = z.input<typeof scoutResourceRequestSchema>;

export const outlineDecisionRequestSchema = z.object({
  decision: z.enum(OUTLINE_DECISIONS),
});
export type OutlineDecisionRequest = z.input<
  typeof outlineDecisionRequestSchema
>;

// ---------------------------------------------------------------------------
// What the model returns (structured output of the format step)
// ---------------------------------------------------------------------------

export const scoutOutputSchema = z.object({
  steps: z.array(
    z.object({
      stepId: z.string(),
      pace: z.enum(STEP_PACES),
      resources: z.array(
        z.object({
          title: z.string(),
          url: z.string(),
          kind: z.enum(SCOUT_RESOURCE_KINDS),
          publishedOn: z.string().nullable(),
          free: z.boolean(),
          why: z.string(),
        }),
      ),
    }),
  ),
  pinned: z.array(
    z.object({
      url: z.string(),
      outdated: z.boolean(),
      reason: z.string().nullable(),
    }),
  ),
  outline: z.array(
    z.object({
      kind: z.enum(OUTLINE_CHANGE_KINDS),
      stageId: z.string(),
      stepId: z.string().nullable(),
      title: z.string().nullable(),
      detail: z.string().nullable(),
      outcome: z.string().nullable(),
      stepKind: z.enum(['learn', 'build', 'practice']).nullable(),
      hours: z.number().nullable(),
      reason: z.string(),
    }),
  ),
});
export type ScoutOutput = z.infer<typeof scoutOutputSchema>;

// ---------------------------------------------------------------------------
// The paths with the outline changes you accepted
// ---------------------------------------------------------------------------

/** An accepted outline change, as the catalogue applies it. */
export type AcceptedOutlineChange = Pick<
  OutlineChangeDto,
  | 'pathId'
  | 'kind'
  | 'stageId'
  | 'stepId'
  | 'title'
  | 'detail'
  | 'outcome'
  | 'stepKind'
  | 'hours'
>;

/**
 * The learning paths as you study them: LEARNING_PATHS, with the steps you
 * accepted added at the end of their stage and the ones you retired left
 * out. Your progress stays keyed by step id, so a retired step's progress
 * is kept, only no longer counted.
 */
export function applyOutlineChanges(
  changes: readonly AcceptedOutlineChange[],
  base: readonly LearningPath[] = LEARNING_PATHS,
): LearningPath[] {
  if (!changes.length) return [...base];
  return base.map((path) => {
    const mine = changes.filter((c) => c.pathId === path.id);
    if (!mine.length) return path;
    const retired = new Set(
      mine.filter((c) => c.kind === 'retire-step').map((c) => c.stepId),
    );
    // A step you already have (you edited the path after accepting it) is not added twice.
    const have = new Set(pathSteps(path).map((s) => s.id));
    return {
      ...path,
      stages: path.stages.map((stage) => {
        const added: PathStep[] = mine
          .filter(
            (c) =>
              c.kind === 'add-step' &&
              c.stageId === stage.id &&
              !have.has(c.stepId),
          )
          .map((c) => ({
            id: c.stepId,
            title: c.title ?? 'New step',
            kind: c.stepKind ?? 'learn',
            hours: c.hours ?? 2,
            detail: c.detail ?? '',
            outcome: c.outcome ?? '',
            resources: [],
          }));
        return {
          ...stage,
          steps: [...stage.steps, ...added].filter((s) => !retired.has(s.id)),
        };
      }),
    };
  });
}

/**
 * The stages a scan covers: the one with your next step and the one after
 * (the first two of a path you have not started). Resources for a stage
 * months away would be stale by the time you reach it.
 */
export function stagesToScan(
  path: LearningPath,
  done: ReadonlySet<string>,
): LearningPath['stages'][number][] {
  const current = path.stages.findIndex((stage) =>
    stage.steps.some((step) => !done.has(step.id)),
  );
  if (current < 0) return path.stages.slice(-1);
  return path.stages.slice(current, current + 2);
}

/** The id a step added by the scout gets: `<path>.<stage>.scout-<slug>`. */
export function scoutStepId(
  pathId: string,
  stageId: string,
  title: string,
  taken: ReadonlySet<string>,
): string {
  const slug =
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'step';
  const base = `${pathId}.${stageId}.scout-${slug}`;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}
