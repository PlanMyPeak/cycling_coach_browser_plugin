/**
 * UI-free rules behind the athlete side panel's power sections. They mirror
 * PlanMyPeak's power analysis, so the panel and the analysis read the same
 * for the same athlete and range. Values stay at full precision here and are
 * rounded only where they are displayed.
 */

import type {
  PlanMyPeakAthleteFatigueResistance,
  PlanMyPeakAthletePeakPower,
  PlanMyPeakDateRange,
  PlanMyPeakFatigueAfterWork,
  PlanMyPeakFatigueRating,
  PlanMyPeakPowerLevel,
  PlanMyPeakPowerLevelKey,
} from '@/schemas/planMyPeakAthlete.schema';
import { shiftCalendarDate } from '@/utils/athletePanelModel';

/** The power sections cover the last 90 days, as the analysis does by default. */
export const POWER_ANALYSIS_DAYS = 90;

/** The last `days` days ending on, and including, `today`. */
export function trailingRange(
  today: string,
  days: number
): PlanMyPeakDateRange {
  return { start: shiftCalendarDate(today, -(days - 1)), end: today };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from one calendar day to another (negative when earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS
  );
}

/** Five evenly spaced days across a range, first and last included. */
export function chartDates(range: PlanMyPeakDateRange): string[] {
  const span = daysBetween(range.start, range.end);
  return [
    ...new Set(
      [0, 0.25, 0.5, 0.75, 1].map((share) =>
        shiftCalendarDate(range.start, Math.round(span * share))
      )
    ),
  ];
}

export interface LinearTrend {
  slope: number;
  intercept: number;
}

/**
 * The least-squares line through the points. Null with fewer than two
 * points or when every x is the same.
 */
export function linearTrend(
  points: readonly { x: number; y: number }[]
): LinearTrend | null {
  const present = points.filter(
    (point) => Number.isFinite(point.x) && Number.isFinite(point.y)
  );
  const count = present.length;
  if (count < 2) {
    return null;
  }
  const meanX = present.reduce((sum, point) => sum + point.x, 0) / count;
  const meanY = present.reduce((sum, point) => sum + point.y, 0) / count;
  let sxx = 0;
  let sxy = 0;
  for (const point of present) {
    sxx += (point.x - meanX) ** 2;
    sxy += (point.x - meanX) * (point.y - meanY);
  }
  if (sxx === 0) {
    return null;
  }
  const slope = sxy / sxx;
  return { slope, intercept: meanY - slope * meanX };
}

/** One tracked peak: best power, or best normalized power, over `seconds`. */
export interface PeakSeries {
  key: string;
  seconds: number;
  normalized: boolean;
}

const power = (seconds: number): PeakSeries => ({
  key: `power${seconds}`,
  seconds,
  normalized: false,
});
const normalized = (seconds: number): PeakSeries => ({
  key: `normalized${seconds}`,
  seconds,
  normalized: true,
});

/** The durations drawn together, by the energy system they speak to. */
export const DAILY_PEAK_GROUPS = {
  sprint: [power(5), power(10), power(20)],
  anaerobic: [power(30), power(60), power(120)],
  vo2max: [power(180), power(300), power(480)],
  threshold: [power(1200), power(2400), power(3600), normalized(3600)],
  endurance: [power(5400), power(7200), power(10800), normalized(7200)],
} as const satisfies Record<string, readonly PeakSeries[]>;

export type DailyPeakGroup = keyof typeof DAILY_PEAK_GROUPS;

export const DAILY_PEAK_GROUP_KEYS = Object.keys(
  DAILY_PEAK_GROUPS
) as DailyPeakGroup[];

export const DAILY_PEAK_GROUP_LABEL: Record<DailyPeakGroup, string> = {
  sprint: 'Sprint',
  anaerobic: 'Anaerobic',
  vo2max: 'VO2max',
  threshold: 'Threshold',
  endurance: 'Endurance',
};

export const DEFAULT_DAILY_PEAK_GROUP: DailyPeakGroup = 'threshold';

export interface DailyPeakSeriesView {
  series: PeakSeries;
  /** The day's best, by days since the range's first day. */
  points: { date: string; dayIndex: number; watts: number }[];
  /** The straight line through the points across the whole range. */
  trend: { startWatts: number; endWatts: number; wattsPerWeek: number } | null;
}

/**
 * Each series of a group over the range: its day bests and the
 * least-squares trend through them. Days outside the range are left out.
 */
