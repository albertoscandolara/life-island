import { z } from 'zod';

/*
 * Focus sessions, the Pomodoro way: a few rounds of focus, each followed by
 * a short break, and a long break after every few rounds. A session follows
 * a preset: one of Life Island's, or one of yours within the Pomodoro rules.
 * The timer runs in the browser (any page of the island shows it), and the
 * session is logged as study time with its rounds, so Studies can say when
 * and how well you focus.
 */

export interface FocusPlan {
  /** Minutes of one round of focus (a pomodoro). */
  focus: number;
  shortBreak: number;
  longBreak: number;
  /** Rounds in the session. */
  rounds: number;
  /** A long break comes after every this many rounds. */
  longEvery: number;
}

/** The Pomodoro rules a session you write keeps to. */
export const FOCUS_RULES = {
  focus: { min: 15, max: 60 },
  shortBreak: { min: 3, max: 10 },
  longBreak: { min: 15, max: 30 },
  rounds: { min: 1, max: 12 },
  longEvery: { min: 2, max: 6 },
} as const;

export interface FocusPresetDto extends FocusPlan {
  /** A default's key (`classic`), or the uuid of one of yours. */
  id: string;
  name: string;
  emoji: string;
  /** One of Life Island's: it cannot be changed or removed. */
  builtIn: boolean;
}

/** Life Island's sessions, for when you do not want to think about it. */
export const FOCUS_DEFAULTS: readonly FocusPresetDto[] = [
  {
    id: 'sprint',
    name: 'Quick sprint',
    emoji: '⚡',
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
    rounds: 1,
    longEvery: 4,
    builtIn: true,
  },
  {
    id: 'classic',
    name: 'Classic Pomodoro',
    emoji: '🍅',
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
    rounds: 4,
    longEvery: 4,
    builtIn: true,
  },
  {
    id: 'marathon',
    name: 'Study afternoon',
    emoji: '📚',
    focus: 25,
    shortBreak: 5,
    longBreak: 20,
    rounds: 8,
    longEvery: 4,
    builtIn: true,
  },
  {
    id: 'deep',
    name: 'Deep work',
    emoji: '🌊',
    focus: 50,
    shortBreak: 10,
    longBreak: 30,
    rounds: 3,
    longEvery: 4,
    builtIn: true,
  },
];

const minutes = (rule: { min: number; max: number }) =>
  z.number().int().min(rule.min).max(rule.max);

export const focusPresetRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    emoji: z.string().trim().min(1).max(8).default('🍅'),
    focus: minutes(FOCUS_RULES.focus),
    shortBreak: minutes(FOCUS_RULES.shortBreak),
    longBreak: minutes(FOCUS_RULES.longBreak),
    rounds: minutes(FOCUS_RULES.rounds),
    longEvery: minutes(FOCUS_RULES.longEvery),
  })
  .refine((p) => p.longBreak > p.shortBreak, {
    message: 'The long break is longer than the short one.',
    path: ['longBreak'],
  })
  .refine((p) => p.shortBreak * 3 <= p.focus, {
    message: 'A short break is at most a third of the focus.',
    path: ['shortBreak'],
  });
export type FocusPresetRequest = z.input<typeof focusPresetRequestSchema>;
export type FocusPresetData = z.output<typeof focusPresetRequestSchema>;

/** What a session logs on top of its minutes. */
export const focusSessionFieldsSchema = z.object({
  /** Rounds of focus you finished. */
  rounds: z.number().int().min(0).max(FOCUS_RULES.rounds.max),
  /** Rounds the session planned. */
  plannedRounds: z.number().int().min(1).max(FOCUS_RULES.rounds.max),
  /** The preset's name, as it was. */
  preset: z.string().trim().min(1).max(40),
  /** When the first focus started (ISO). */
  startedAt: z.iso.datetime({ offset: true }),
  /** What you meant to do, written before you started. */
  intention: z.string().trim().max(200).nullish(),
  /** How it went, from 1 (scattered) to 4 (in the flow); null if skipped. */
  rating: z.number().int().min(1).max(4).nullish(),
});
export type FocusSessionFields = z.input<typeof focusSessionFieldsSchema>;

/** How a session went, asked when it ends. */
export const FOCUS_RATINGS = [
  { value: 1, emoji: '😵‍💫', label: 'Scattered' },
  { value: 2, emoji: '😐', label: 'So-so' },
  { value: 3, emoji: '🙂', label: 'Good' },
  { value: 4, emoji: '🤩', label: 'In the flow' },
] as const;

