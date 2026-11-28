/*
 * Study blocks: the coach's week turned into time in the Agenda. A plan says
 * "Tuesday, 45 min, the MCP step"; a block is that on a date, at an hour.
 */

const DAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
  domenica: 0,
  lunedì: 1,
  lunedi: 1,
  martedì: 2,
  martedi: 2,
  mercoledì: 3,
  mercoledi: 3,
  giovedì: 4,
  giovedi: 4,
  venerdì: 5,
  venerdi: 5,
  sabato: 6,
};

/** The next date (today included) that falls on `day` ("Tuesday"); null if unknown. */
export function nextDateFor(day: string, today: string): string | null {
  const wanted = DAYS[day.trim().toLowerCase().split(/[\s,]/)[0]];
  if (wanted === undefined) return null;
  const d = new Date(`${today}T00:00:00Z`);
  const ahead = (wanted - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + ahead);
  return d.toISOString().slice(0, 10);
}

export interface BlockDraft {
  on: boolean;
  date: string;
  time: string;
  minutes: number;
  title: string;
}

/** The plan's days as blocks to confirm: each on its next date, at `time`. */
export function planBlocks(
  schedule: readonly { day: string; minutes: number; what: string }[],
  today: string,
  time = '19:00',
): BlockDraft[] {
  return schedule.map((s, i) => {
    const date = nextDateFor(s.day, today);
    return {
      on: !!date,
      date: date ?? addDays(today, i),
      time,
      minutes: Math.min(240, Math.max(15, Math.round(s.minutes / 5) * 5)),
      title: s.what.trim().slice(0, 200) || 'Study',
    };
  });
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
