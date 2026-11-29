import {
  FOCUS_COUNTDOWN_MS,
  advance,
  clockText,
  dueCue,
  extendRun,
  focusLogMinutes,
  focusView,
  pauseRun,
  resumeRun,
  runPhases,
  skipBreak,
  startRun,
  stopRun,
  type FocusStart,
} from './focus-clock';

const MIN = 60_000;
const start: FocusStart = {
  plan: { focus: 25, shortBreak: 5, longBreak: 15, rounds: 4, longEvery: 4 },
  preset: 'Classic Pomodoro',
  emoji: '🍅',
  title: 'AI Fluency',
  stepId: 'step',
  courseId: null,
  topic: null,
  intention: null,
  autoBreaks: true,
  autoFocus: false,
};
const T0 = 1_000_000;
const begin = (over: Partial<FocusStart> = {}) =>
  startRun({ ...start, ...over }, T0, 'run');
/** Epoch ms at `ms` of the session's own time. */
const at = (ms: number) => T0 + FOCUS_COUNTDOWN_MS + ms;

describe('the focus clock', () => {
  it('counts down before the first focus, with its cue', () => {
    const run = begin();
    const v = focusView(run, T0);
    expect(v.countdown).toBe(true);
    expect(v.label).toBe('Get ready');
    expect(v.position.leftMs).toBe(FOCUS_COUNTDOWN_MS);
    expect(dueCue(run, T0)).toMatchObject({
      kind: 'phase',
      index: 0,
      phase: 'focus',
    });
  });

  it('starts a break on its own, with its cue before it', () => {
    const run = begin();
    expect(dueCue(run, at(25 * MIN - 4_000))).toMatchObject({
      key: 'run:1',
      phase: 'short',
      leftMs: 4_000,
    });
    const next = advance(run, at(26 * MIN));
    expect(next.confirmed).toBe(1);
    expect(next.pausedAt).toBeNull();
    expect(focusView(next, at(26 * MIN)).label).toBe('Short break');
  });

  it('stops at the end of a break until you tap, then counts down', () => {
    let run = advance(begin(), at(26 * MIN));
    // No cue for a focus that waits for you.
    expect(dueCue(run, at(30 * MIN - 2_000))).toBeNull();
    run = advance(run, at(31 * MIN));
    expect(run.waiting).toBe(true);
    expect(run.pausedAt).toBe(at(30 * MIN));
    const v = focusView(run, at(40 * MIN));
    expect(v.label).toBe('Break over');
    expect(v.kind).toBe('focus');
    expect(v.round).toBe(2);
    expect(dueCue(run, at(31 * MIN))).toMatchObject({ kind: 'wait' });
    run = resumeRun(run, at(40 * MIN));
    expect(run.confirmed).toBe(2);
    expect(dueCue(run, at(40 * MIN))).toMatchObject({
      key: 'run:2',
      leftMs: FOCUS_COUNTDOWN_MS,
    });
    expect(focusView(run, at(40 * MIN) + FOCUS_COUNTDOWN_MS).label).toBe(
      'Study',
    );
  });

  it('runs straight on when the next focus starts on its own', () => {
    const run = advance(begin({ autoFocus: true }), at(31 * MIN));
    expect(run.waiting).toBe(false);
    expect(run.confirmed).toBe(2);
  });

  it('waits for a tap before a break when breaks do not start on their own', () => {
    const run = advance(begin({ autoBreaks: false }), at(25 * MIN + 1));
    expect(run.waiting).toBe(true);
    expect(focusView(run, at(26 * MIN)).label).toBe('Round done');
  });

  it('leaves pauses out of the time', () => {
    let run = pauseRun(begin(), at(10 * MIN));
    run = resumeRun(run, at(20 * MIN));
    const v = focusView(run, at(20 * MIN));
    expect(v.position.leftMs).toBe(15 * MIN);
    expect(dueCue(pauseRun(run, at(20 * MIN)), at(20 * MIN))).toBeNull();
  });

  it('adds five minutes to a phase, up to half an hour', () => {
    let run = begin();
    run = extendRun(run, at(MIN));
    expect(focusView(run, at(MIN)).position.leftMs).toBe(29 * MIN);
    for (let i = 0; i < 10; i++) run = extendRun(run, at(MIN));
    expect(run.extraMs[0]).toBe(30 * MIN);
    expect(runPhases(run)[1].startMs).toBe(55 * MIN);
  });

  it('skips a break, with a countdown into a focus that starts on its own', () => {
    let run = advance(begin({ autoFocus: true }), at(26 * MIN));
    run = skipBreak(run, at(26 * MIN));
    expect(runPhases(run)[2].startMs).toBe(26 * MIN + FOCUS_COUNTDOWN_MS);
    expect(dueCue(run, at(26 * MIN))).toMatchObject({ key: 'run:2' });
    // A focus cannot be skipped.
    expect(skipBreak(run, at(27 * MIN))).toBe(run);
  });

  it('skips a break straight to a focus that waits for you', () => {
    let run = advance(begin(), at(26 * MIN));
    run = skipBreak(run, at(26 * MIN));
    expect(run.waiting).toBe(true);
    expect(run.pausedAt).toBe(at(26 * MIN));
  });

  it('ends after the last focus, with one cue', () => {
    const run = advance(begin({ autoFocus: true }), at(200 * MIN));
    const end = (25 * 4 + 5 * 3) * MIN;
    expect(run.endedAt).toBe(at(end));
    const v = focusView(run, at(200 * MIN));
    expect(v.done).toBe(true);
    expect(v.position.roundsDone).toBe(4);
    expect(v.position.focusMs).toBe(100 * MIN);
    expect(dueCue(run, at(end) + 1_000)).toMatchObject({ key: 'run:end' });
    expect(dueCue(run, at(end) + 5 * MIN)).toBeNull();
  });

  it('stops early and keeps the focus done so far', () => {
    const run = stopRun(begin(), at(12 * MIN));
    const v = focusView(run, at(30 * MIN));
    expect(v.done).toBe(true);
    expect(v.position.focusMs).toBe(12 * MIN);
    expect(dueCue(run, at(12 * MIN))).toBeNull();
  });

  it('logs focus to the nearest five minutes', () => {
    expect(focusLogMinutes(2 * MIN)).toBe(0);
    expect(focusLogMinutes(12 * MIN)).toBe(10);
    expect(focusLogMinutes(13 * MIN)).toBe(15);
  });

  it('writes the time left', () => {
    expect(clockText(25 * MIN)).toBe('25:00');
    expect(clockText(61_500)).toBe('1:02');
    expect(clockText(62 * MIN)).toBe('1:02:00');
  });
});