// ------------------------------------------------------------- the timeline

export type FocusPhaseKind = 'focus' | 'short' | 'long';

export const FOCUS_PHASE_LABELS: Record<FocusPhaseKind, string> = {
  focus: 'Study',
  short: 'Short break',
  long: 'Long break',
};

export interface FocusPhase {
  kind: FocusPhaseKind;
  /** 1-based round this phase belongs to (a break follows its round). */
  round: number;
  /** Milliseconds from the session's start. */
  startMs: number;
  endMs: number;
}

/** Every phase of a session, in order: focus, break, focus… ending on focus. */
export function focusPhases(plan: FocusPlan): FocusPhase[] {
  const phases: FocusPhase[] = [];
  let at = 0;
  for (let round = 1; round <= plan.rounds; round++) {
    const focus = plan.focus * 60_000;
    phases.push({ kind: 'focus', round, startMs: at, endMs: at + focus });
    at += focus;
    if (round === plan.rounds) break;
    const long = round % plan.longEvery === 0;
    const pause = (long ? plan.longBreak : plan.shortBreak) * 60_000;
    phases.push({
      kind: long ? 'long' : 'short',
      round,
      startMs: at,
      endMs: at + pause,
    });
    at += pause;
  }
  return phases;
}

/** Minutes a session lasts, breaks included. */
export function focusTotalMinutes(plan: FocusPlan): number {
  return (focusPhases(plan).at(-1)?.endMs ?? 0) / 60_000;
}

export interface FocusPosition {
  /** Index in `focusPhases`, or -1 before the start. */
  index: number;
  phase: FocusPhase | null;
  /** Milliseconds left in the phase (until the start, before it). */
  leftMs: number;
  /** Share of the phase gone by, 0 to 1. */
  share: number;
  done: boolean;
  /** Focus rounds finished, and minutes of focus so far. */
  roundsDone: number;
  focusMs: number;
}

/** Where a session is after `elapsedMs` of its own time (pauses left out). */
export function focusPosition(
  phases: readonly FocusPhase[],
  elapsedMs: number,
): FocusPosition {
  const end = phases.at(-1)?.endMs ?? 0;
  let focusMs = 0;
  let roundsDone = 0;
  for (const p of phases) {
    if (p.kind !== 'focus') continue;
    const spent = Math.min(
      Math.max(elapsedMs - p.startMs, 0),
      p.endMs - p.startMs,
    );
    focusMs += spent;
    if (elapsedMs >= p.endMs) roundsDone++;
  }
  if (elapsedMs < 0)
    return {
      index: -1,
      phase: null,
      leftMs: -elapsedMs,
      share: 0,
      done: false,
      roundsDone,
      focusMs,
    };
  if (elapsedMs >= end)
    return {
      index: phases.length,
      phase: null,
      leftMs: 0,
      share: 1,
      done: true,
      roundsDone,
      focusMs,
    };
  const index = phases.findIndex((p) => elapsedMs < p.endMs);
  const phase = phases[index];
  return {
    index,
    phase,
    leftMs: phase.endMs - elapsedMs,
    share: (elapsedMs - phase.startMs) / (phase.endMs - phase.startMs),
    done: false,
    roundsDone,
    focusMs,
  };
}

// ------------------------------------------------------------- the insights

export interface FocusDayDto {
  date: string;
  rounds: number;
  minutes: number;
}

export interface FocusStatsDto {
  /** Rounds of focus finished this week (Monday first) and last week. */
  roundsThisWeek: number;
  roundsLastWeek: number;
  /** Rounds finished against rounds planned, last 30 days; null with none. */
  completion: number | null;
  /** The last 14 days, oldest first. */
  days: FocusDayDto[];
  /** Focus minutes by the hour a session started, 0 to 23, last 90 days. */
  hours: number[];
  /** The two-hour window with the most focus, or null with too little data. */
  bestHours: { from: number; to: number } | null;
  /** Sessions in a row (days) with at least one round, up to today. */
  dayStreak: number;
  /** The preset you finish most of, last 90 days. */
  bestPreset: { name: string; completion: number } | null;
  /** Your average rating of the sessions you rated, last 30 days (1 to 4). */
  quality: number | null;
}

export interface StudyFocusDto {
  presets: FocusPresetDto[];
  stats: FocusStatsDto;
}