export function dailyPeakSeries(
  days: PlanMyPeakAthletePeakPower['days'],
  range: PlanMyPeakDateRange,
  group: DailyPeakGroup
): DailyPeakSeriesView[] {
  const lastIndex = daysBetween(range.start, range.end);
  return DAILY_PEAK_GROUPS[group].map((series) => {
    const points = days.flatMap((day) => {
      const watts = day.values[series.key];
      const dayIndex = daysBetween(range.start, day.date);
      return watts === null ||
        watts === undefined ||
        !Number.isFinite(watts) ||
        dayIndex < 0 ||
        dayIndex > lastIndex
        ? []
        : [{ date: day.date, dayIndex, watts }];
    });
    const line = linearTrend(
      points.map((point) => ({ x: point.dayIndex, y: point.watts }))
    );
    return {
      series,
      points,
      trend: line && {
        startWatts: line.intercept,
        endWatts: line.intercept + line.slope * lastIndex,
        wattsPerWeek: line.slope * 7,
      },
    };
  });
}

/** A weekly change in whole watts with a true minus sign: `−5 W/week`. */
export function weeklyChange(wattsPerWeek: number): {
  text: string;
  declining: boolean;
} {
  const rounded = Math.round(wattsPerWeek);
  const sign = rounded < 0 ? '−' : rounded > 0 ? '+' : '';
  return {
    text: `${sign}${Math.abs(rounded)} W/week`,
    declining: rounded < 0,
  };
}

/** Durations of the range-peak rows, s. */
export const RANGE_PEAK_DURATIONS = [5, 60, 300, 1200] as const;

export interface RangePeakTile {
  durationSeconds: number;
  /** Best power in the range, unrounded; null without a ride that long. */
  watts: number | null;
  /** The first day the range's best was ridden. */
  date: string | null;
  /** The best ever, never below the range's best; null when unknown. */
  bestWatts: number | null;
  /** `watts` as a share of the best ever (0-1). */
  share: number | null;
  isBest: boolean;
}

/**
 * The range's best at each duration against the best ever. Shares come from
 * unrounded watts, so a row reads as a best ever only when it really is one.
 */
export function rangePeakTiles(
  data: Pick<PlanMyPeakAthletePeakPower, 'days' | 'allTime'>
): RangePeakTile[] {
  const allTime = new Map(
    data.allTime.map((peak) => [peak.durationSeconds, peak.watts])
  );
  return RANGE_PEAK_DURATIONS.map((durationSeconds) => {
    const key = `power${durationSeconds}`;
    let watts: number | null = null;
    let date: string | null = null;
    for (const day of data.days) {
      const value = day.values[key];
      if (
        value === null ||
        value === undefined ||
        (watts !== null && value <= watts)
      ) {
        continue;
      }
      watts = value;
      date = day.date;
    }
    const known = allTime.get(durationSeconds) ?? null;
    const bestWatts =
      known === null ? watts : watts === null ? known : Math.max(known, watts);
    const share =
      watts !== null && bestWatts !== null && bestWatts > 0
        ? watts / bestWatts
        : null;
    return {
      durationSeconds,
      watts,
      date,
      bestWatts,
      share,
      isBest: watts !== null && bestWatts !== null && watts >= bestWatts,
    };
  });
}

/** A rounded range; one side is null where it is open. */
export interface LevelRange {
  from: number | null;
  to: number | null;
}

export interface PowerLevelRow {
  key: PlanMyPeakPowerLevelKey;
  power: LevelRange | null;
  /** Share of modeled FTP, for the five levels up to threshold. */
  percent: LevelRange | null;
  /** How long the model holds the power, for the four levels above. */
  duration: LevelRange | null;
}

export const POWER_LEVEL_LABEL: Record<PlanMyPeakPowerLevelKey, string> = {
  neuromuscular: 'Neuromuscular',
  anaerobicPower: 'Anaerobic power',
  anaerobicCapacity: 'Anaerobic capacity',
  aboveThreshold: 'Above threshold',
  threshold: 'Threshold',
  subThreshold: 'Sub-threshold',
  tempo: 'Tempo',
  endurance: 'Endurance',
  recovery: 'Recovery',
};

/** Levels with this index or more (lowest = 0) show durations, not %FTP. */
const FIRST_DURATION_LEVEL = 5;

function rounded(value: number | null | undefined): number | null {
  return value === null || value === undefined || !Number.isFinite(value)
    ? null
    : Math.round(value);
}

function levelRange(from: number | null, to: number | null): LevelRange | null {
  const a = rounded(from);
  const b = rounded(to);
  return a === null && b === null ? null : { from: a, to: b };
}

/**
 * Rows of the power-levels table, lowest level first. The top level is
 * open-ended: no upper power, so no shortest duration.
 */
export function powerLevelRows(
  levels: readonly PlanMyPeakPowerLevel[],
  ftp: number | null
): PowerLevelRow[] {
  return [...levels].reverse().map((level, index) => {
    const durationLevel = index >= FIRST_DURATION_LEVEL;
    const percentOf = (watts: number | null): number | null =>
      watts === null || ftp === null || !(ftp > 0) ? null : (watts / ftp) * 100;
    return {
      key: level.key,
      power: levelRange(level.minPower, level.maxPower),
      percent: durationLevel
        ? null
        : levelRange(percentOf(level.minPower), percentOf(level.maxPower)),
      duration: durationLevel
        ? levelRange(
            level.maxPower === null ? null : level.minDurationSeconds,
            level.maxDurationSeconds
          )
        : null,
    };
  });
}

