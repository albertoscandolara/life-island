/** Today in the time zone the app runs in (SETTINGS_TIMEZONE, else Rome). */
export function localToday(
  timeZone = process.env['SETTINGS_TIMEZONE'] || 'Europe/Rome',
  now = new Date(),
): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
