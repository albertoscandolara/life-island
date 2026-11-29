import {
  FOCUS_PHASE_LABELS,
  focusPhases,
  focusPosition,
  type FocusPhase,
  type FocusPhaseKind,
  type FocusPlan,
  type FocusPosition,
} from '@life-island/contracts';

/*
 * The focus timer's clock, as plain functions of a running session and the
 * time: where the session is, when it stops for a tap, when it ends and
 * which cue is due. The `FocusTimer` service keeps the session in the
 * browser and calls these on every tick; any page of the island can.
 */

/** Where the running session is kept: every tab and page reads it. */
export const FOCUS_SESSION_KEY = 'life-island.focus-session';
/** The cues already spoken, so a cue plays once across tabs and pages. */
export const FOCUS_CUES_KEY = 'life-island.focus-cues';
/** Voice, chime and volume, for this browser. */
export const FOCUS_SOUND_KEY = 'life-island.focus-sound';
/** Fired on `window` when the session changes in this document. */
export const FOCUS_EVENT = 'li:focus-session';
/** The page of the timer. */
export const FOCUS_PATH = '/studies';
export const FOCUS_QUERY = { tab: 'focus' } as const;

/** "Study, 3, 2, 1, GO": the cue starts this long before its phase. */
export const FOCUS_COUNTDOWN_MS = 4_500;
/** What +5 min adds, and how much a phase can be lengthened at most. */
export const FOCUS_EXTEND_MS = 5 * 60_000;
export const FOCUS_EXTEND_MAX_MS = 30 * 60_000;

export interface RunningFocus {
  id: string;
  plan: FocusPlan;
  /** The session's name and emoji, as they were when it started. */
  preset: string;
  emoji: string;
  /** What you study: a step, a course, or "Just studying". */
  title: string;
  stepId: string | null;
  courseId: string | null;
  /** The topic, for a session on no step or course. */
  topic: string | null;
  intention: string | null;
  /** Epoch ms when the first focus starts (the countdown comes before). */
  startedAt: number;
  /** Epoch ms of the pause, or null while it runs. */
  pausedAt: number | null;
  /** Milliseconds spent paused before the current pause. */
  pausedMs: number;
  /** Milliseconds added to (+5 min) or taken from (skip) each phase. */
  extraMs: Record<number, number>;
  /** The last phase allowed to start; the next one may wait for a tap. */
  confirmed: number;
  /** Breaks start on their own; the next focus waits for a tap unless `autoFocus`. */
  autoBreaks: boolean;
  autoFocus: boolean;
  /** Stopped at a boundary until you tap to start the next phase. */
  waiting: boolean;
  /** Epoch ms when the last focus ended or you stopped; null while it runs. */
  endedAt: number | null;
  stoppedEarly: boolean;
}

export interface FocusSound {
  voice: boolean;
  chime: boolean;
  /** 0 to 1. */
  volume: number;
}

export const FOCUS_SOUND_DEFAULT: FocusSound = {
  voice: true,
  chime: true,
  volume: 0.8,
};

/** The session's phases with the minutes you added or skipped. */
export function runPhases(run: RunningFocus): FocusPhase[] {
  let shift = 0;
  return focusPhases(run.plan).map((p, i) => {
    const extra = run.extraMs[i] ?? 0;
    const phase = {
      ...p,
      startMs: p.startMs + shift,
      endMs: p.endMs + shift + extra,
    };
    shift += extra;
    return phase;
  });
}

/** The session's own time: since the first focus, pauses left out. */
export function runElapsed(run: RunningFocus, now: number): number {
  return (run.pausedAt ?? now) - run.startedAt - run.pausedMs;
}

/** A phase that starts only when you tap, given the session's switches. */
export function needsTap(run: RunningFocus, kind: FocusPhaseKind): boolean {
  return kind === 'focus' ? !run.autoFocus : !run.autoBreaks;
}

/**
 * The session a moment on: it stops at a boundary that waits for a tap,
 * lets a phase that starts on its own through, and ends after the last
 * focus. Returns the same object when nothing changes, so every page that
 * ticks writes the same thing.
 */
