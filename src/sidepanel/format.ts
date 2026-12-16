/**
 * Display-only formatting for the athlete side panel. Values arrive at full
 * precision and are rounded here and nowhere earlier. The formats match the
 * PlanMyPeak athlete dashboard, so the same athlete reads the same there.
 */

const MISSING = '—';

function isMissing(
  value: number | null | undefined
): value is null | undefined {
  return value === null || value === undefined || !Number.isFinite(value);
}

function whole(value: number): number {
  const rounded = Math.round(value);
  return rounded === 0 ? 0 : rounded;
}

/** A whole number with thousands separators; `-0` is shown as `0`. */
export function formatWhole(value: number | null | undefined): string {
  return isMissing(value) ? MISSING : whole(value).toLocaleString('en-US');
}

/** A signed whole change: `2.46` → `+2`, `-0.4` → `0` (never `-0`). */
export function formatSignedWhole(value: number | null | undefined): string {
  if (isMissing(value)) {
    return MISSING;
  }
  const rounded = whole(value);
  return rounded > 0 ? `+${rounded}` : String(rounded);
}

/** `220.4` → `220%`. */
export function formatPercent(value: number | null | undefined): string {
  return isMissing(value) ? MISSING : `${formatWhole(value)}%`;
}

/** Training time from seconds: `9120` → `2 h 32 min`, `2700` → `45 min`. */
export function formatDuration(seconds: number | null | undefined): string {
  if (isMissing(seconds)) {
    return MISSING;
  }
  const totalMinutes = Math.max(0, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours === 0
    ? `${minutes} min`
    : `${hours} h ${String(minutes).padStart(2, '0')} min`;
}

/** Sleep from fractional hours: `8.083` → `8 h 05 min`. */
export function formatSleep(hours: number | null | undefined): string {
  return isMissing(hours) ? MISSING : formatDuration(hours * 3600);
}

/** `73912` metres → `73.9 km`. */
export function formatDistance(meters: number | null | undefined): string {
  if (isMissing(meters)) {
    return MISSING;
  }
  const kilometres = (meters / 1000).toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${kilometres} km`;
}

/** `1300.4` → `1,300 kJ`. */
export function formatKilojoules(value: number | null | undefined): string {
  return isMissing(value) ? MISSING : `${formatWhole(value)} kJ`;
}
