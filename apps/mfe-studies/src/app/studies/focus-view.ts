import {
  FOCUS_DEFAULTS,
  focusPresetRequestSchema,
  focusTotalMinutes,
  type FocusPlan,
  type FocusPresetDto,
  type FocusStatsDto,
} from '@life-island/contracts';
import { duration } from './labels';

/*
 * The Focus tab, without the template: how a session reads, the checks of a
 * session you write, and what your focus says, each ending in an action.
 */

/** "4 × 25 min · breaks 5 and 15 min · 1 h 55 min". */
export function planSummary(plan: FocusPlan): string {
  const rounds = plan.rounds === 1 ? '1 round of' : `${plan.rounds} ×`;
  const breaks =
    plan.rounds === 1
      ? ''
      : plan.rounds > plan.longEvery
        ? ` · breaks ${plan.shortBreak} and ${plan.longBreak} min`
        : ` · ${plan.shortBreak} min breaks`;
  return `${rounds} ${plan.focus} min${breaks} · ${duration(focusTotalMinutes(plan))}`;
}

export interface PresetForm {
  name: string;
  emoji: string;
  focus: number;
  shortBreak: number;
  longBreak: number;
  rounds: number;
  longEvery: number;
}

export function emptyPresetForm(): PresetForm {
  return {
    name: '',
    emoji: '🍅',
    focus: 30,
    shortBreak: 5,
    longBreak: 20,
    rounds: 4,
    longEvery: 4,
  };
}

/** What breaks the Pomodoro rules, by field; empty when the session is fine. */
export function presetErrors(
  form: PresetForm,
): Partial<Record<keyof PresetForm, string>> {
  const result = focusPresetRequestSchema.safeParse(form);
  if (result.success) return {};
  const errors: Partial<Record<keyof PresetForm, string>> = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof PresetForm | undefined;
    if (!key || errors[key]) continue;
    errors[key] =
      issue.code === 'too_small' || issue.code === 'too_big'
        ? key === 'name'
          ? 'Give it a name.'
          : 'Outside the Pomodoro rules.'
        : issue.message;
  }
  return errors;
}

export type FocusAction =
  | { kind: 'start' }
  | { kind: 'preset'; presetId: string }
  | { kind: 'block'; hour: number }
  | { kind: 'intention' };

export interface FocusInsight {
  id: string;
  emoji: string;
  text: string;
  action: FocusAction;
  actionLabel: string;
}

const hourText = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

/** What your focus says, each with what to do about it; empty with no rounds yet. */
export function focusInsights(
  stats: FocusStatsDto,
  presets: readonly FocusPresetDto[],
  roundsToday: number,
): FocusInsight[] {
  const any =
    stats.roundsThisWeek + stats.roundsLastWeek > 0 ||
    stats.completion !== null;
  if (!any) return [];
  const insights: FocusInsight[] = [];
  const diff = stats.roundsThisWeek - stats.roundsLastWeek;
  insights.push({
    id: 'week',
    emoji: '🍅',
    text: `${stats.roundsThisWeek} round${stats.roundsThisWeek === 1 ? '' : 's'} this week, ${
      diff === 0
        ? 'as many as last week'
        : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than last week`
    }.`,
    action: { kind: 'start' },
    actionLabel: 'Start a round',
  });
  if (stats.completion !== null) {
    const pct = Math.round(stats.completion * 100);
    const sprint = FOCUS_DEFAULTS[0];
    insights.push(
      pct < 60
        ? {
            id: 'completion',
            emoji: '🎯',
            text: `You finish ${pct}% of the rounds you plan: a shorter session may suit you better.`,
            action: { kind: 'preset', presetId: sprint.id },
            actionLabel: `Try ${sprint.name}`,
          }
        : {
            id: 'completion',
            emoji: '🎯',
            text: `You finish ${pct}% of the rounds you plan, over the last 30 days.`,
            action: { kind: 'start' },
            actionLabel: 'Keep it up',
          },
    );
  }
  if (stats.dayStreak > 1 || roundsToday === 0) {
    insights.push({
      id: 'streak',
      emoji: '🔥',
      text:
        stats.dayStreak > 1
          ? `${stats.dayStreak} days in a row with a round${roundsToday ? '' : ': today keeps it going'}.`
          : 'No round today yet: one is enough to start a streak.',
      action: { kind: 'start' },
      actionLabel: roundsToday ? 'Another round' : 'One round today',
    });
  }
  if (stats.bestHours) {
    const { from, to } = stats.bestHours;
    insights.push({
      id: 'hours',
      emoji: '⏰',
      text: `You focus most between ${hourText(from)} and ${hourText(to)}.`,
      action: { kind: 'block', hour: from },
      actionLabel: `Plan a block tomorrow at ${hourText(from)}`,
    });
  }
  if (stats.bestPreset) {
    const preset = presets.find((p) => p.name === stats.bestPreset?.name);
    if (preset)
      insights.push({
        id: 'preset',
        emoji: preset.emoji,
        text: `You finish ${Math.round(stats.bestPreset.completion * 100)}% of ${preset.name}, your best session.`,
        action: { kind: 'preset', presetId: preset.id },
        actionLabel: `Start ${preset.name}`,
      });
  }
  if (stats.quality !== null) {
    const q = Math.round(stats.quality * 10) / 10;
    const low = stats.quality < 2.5;
    insights.push({
      id: 'quality',
      emoji: low ? '😐' : '🙂',
      text: `Your sessions rate ${q.toLocaleString('it-IT')} of 4 on average${
        low ? ': a line on what you mean to do helps you settle in' : ''
      }.`,
      action: low ? { kind: 'intention' } : { kind: 'start' },
      actionLabel: low ? 'Write an intention' : 'Start a session',
    });
  }
  return insights;
}

/** "9", "14": the hour axis of the chart by hour. */
export const hourLabel = (key: string) => `${key}:00`;

/** Hours with any focus, from the first to the last, so the chart is not mostly empty. */
export function usedHours(hours: readonly number[]): number[] {
  const first = hours.findIndex((m) => m > 0);
  if (first < 0) return [];
  let last = hours.length - 1;
  while (last > first && !hours[last]) last--;
  const from = Math.max(0, first - 1);
  const to = Math.min(23, last + 1);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
