import {
  FOCUS_DEFAULTS,
  focusPhases,
  focusPosition,
  focusPresetRequestSchema,
  focusTotalMinutes,
} from '@life-island/contracts';
import { focusPresets, focusStats, localHour, mondayOf } from './focus.js';

const TODAY = '2026-11-29'; // a Sunday
type Row = Parameters<typeof focusStats>[0][number];
const row = (date: string, over: Partial<Row> = {}): Row => ({
  date,
  minutes: 100,
  rounds: 4,
  plannedRounds: 4,
  preset: 'Classic Pomodoro',
  startedAt: new Date(`${date}T08:30:00+01:00`),
  rating: null,
  ...over,
});

describe('focus sessions', () => {
  it('lays a classic session out: four rounds, short breaks, ends on focus', () => {
    const classic = FOCUS_DEFAULTS.find((p) => p.id === 'classic');
    if (!classic) throw new Error('no classic');
    const phases = focusPhases(classic);
    expect(phases.map((p) => p.kind)).toEqual([
      'focus',
      'short',
      'focus',
      'short',
      'focus',
      'short',
      'focus',
    ]);
    expect(focusTotalMinutes(classic)).toBe(115);
    const long = focusPhases({ ...classic, rounds: 8 });
    expect(long[7]).toMatchObject({ kind: 'long', round: 4 });
    expect(focusTotalMinutes({ ...classic, rounds: 8, longBreak: 20 })).toBe(
      250,
    );
  });

  it('says where a session is, and how much focus is done', () => {
    const phases = focusPhases({
      focus: 25,
      shortBreak: 5,
      longBreak: 15,
      rounds: 2,
      longEvery: 4,
    });
    expect(focusPosition(phases, -3000)).toMatchObject({
      index: -1,
      leftMs: 3000,
    });
    const inBreak = focusPosition(phases, 27 * 60_000);
    expect(inBreak).toMatchObject({
      index: 1,
      roundsDone: 1,
      focusMs: 25 * 60_000,
    });
    expect(inBreak.phase?.kind).toBe('short');
    expect(inBreak.leftMs).toBe(3 * 60_000);
    const mid = focusPosition(phases, 40 * 60_000);
    expect(mid.focusMs).toBe(35 * 60_000);
    expect(mid.share).toBeCloseTo(0.4);
    expect(focusPosition(phases, 60 * 60_000)).toMatchObject({
      done: true,
      roundsDone: 2,
      focusMs: 50 * 60_000,
    });
  });

  it('keeps your sessions within the Pomodoro rules', () => {
    const ok = {
      name: 'Mine',
      focus: 30,
      shortBreak: 5,
      longBreak: 20,
      rounds: 4,
      longEvery: 4,
    };
    expect(focusPresetRequestSchema.safeParse(ok).success).toBe(true);
    expect(
      focusPresetRequestSchema.safeParse({ ...ok, focus: 90 }).success,
    ).toBe(false);
    expect(
      focusPresetRequestSchema.safeParse({ ...ok, shortBreak: 15 }).success,
    ).toBe(false);
    // A short break of 10 on a focus of 15 is more than a third.
    expect(
      focusPresetRequestSchema.safeParse({ ...ok, focus: 15, shortBreak: 10 })
        .success,
    ).toBe(false);
    expect(focusPresets([]).every((p) => p.builtIn)).toBe(true);
  });

  it('counts rounds by week, finished against planned, and the days in a row', () => {
    const stats = focusStats(
      [
        row('2026-11-29', { rounds: 2, plannedRounds: 4 }),
        row('2026-11-28'),
        row('2026-11-27'),
        row('2026-11-23', { rounds: 3 }),
        row('2026-11-20', { rounds: 5, plannedRounds: 8 }),
        row('2026-11-19', { rounds: null, plannedRounds: null }),
      ],
      TODAY,
      'Europe/Rome',
    );
    expect(mondayOf(TODAY)).toBe('2026-11-23');
    expect(stats.roundsThisWeek).toBe(13);
    expect(stats.roundsLastWeek).toBe(5);
    expect(stats.completion).toBeCloseTo(18 / 24);
    expect(stats.dayStreak).toBe(3);
    expect(stats.days).toHaveLength(14);
    expect(stats.days.at(-1)).toEqual({ date: TODAY, rounds: 2, minutes: 100 });
    expect(stats.bestHours).toEqual({ from: 7, to: 9 });
    expect(stats.bestPreset?.name).toBe('Classic Pomodoro');
  });

  it('finds the hours you focus best, where you live', () => {
    expect(localHour(new Date('2026-11-29T07:30:00Z'), 'Europe/Rome')).toBe(8);
    const few = focusStats([row('2026-11-29')], TODAY, 'Europe/Rome');
    expect(few.bestHours).toBeNull();
    expect(few.completion).toBe(1);
    expect(few.quality).toBeNull();
    const rated = focusStats(
      [row('2026-11-29', { rating: 4 }), row('2026-11-28', { rating: 2 })],
      TODAY,
    );
    expect(rated.quality).toBe(3);
  });
});
