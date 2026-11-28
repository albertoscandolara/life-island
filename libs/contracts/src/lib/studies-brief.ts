import { z } from 'zod';

/*
 * The weekly AI brief of Studies (AI tool `studies.weekly-brief`): once a
 * week it searches the web for what changed in the topics of the paths you
 * follow (a model, a release, a tool, a practice) and writes a short brief,
 * each item with one thing to try, tied to a step of yours when one fits.
 */

export const STUDY_BRIEF_TOOL = 'studies.weekly-brief';

/** The most items one brief carries. */
export const BRIEF_MAX_ITEMS = 6;

export const BRIEF_KINDS = [
  'release',
  'model',
  'tool',
  'practice',
  'learning',
] as const;
export type BriefKind = (typeof BRIEF_KINDS)[number];

export const BRIEF_KIND_LABELS: Record<BriefKind, string> = {
  release: 'Release',
  model: 'Model',
  tool: 'Tool',
  practice: 'Practice',
  learning: 'To learn from',
};

export interface StudyBriefItemDto {
  kind: BriefKind;
  pathId: string | null;
  title: string;
  /** What changed, in two sentences at most. */
  whatChanged: string;
  /** Why it matters to you, in one sentence. */
  why: string;
  url: string | null;
  /** One concrete thing to try. */
  action: string;
  /** The step it fits, when one does. */
  stepId: string | null;
}

export interface StudyBriefDto {
  id: string;
  /** The Monday of the week it covers. */
  weekOf: string;
  items: StudyBriefItemDto[];
  createdAt: string;
  model: string;
}

export interface StudyBriefStatusDto {
  /** The latest brief, if any. */
  latest: StudyBriefDto | null;
  /** Whether a brief is being written now. */
  running: boolean;
  /** Whether the brief can call Claude now (key, switches, budget). */
  ai: boolean;
}

/** What the model returns (structured output of the format step). */
export const weeklyBriefOutputSchema = z.object({
  items: z.array(
    z.object({
      kind: z.enum(BRIEF_KINDS),
      pathId: z.string().nullable(),
      title: z.string(),
      whatChanged: z.string(),
      why: z.string(),
      url: z.string().nullable(),
      action: z.string(),
      stepId: z.string().nullable(),
    }),
  ),
});
export type WeeklyBriefOutput = z.infer<typeof weeklyBriefOutputSchema>;

/** The Monday of the week of `date` (YYYY-MM-DD). */
export function weekOf(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}