/** Durations the fatigue section compares, s. */
export const FATIGUE_PEAK_DURATIONS = [300, 1200] as const;

/**
 * The fresh peak (W) for a duration; null when the range has no ride with
 * power, or none that long. PlanMyPeak reports the best of no rides as 0 W,
 * which is not a value to show.
 */
export function freshPeak(
  data: Pick<
    PlanMyPeakAthleteFatigueResistance,
    'freshPeaks' | 'workoutsWithPower'
  >,
  durationSeconds: number
): number | null {
  if (data.workoutsWithPower === 0) {
    return null;
  }
  const watts = data.freshPeaks.find(
    (peak) => peak.durationSeconds === durationSeconds
  )?.watts;
  return watts !== null && watts !== undefined && watts > 0 ? watts : null;
}

export interface ThresholdPeakView {
  watts: number;
  /** Post-work / fresh − 1 (−0.1 is a 10% loss). */
  decline: number;
  /** Share of the fresh peak kept after the work (0.9 = 90%). */
  kept: number;
  rating: PlanMyPeakFatigueRating;
}

/**
 * The post-work peak of a duration with its decline, share kept and
 * PlanMyPeak's rating. Null when no ride went past the threshold (the raw
 * 0 W / −100% / bad then stands for "nothing to compare", not a measured
 * loss) or when any part of the comparison is missing.
 */
export function thresholdPeakView(
  afterWork: PlanMyPeakFatigueAfterWork,
  durationSeconds: number
): ThresholdPeakView | null {
  if (afterWork.workoutsPastThreshold === 0) {
    return null;
  }
  const peak = afterWork.peaks.find(
    (entry) => entry.durationSeconds === durationSeconds
  );
  if (
    !peak ||
    peak.watts === null ||
    peak.decline === null ||
    peak.rating === null
  ) {
    return null;
  }
  return {
    watts: peak.watts,
    decline: peak.decline,
    kept: 1 + peak.decline,
    rating: peak.rating,
  };
}

export interface ChartAxis {
  min: number;
  max: number;
  ticks: number[];
}

const STEP_MANTISSAS = [1, 2, 2.5, 5, 10] as const;

/** The smallest round step (1, 2, 2.5, 5 × a power of ten) of at least `rough`. */
function roundStep(rough: number): number {
  if (!(rough > 0) || !Number.isFinite(rough)) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  for (const mantissa of STEP_MANTISSAS) {
    if (mantissa * magnitude >= rough * (1 - 1e-9)) {
      return mantissa * magnitude;
    }
  }
  return 10 * magnitude;
}

/**
 * A watts axis on round numbers around the values, in about five steps of
 * at least 5 W. `fromZero` anchors it at 0, as a power-duration curve reads.
 */
export function powerAxis(
  values: readonly number[],
  { fromZero = false }: { fromZero?: boolean } = {}
): ChartAxis {
  const finite = values.filter(Number.isFinite);
  const high = finite.length > 0 ? Math.max(...finite) : 100;
  const low = fromZero || finite.length === 0 ? 0 : Math.min(...finite);
  const step = roundStep(Math.max((high - low) / 5, 5));
  const min = fromZero ? 0 : Math.floor(low / step) * step;
  let max = Math.ceil(high / step) * step;
  if (max <= min) {
    max = min + step;
  }
  const ticks: number[] = [];
  for (let tick = min; tick <= max + step * 1e-9; tick += step) {
    ticks.push(Math.round(tick * 1000) / 1000);
  }
  return { min, max, ticks };
}

/** Durations a curve's time axis may label, s. */
const DURATION_TICKS = [
  1, 5, 15, 30, 60, 120, 300, 600, 1200, 3600, 7200, 14400, 28800,
] as const;

export interface DurationAxis {
  min: number;
  max: number;
  ticks: number[];
  /** Where a duration sits between the axis ends, 0 to 1, on a log scale. */
  position: (durationSeconds: number) => number;
}

/** A logarithmic time axis over the durations given. */
export function durationAxis(durations: readonly number[]): DurationAxis {
  const positive = durations.filter((value) => value > 0);
  const min = Math.max(1, Math.min(...positive, 1));
  const max = Math.max(min * 10, ...positive);
  const logMin = Math.log10(min);
  const logSpan = Math.log10(max) - logMin;
  return {
    min,
    max,
    ticks: DURATION_TICKS.filter((tick) => tick >= min && tick <= max),
    position: (durationSeconds) =>
      (Math.log10(Math.min(Math.max(durationSeconds, min), max)) - logMin) /
      logSpan,
  };
}
