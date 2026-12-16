/**
 * What the athlete side panel shows, derived from PlanMyPeak's answers.
 *
 * UI-free on purpose: the numbers a coach reads here must be the numbers the
 * PlanMyPeak athlete dashboard shows for the same athlete, so the rules live
 * in one tested place instead of inside components. Everything works on
 * full-precision values; rounding belongs to the formatters.
 */

import type {
  PlanMyPeakAthleteLoadDay,
  PlanMyPeakAthleteWeek,
  PlanMyPeakAthleteWellnessDay,
} from '@/schemas/planMyPeakAthlete.schema';

/** Days of history a trend line shows. */
export const TREND_DAYS = 28;
/** Days the resting heart rate average covers. */
export const RESTING_HR_AVERAGE_DAYS = 7;
/** Completed weeks the compliance and average figures look back over. */
export const RECENT_COMPLETED_WEEKS = 4;

const DAY_MS = 24 * 60 * 60 * 1000;

function parseCalendarDate(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return null;
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function toCalendarDate(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** `2026-12-16` shifted by whole days; the input is returned if unparsable. */
export function shiftCalendarDate(date: string, days: number): string {
  const time = parseCalendarDate(date);
  return time === null ? date : toCalendarDate(time + days * DAY_MS);
}

/**
 * Today's calendar date where the athlete lives. An unknown or invalid time
 * zone falls back to the viewer's own, which is right for most coach/athlete
 * pairs and never worse than UTC for the coach looking at the panel.
 */
export function localToday(now: Date, timeZone: string | null): string {
  const format = (zone: string | undefined): string => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const part = (type: string): string =>
      parts.find((entry) => entry.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  };

  if (timeZone) {
    try {
      return format(timeZone);
    } catch {
      // Not a zone this browser knows.
    }
  }
  return format(undefined);
}

export type FitnessKey = 'ctl' | 'atl' | 'tsb';

export interface FitnessSummary {
  /** The latest completed day on or before today, or null when there is none. */
  today: PlanMyPeakAthleteLoadDay | null;
  /** The day exactly 7 days before `today`, or null when it is not in the series. */
  weekAgo: PlanMyPeakAthleteLoadDay | null;
  /** The last 28 days of history, oldest first, for the trend lines. */
  recent: PlanMyPeakAthleteLoadDay[];
}

export function fitnessSummary(
  days: readonly PlanMyPeakAthleteLoadDay[],
  today: string
): FitnessSummary {
  const history = days
    .filter((day) => day.date <= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const latest = history[history.length - 1] ?? null;
  const weekAgoDate = latest ? shiftCalendarDate(latest.date, -7) : null;
  return {
    today: latest,
    weekAgo: history.find((day) => day.date === weekAgoDate) ?? null,
    recent: history.slice(-TREND_DAYS),
  };
}

/** Change in one series since 7 days earlier, or null without both days. */
export function fitnessChange(
  summary: FitnessSummary,
  key: FitnessKey
): number | null {
  if (!summary.today || !summary.weekAgo) {
    return null;
  }
  return summary.today[key] - summary.weekAgo[key];
}

export type FormZone = 'highRisk' | 'productive' | 'greyZone' | 'fresh';

export function formZone(tsb: number): FormZone {
  if (tsb < -30) {
    return 'highRisk';
  }
  if (tsb < -10) {
    return 'productive';
  }
  if (tsb <= 5) {
    return 'greyZone';
  }
  return 'fresh';
}

export const FORM_ZONE_LABEL: Record<FormZone, string> = {
  highRisk: 'High risk — fatigue well above fitness',
  productive: 'Productive — building fitness',
  greyZone: 'Grey zone — maintaining',
  fresh: 'Fresh — ready to perform',
};

export interface RestingHeartRateSummary {
  /** Mean over the last 7 days that recorded one, or null when none did. */
  averageBpm: number | null;
  todayBpm: number | null;
  todaySleepHours: number | null;
  /** One value per day of the last 28 (null when not recorded), oldest first. */
  trend: (number | null)[];
}

/**
 * The resting heart rate card, or null when nothing was recorded in the last
 * 28 days, so the card is left out instead of shown empty.
 */
export function restingHeartRateSummary(
  days: readonly PlanMyPeakAthleteWellnessDay[],
  today: string
): RestingHeartRateSummary | null {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const trend = Array.from({ length: TREND_DAYS }, (_, index) => {
    const date = shiftCalendarDate(today, index - (TREND_DAYS - 1));
    return byDate.get(date)?.restingHeartRateBpm ?? null;
  });
  if (trend.every((value) => value === null)) {
    return null;
  }

  const lastWeek = trend
    .slice(-RESTING_HR_AVERAGE_DAYS)
    .filter((value): value is number => value !== null);
  const todayDay = byDate.get(today);
  return {
    averageBpm:
      lastWeek.length === 0
        ? null
        : lastWeek.reduce((sum, value) => sum + value, 0) / lastWeek.length,
    todayBpm: todayDay?.restingHeartRateBpm ?? null,
    todaySleepHours: todayDay?.sleepHours ?? null,
    trend,
  };
}

const TREND_WIDTH = 120;
const TREND_HEIGHT = 32;
const TREND_INSET_Y = 3;

export const TREND_VIEW_BOX = `0 0 ${TREND_WIDTH} ${TREND_HEIGHT}`;

/**
 * SVG path of a trend line in a 120×32 box. Missing values break the line
 * into separate runs instead of being drawn as zero; a flat series sits at
 * mid-height. Null when fewer than two values exist.
 */
export function trendPath(values: readonly (number | null)[]): string | null {
  const isPresent = (value: number | null): value is number =>
    value !== null && Number.isFinite(value);
  const present = values.filter(isPresent);
  if (present.length < 2) {
    return null;
  }

  const low = Math.min(...present);
  const range = Math.max(...present) - low;
  const stepX = values.length > 1 ? TREND_WIDTH / (values.length - 1) : 0;
  const y = (value: number): number =>
    range === 0
      ? TREND_HEIGHT / 2
      : TREND_HEIGHT -
        TREND_INSET_Y -
        ((value - low) / range) * (TREND_HEIGHT - TREND_INSET_Y * 2);

  let path = '';
  let penDown = false;
  values.forEach((value, index) => {
    if (!isPresent(value)) {
      penDown = false;
      return;
    }
    path += `${penDown ? 'L' : 'M'}${(index * stepX).toFixed(1)},${y(value).toFixed(1)}`;
    penDown = true;
  });
  return path;
}

export type ProgressKey = 'tss' | 'duration' | 'sessions';

export interface ProgressRow {
  key: ProgressKey;
  actual: number;
  /** Null when PlanMyPeak sent no plan for this figure. */
  planned: number | null;
  /** Completed as a share of planned (0-100 scale), or null when nothing was planned. */
  percent: number | null;
}

function percentOf(actual: number, planned: number | null): number | null {
  return planned !== null && planned > 0 ? (actual / planned) * 100 : null;
}

/** The week's completed-against-planned rows. */
export function progressRows(week: PlanMyPeakAthleteWeek): ProgressRow[] {
  const rows: Omit<ProgressRow, 'percent'>[] = [
    { key: 'tss', actual: week.completedTss, planned: week.plannedTss },
    {
      key: 'duration',
      actual: week.durationSeconds,
      planned: week.plannedDurationSeconds,
    },
    {
      key: 'sessions',
      actual: week.activityCount,
      planned: week.plannedActivityCount,
    },
  ];
  return rows.map((row) => ({
    ...row,
    percent: percentOf(row.actual, row.planned),
  }));
}

export interface RecentLoadStats {
  /** Completed TSS as a share of planned TSS (0-100), or null when nothing was planned. */
  compliancePercent: number | null;
  /** Mean completed TSS per week, or null when there are no completed weeks. */
  averageTss: number | null;
}

/**
 * 28-day compliance and the 4-week average, over the completed weeks before
 * the current one. `weeks` is oldest first and ends with the current week.
 */
export function recentLoadStats(
  weeks: readonly PlanMyPeakAthleteWeek[]
): RecentLoadStats {
  const completedWeeks = weeks.slice(0, -1).slice(-RECENT_COMPLETED_WEEKS);
  if (completedWeeks.length === 0) {
    return { compliancePercent: null, averageTss: null };
  }
  const completed = completedWeeks.reduce(
    (sum, week) => sum + week.completedTss,
    0
  );
  const planned = completedWeeks.reduce(
    (sum, week) => sum + week.plannedTss,
    0
  );
  return {
    compliancePercent: percentOf(completed, planned),
    averageTss: completed / completedWeeks.length,
  };
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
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

/** The Monday of an ISO week (`2026-W51`) as a calendar date, or null. */
export function isoWeekMonday(isoWeek: string): string | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(isoWeek);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > 53) {
    return null;
  }
  // 4 January is always in ISO week 1.
  const fourth = Date.UTC(year, 0, 4);
  const weekday = (new Date(fourth).getUTCDay() + 6) % 7;
  return toCalendarDate(fourth - weekday * DAY_MS + (week - 1) * 7 * DAY_MS);
}

/** `2026-W51` → `Mon 14 - Sun 20 Dec`; the input when it is not an ISO week. */
export function weekRangeLabel(isoWeek: string): string {
  const monday = isoWeekMonday(isoWeek);
  const start = monday === null ? null : parseCalendarDate(monday);
  if (start === null) {
    return isoWeek;
  }
  const first = new Date(start);
  const last = new Date(start + 6 * DAY_MS);
  const day = (date: Date, index: number, withMonth: boolean): string =>
    `${WEEKDAYS[index]} ${date.getUTCDate()}${withMonth ? ` ${MONTHS[date.getUTCMonth()]}` : ''}`;
  const sameMonth = first.getUTCMonth() === last.getUTCMonth();
  return `${day(first, 0, !sameMonth)} - ${day(last, 6, true)}`;
}