export function advance(run: RunningFocus, now: number): RunningFocus {
  if (run.endedAt !== null || run.pausedAt !== null) return run;
  const phases = runPhases(run);
  const pos = focusPosition(phases, runElapsed(run, now));
  if (pos.done) {
    const end = phases.at(-1)?.endMs ?? 0;
    const at = run.startedAt + run.pausedMs + end;
    return { ...run, pausedAt: at, endedAt: at };
  }
  // Walk the boundaries crossed since the last tick, the first tap wins.
  let next = run;
  for (let i = run.confirmed + 1; i <= pos.index; i++) {
    const phase = phases[i];
    if (needsTap(run, phase.kind)) {
      return {
        ...next,
        pausedAt: run.startedAt + run.pausedMs + phase.startMs,
        waiting: true,
      };
    }
    next = { ...next, confirmed: i };
  }
  return next;
}

/** Where the session is now, with what the timer shows. */
export interface FocusView {
  run: RunningFocus;
  phases: FocusPhase[];
  position: FocusPosition;
  /** The phase shown: the one running, or the one a tap starts. */
  kind: FocusPhaseKind;
  label: string;
  round: number;
  /** Before the first focus: "Study, 3, 2, 1". */
  countdown: boolean;
  paused: boolean;
  waiting: boolean;
  done: boolean;
}

export function focusView(run: RunningFocus, now: number): FocusView {
  const phases = runPhases(run);
  const position = focusPosition(phases, runElapsed(run, now));
  const done = run.endedAt !== null;
  const shown =
    position.index < 0
      ? phases[0]
      : run.waiting
        ? phases[run.confirmed + 1]
        : (position.phase ?? phases.at(-1));
  const kind = shown?.kind ?? 'focus';
  const waiting = run.waiting && !done;
  return {
    run,
    phases,
    position,
    kind,
    label: done
      ? 'Done'
      : waiting
        ? kind === 'focus'
          ? 'Break over'
          : 'Round done'
        : position.index < 0
          ? 'Get ready'
          : FOCUS_PHASE_LABELS[kind],
    round: shown?.round ?? run.plan.rounds,
    countdown: position.index < 0 && !done,
    paused: run.pausedAt !== null && !waiting && !done,
    waiting,
    done,
  };
}

export type FocusCue =
  /** "Study / Short break / Long break, 3, 2, 1, GO" before phase `index`. */
  | {
      kind: 'phase';
      key: string;
      index: number;
      phase: FocusPhaseKind;
      leftMs: number;
    }
  /** The session stopped for a tap. */
  | { kind: 'wait'; key: string; phase: FocusPhaseKind }
  | { kind: 'end'; key: string };

/** A cue said late is no use: past this, it is skipped. */
const STALE_MS = 60_000;

/** The cue due now, if any; `key` is the same on every page and tab. */
export function dueCue(run: RunningFocus, now: number): FocusCue | null {
  if (run.endedAt !== null) {
    if (run.stoppedEarly || now - run.endedAt > STALE_MS) return null;
    return { kind: 'end', key: `${run.id}:end` };
  }
  if (run.waiting) {
    const phase = runPhases(run)[run.confirmed + 1];
    if (!phase || now - (run.pausedAt ?? now) > STALE_MS) return null;
    return {
      kind: 'wait',
      key: `${run.id}:wait:${run.confirmed + 1}`,
      phase: phase.kind,
    };
  }
  if (run.pausedAt !== null) return null;
  const phases = runPhases(run);
  const elapsed = runElapsed(run, now);
  const index = phases.findIndex((p) => elapsed < p.startMs);
  if (index < 0) return null;
  const phase = phases[index];
  const leftMs = phase.startMs - elapsed;
  if (leftMs > FOCUS_COUNTDOWN_MS) return null;
  // A phase that waits for a tap gets its cue when you tap.
  if (index > run.confirmed && needsTap(run, phase.kind)) return null;
  return {
    kind: 'phase',
    key: `${run.id}:${index}`,
    index,
    phase: phase.kind,
    leftMs,
  };
}

/** The study minutes a session logs: to the nearest five; 0 logs nothing. */
export function focusLogMinutes(focusMs: number): number {
  return Math.min(16 * 60, Math.round(focusMs / 60_000 / 5) * 5);
}

