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

/** `183.4` → `183 W`. */
export function formatWatts(value: number | null | undefined): string {
  return isMissing(value) ? MISSING : `${formatWhole(value)} W`;
}

/**
 * The length of an effort, to the second: `5` → `5 s`, `1200` → `20 min`,
 * `3720` → `1 h 2 min`, `150` → `2 min 30 s`.
 */
export function formatEffortDuration(
  seconds: number | null | undefined
): string {
  if (isMissing(seconds) || seconds < 0) {
    return MISSING;
  }
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  return [
    hours ? `${hours} h` : null,
    minutes ? `${minutes} min` : null,
    rest || total === 0 ? `${rest} s` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' ');
}

/** A 0-1 share as a whole percentage: `0.904` → `90%`. */
export function formatShare(fraction: number | null | undefined): string {
  return isMissing(fraction) ? MISSING : formatPercent(fraction * 100);
}

/**
 * A 0-1 share with exactly one decimal and a true minus sign:
 * `0.925` → `92.5%`, `-0.075` → `−7.5%`.
 */
export function formatShareOneDecimal(
  fraction: number | null | undefined
): string {
  if (isMissing(fraction)) {
    return MISSING;
  }
  const text = (Math.round(fraction * 1000) / 10).toFixed(1);
  const unsigned = text.replace(/^-/, '');
  return `${text.startsWith('-') && Number(unsigned) !== 0 ? '−' : ''}${unsigned}%`;
}

const DAY_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const WEEKDAY_FORMAT = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

function dayParts(
  format: Intl.DateTimeFormat,
  date: string | null | undefined
): Record<string, string> | null {
  const time = date ? Date.parse(`${date}T00:00:00Z`) : Number.NaN;
  if (Number.isNaN(time)) {
    return null;
  }
  return Object.fromEntries(
    format.formatToParts(time).map((part) => [part.type, part.value])
  );
}

/** A calendar day: `2026-11-02` → `2 Nov 2026`. */
export function formatDay(date: string | null | undefined): string {
  const parts = dayParts(DAY_FORMAT, date);
  return parts ? `${parts.day} ${parts.month} ${parts.year}` : MISSING;
}

/** A calendar day with its weekday and no year: `2026-11-02` → `Mon 2 Nov`. */
export function formatWeekday(date: string | null | undefined): string {
  const parts = dayParts(WEEKDAY_FORMAT, date);
  return parts ? `${parts.weekday} ${parts.day} ${parts.month}` : MISSING;
}

function oneDecimal(value: number): string {
  const text = (Math.round(value * 10) / 10).toFixed(1);
  return Number(text) === 0 ? '0.0' : text;
}

/** Aerobic decoupling, signed: `3.24` → `+3.2%`, `-1.26` → `-1.3%`, `0.04` → `0.0%`. */
export function formatSignedDecoupling(
  value: number | null | undefined
): string {
  if (isMissing(value)) {
    return MISSING;
  }
  const text = oneDecimal(value);
  return `${Number(text) > 0 ? '+' : ''}${text}%`;
}

/** Decoupling without a forced sign: `3.24` → `3.2%`. */
export function formatDecoupling(value: number | null | undefined): string {
  return isMissing(value) ? MISSING : `${oneDecimal(value)}%`;
}

/** An efficiency factor, always two decimals: `1.5` → `1.50`. */
export function formatEfficiency(value: number | null | undefined): string {
  return isMissing(value) ? MISSING : value.toFixed(2);
}

/** `142.6` → `143 bpm`. */
export function formatBpm(value: number | null | undefined): string {
  return isMissing(value) ? MISSING : `${formatWhole(value)} bpm`;
}

/** A signed whole percentage change: `4.6` → `+5%`, `-0.2` → `0%`. */
export function formatSignedPercent(value: number | null | undefined): string {
  return isMissing(value) ? MISSING : `${formatSignedWhole(value)}%`;
}

/**
 * A difference with a true minus sign and no sign when it rounds away:
 * `12.4` → `+12`, `-3.6` → `−4`, `0.2` → `0`. With `decimals` 1: `1.23` → `+1.2`.
 */
export function formatDelta(
  value: number | null | undefined,
  decimals: 0 | 1 = 0
): string {
  if (isMissing(value)) {
    return MISSING;
  }
  const text = decimals === 0 ? String(whole(value)) : oneDecimal(value);
  const amount = Number(text);
  const unsigned = text.replace(/^-/, '');
  return amount > 0 ? `+${unsigned}` : amount < 0 ? `−${unsigned}` : unsigned;
}

/**
 * When PlanMyPeak wrote its analysis, in the coach's own time zone:
 * `17/12/2026, 09:05:03`. A time that cannot be read is a dash.
 */
export function formatAnalysisTime(iso: string | null | undefined): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return MISSING;
  }
  const two = (value: number): string => String(value).padStart(2, '0');
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}, ${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

/** At most `places` decimals, none forced: `1.7` → `1.7`, `1.654` → `1.65`. */
export function formatUpTo(
  value: number | null | undefined,
  places: 1 | 2
): string {
  if (isMissing(value)) {
    return MISSING;
  }
  const scale = 10 ** places;
  const rounded = Math.round(value * scale) / scale;
  return String(rounded === 0 ? 0 : rounded);
}

/** A whole percentage with no sign: `-4.6` → `5%`. */
export function formatUnsignedPercent(
  value: number | null | undefined
): string {
  return isMissing(value) ? MISSING : `${Math.abs(whole(value))}%`;
}
