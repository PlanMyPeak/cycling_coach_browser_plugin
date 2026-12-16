/**
 * Display-only formatting for the athlete side panel. Values arrive at full
 * precision and are rounded here and nowhere earlier.
 */

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** A whole number; `-0` is shown as `0`. */
export function formatWhole(value: number): string {
  const rounded = Math.round(value);
  return String(rounded === 0 ? 0 : rounded);
}

/** `14460` → `4h 01m`. */
export function formatDuration(seconds: number): string {
  const totalMinutes = Math.max(0, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}h ${minutes}m`;
}

/** `2026-12-15` → `15 Dec 2026`, without a time zone conversion. */
export function formatCalendarDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  if (!match || !month) {
    return date;
  }
  return `${Number(match[3])} ${month} ${match[1]}`;
}
