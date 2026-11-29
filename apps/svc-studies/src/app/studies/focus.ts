import {
  FOCUS_DEFAULTS,
  type FocusDayDto,
  type FocusPresetDto,
  type FocusStatsDto,
} from '@life-island/contracts';
import type { FocusPresetRow, StudySessionRow } from '../db/schema.js';

/*
 * Focus sessions: your presets after Life Island's, and what your sessions
 * say about how you focus: rounds this week, how many you finish, the days
 * in a row, and the hours you focus best.
 */

export function focusPresetDto(row: FocusPresetRow): FocusPresetDto {
  return {
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    focus: row.focus,
    shortBreak: row.shortBreak,
    longBreak: row.longBreak,
    rounds: row.rounds,
    longEvery: row.longEvery,
    builtIn: false,
  };
}

export function focusPresets(
  rows: readonly FocusPresetRow[],
): FocusPresetDto[] {
  return [...FOCUS_DEFAULTS, ...rows.map(focusPresetDto)];
}

type FocusRow = Pick<
  StudySessionRow,
  | 'date'
  | 'minutes'
  | 'rounds'
  | 'plannedRounds'
  | 'preset'
  | 'startedAt'
  | 'rating'
>;

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday of a date's week. */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

/** The hour (0 to 23) of an instant, where you live. */
export function localHour(at: Date, timeZone: string): number {
  try {
    const hour = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(at);
    return Number(hour) % 24;
  } catch {
    return at.getUTCHours();
  }
}

/** What your focus sessions say: only sessions with rounds count. */
export function focusStats(
  sessions: readonly FocusRow[],
  today: string,
  timeZone = process.env['SETTINGS_TIMEZONE'] || 'Europe/Rome',
): FocusStatsDto {
  const focus = sessions.filter(
    (s) => s.rounds !== null && s.plannedRounds !== null,
  );
  const monday = mondayOf(today);
  const lastMonday = addDays(monday, -7);
  const sum = (rows: readonly FocusRow[]) =>
    rows.reduce((n, s) => n + (s.rounds ?? 0), 0);

  const roundsThisWeek = sum(
    focus.filter((s) => s.date >= monday && s.date <= today),
  );
  const roundsLastWeek = sum(
    focus.filter((s) => s.date >= lastMonday && s.date < monday),
  );

  const month = focus.filter((s) => s.date > addDays(today, -30));
  const planned = month.reduce((n, s) => n + (s.plannedRounds ?? 0), 0);
  const completion = planned ? Math.min(1, sum(month) / planned) : null;

  const days: FocusDayDto[] = [];
  for (let i = 13; i >= 0; i--) {
    const date = addDays(today, -i);
    const on = focus.filter((s) => s.date === date);
    days.push({
      date,
      rounds: sum(on),
      minutes: on.reduce((n, s) => n + s.minutes, 0),
    });
  }

  const hours = Array.from({ length: 24 }, () => 0);
  const quarter = focus.filter((s) => s.date > addDays(today, -90));
  for (const s of quarter)
    if (s.startedAt) hours[localHour(s.startedAt, timeZone)] += s.minutes;
  let bestHours: FocusStatsDto['bestHours'] = null;
  const timed = quarter.filter((s) => s.startedAt).length;
  if (timed >= 3) {
    let best = -1;
    for (let h = 0; h < 24; h++) {
      const pair = hours[h] + hours[(h + 1) % 24];
      if (pair > best) {
        best = pair;
        bestHours = { from: h, to: (h + 2) % 24 };
      }
    }
  }

  let dayStreak = 0;
  const active = new Set(
    focus.filter((s) => (s.rounds ?? 0) > 0).map((s) => s.date),
  );
  // Today still counts as open: the streak runs to yesterday until you focus.
  let cursor = active.has(today) ? today : addDays(today, -1);
  while (active.has(cursor)) {
    dayStreak++;
    cursor = addDays(cursor, -1);
  }

  const byPreset = new Map<
    string,
    { done: number; planned: number; n: number }
  >();
  for (const s of quarter) {
    const name = s.preset ?? 'Focus';
    const p = byPreset.get(name) ?? { done: 0, planned: 0, n: 0 };
    p.done += s.rounds ?? 0;
    p.planned += s.plannedRounds ?? 0;
    p.n++;
    byPreset.set(name, p);
  }
  let bestPreset: FocusStatsDto['bestPreset'] = null;
  for (const [name, p] of byPreset) {
    if (p.n < 2 || !p.planned) continue;
    const share = Math.min(1, p.done / p.planned);
    if (!bestPreset || share > bestPreset.completion)
      bestPreset = { name, completion: share };
  }

  const rated = month.filter((s) => s.rating);
  const quality = rated.length
    ? rated.reduce((n, s) => n + (s.rating ?? 0), 0) / rated.length
    : null;

  return {
    roundsThisWeek,
    roundsLastWeek,
    completion,
    days,
    hours,
    bestHours,
    dayStreak,
    bestPreset,
    quality,
  };
}
