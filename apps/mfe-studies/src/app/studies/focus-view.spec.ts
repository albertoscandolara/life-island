import { FOCUS_DEFAULTS, type FocusStatsDto } from '@life-island/contracts';
import {
  emptyPresetForm,
  focusInsights,
  planSummary,
  presetErrors,
  usedHours,
} from './focus-view';
import { ripeness, dialTurn } from './focus-tomato';

const stats = (over: Partial<FocusStatsDto> = {}): FocusStatsDto => ({
  roundsThisWeek: 6,
  roundsLastWeek: 4,
  completion: 0.8,
  days: [],
  hours: Array(24).fill(0),
  bestHours: null,
  dayStreak: 3,
  bestPreset: null,
  quality: null,
  ...over,
});

describe('the focus tab', () => {
  it('reads a session in a line', () => {
    const [sprint, classic] = FOCUS_DEFAULTS;
    expect(planSummary(sprint)).toBe('1 round of 25 min · 25 min');
    expect(planSummary(classic)).toBe('4 × 25 min · 5 min breaks · 1 h 55 min');
    expect(planSummary(FOCUS_DEFAULTS[2])).toContain('breaks 5 and 20 min');
  });

  it('checks a session you write against the Pomodoro rules', () => {
    expect(presetErrors({ ...emptyPresetForm(), name: 'Evening' })).toEqual({});
    const errors = presetErrors({
      ...emptyPresetForm(),
      name: '',
      focus: 15,
      shortBreak: 6,
      longBreak: 5,
    });
    expect(errors.name).toBe('Give it a name.');
    expect(errors.shortBreak).toBe(
      'A short break is at most a third of the focus.',
    );
    expect(errors.longBreak).toBe('Outside the Pomodoro rules.');
    expect(
      presetErrors({ ...emptyPresetForm(), name: 'x', rounds: 20 }).rounds,
    ).toBe('Outside the Pomodoro rules.');
  });

  it('ends every insight in an action', () => {
    expect(
      focusInsights(
        stats({ roundsThisWeek: 0, roundsLastWeek: 0, completion: null }),
        [],
        0,
      ),
    ).toEqual([]);
    const all = focusInsights(
      stats({
        completion: 0.45,
        bestHours: { from: 9, to: 11 },
        bestPreset: { name: 'Classic Pomodoro', completion: 0.9 },
        quality: 2.2,
      }),
      FOCUS_DEFAULTS,
      0,
    );
    expect(all.map((i) => i.id)).toEqual([
      'week',
      'completion',
      'streak',
      'hours',
      'preset',
      'quality',
    ]);
    expect(all[0].text).toBe('6 rounds this week, 2 more than last week.');
    expect(all[1].action).toEqual({ kind: 'preset', presetId: 'sprint' });
    expect(all[3].action).toEqual({ kind: 'block', hour: 9 });
    expect(all[3].actionLabel).toBe('Plan a block tomorrow at 09:00');
    expect(all[5].action).toEqual({ kind: 'intention' });
    for (const i of all) expect(i.actionLabel).toBeTruthy();
  });

  it('charts only the hours around your focus', () => {
    const hours = Array(24).fill(0);
    hours[9] = 50;
    hours[14] = 25;
    expect(usedHours(hours)).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
    expect(usedHours(Array(24).fill(0))).toEqual([]);
  });

  it('ripens the tomato through a focus and turns the dial back', () => {
    expect(ripeness('focus', 0)).toBe(0);
    expect(ripeness('focus', 0.5)).toBe(0.5);
    expect(ripeness('short', 0.1)).toBe(1);
    expect(dialTurn(30 * 60_000)).toBeCloseTo(Math.PI);
    expect(dialTurn(90 * 60_000)).toBeCloseTo(Math.PI * 2);
  });
});