/** "12:05", or "1:02:05" past an hour. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// -------------------------------------------------------------- the actions

export interface FocusStart {
  plan: FocusPlan;
  preset: string;
  emoji: string;
  title: string;
  stepId: string | null;
  courseId: string | null;
  topic: string | null;
  intention: string | null;
  autoBreaks: boolean;
  autoFocus: boolean;
}

export function startRun(
  start: FocusStart,
  now: number,
  id: string,
): RunningFocus {
  return {
    ...start,
    id,
    startedAt: now + FOCUS_COUNTDOWN_MS,
    pausedAt: null,
    pausedMs: 0,
    extraMs: {},
    confirmed: 0,
    waiting: false,
    endedAt: null,
    stoppedEarly: false,
  };
}

export function pauseRun(run: RunningFocus, now: number): RunningFocus {
  return run.pausedAt !== null || run.endedAt !== null
    ? run
    : { ...run, pausedAt: now };
}

/**
 * Runs again after a pause. After a tap at a boundary the next phase gets
 * its countdown first, so "GO" lands when it starts.
 */
export function resumeRun(run: RunningFocus, now: number): RunningFocus {
  if (run.pausedAt === null || run.endedAt !== null) return run;
  if (run.waiting) {
    const start = now + FOCUS_COUNTDOWN_MS;
    return {
      ...run,
      pausedMs: run.pausedMs + start - run.pausedAt,
      pausedAt: null,
      waiting: false,
      confirmed: run.confirmed + 1,
    };
  }
  return {
    ...run,
    pausedMs: run.pausedMs + now - run.pausedAt,
    pausedAt: null,
  };
}

/** Ends the break now (a focus cannot be skipped: stop it instead). */
export function skipBreak(run: RunningFocus, now: number): RunningFocus {
  if (run.endedAt !== null || run.waiting) return run;
  const phases = runPhases(run);
  const pos = focusPosition(phases, runElapsed(run, now));
  if (!pos.phase || pos.phase.kind === 'focus') return run;
  // A focus that starts on its own gets its countdown; one that waits for
  // a tap stops right at the new boundary.
  const next = phases[pos.index + 1];
  const tap = !!next && needsTap(run, next.kind);
  const keep = tap ? 0 : Math.min(pos.leftMs, FOCUS_COUNTDOWN_MS);
  const extraMs = {
    ...run.extraMs,
    [pos.index]: (run.extraMs[pos.index] ?? 0) - pos.leftMs + keep,
  };
  return advance({ ...run, extraMs }, now);
}

/** Five more minutes of the phase you are in, up to half an hour. */
export function extendRun(run: RunningFocus, now: number): RunningFocus {
  if (run.endedAt !== null || run.waiting) return run;
  const pos = focusPosition(runPhases(run), runElapsed(run, now));
  if (!pos.phase) return run;
  const extra = run.extraMs[pos.index] ?? 0;
  if (extra + FOCUS_EXTEND_MS > FOCUS_EXTEND_MAX_MS) return run;
  return {
    ...run,
    extraMs: { ...run.extraMs, [pos.index]: extra + FOCUS_EXTEND_MS },
  };
}

export function canExtend(view: FocusView): boolean {
  const i = view.position.index;
  return (
    !view.done &&
    !view.waiting &&
    !!view.position.phase &&
    (view.run.extraMs[i] ?? 0) + FOCUS_EXTEND_MS <= FOCUS_EXTEND_MAX_MS
  );
}

export function stopRun(run: RunningFocus, now: number): RunningFocus {
  if (run.endedAt !== null) return run;
  const at = run.pausedAt ?? now;
  return {
    ...run,
    pausedAt: at,
    endedAt: at,
    stoppedEarly: true,
    waiting: false,
  };
}

/** Each phase's colour, the same on the chip, the dial and the charts. */
export const FOCUS_PHASE_COLORS: Record<FocusPhaseKind, string> = {
  focus: 'var(--viz-focus)',
  short: 'var(--viz-short-break)',
  long: 'var(--viz-long-break)',
};
