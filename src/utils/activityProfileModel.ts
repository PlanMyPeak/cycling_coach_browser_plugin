/**
 * The rules behind the activity profile chart: the ride's power, heart rate,
 * cadence and elevation over time, as PlanMyPeak's activity review draws
 * them.
 *
 * The background turns PlanMyPeak's raw samples into fixed time buckets
 * (`resampleActivityProfile`), so the panel receives a few thousand numbers
 * instead of the whole recording. The view smooths and scales them with the
 * helpers below.
 */

/** The channels the chart draws, by the key PlanMyPeak's samples use. */
export const PROFILE_SAMPLE_KEYS = {
  power: 'power_watts',
  heartRate: 'heart_rate_bpm',
  cadence: 'cadence',
  elevation: 'elevation_meters',
} as const;

export type ProfileChannel = keyof typeof PROFILE_SAMPLE_KEYS;

export const PROFILE_CHANNELS: readonly ProfileChannel[] = [
  'power',
  'heartRate',
  'cadence',
  'elevation',
];

/** A channel over the ride: one mean per bucket, null where nothing was recorded. */
export type ProfileSeries = (number | null)[];

export interface ActivityProfile {
  /** The width of each bucket, in seconds. */
  bucketSeconds: number;
  /** From the first bucket's start to the last bucket's end, in seconds. */
  durationSeconds: number;
  /** Null for a channel the ride did not record at all. */
  power: ProfileSeries | null;
  heartRate: ProfileSeries | null;
  cadence: ProfileSeries | null;
  elevation: ProfileSeries | null;
  /** The FTP the ride was analysed against, when PlanMyPeak gave one. */
  ftpWatts: number | null;
}

/** The narrowest bucket; also the smoothing slider's step. */
export const PROFILE_MIN_BUCKET_SECONDS = 5;
/** Rides longer than this many buckets get wider ones. */
export const PROFILE_MAX_BUCKETS = 2000;

export interface RawProfileSample {
  offsetMilliseconds: number;
  values: Record<string, unknown>;
}

function isRawSample(value: unknown): value is RawProfileSample {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const sample = value as Record<string, unknown>;
  return (
    typeof sample.offsetMilliseconds === 'number' &&
    Number.isFinite(sample.offsetMilliseconds) &&
    sample.offsetMilliseconds >= 0 &&
    typeof sample.values === 'object' &&
    sample.values !== null
  );
}

/**
 * PlanMyPeak's samples as the chart's buckets. A sample in an unexpected
 * shape is skipped; null when no sample carries any of the four channels.
 */
export function resampleActivityProfile(
  samples: readonly unknown[],
  ftpWatts: number | null
): ActivityProfile | null {
  const usable = samples.filter(isRawSample);
  if (usable.length === 0) {
    return null;
  }
  const lastSecond = Math.max(
    ...usable.map((sample) => sample.offsetMilliseconds / 1000)
  );
  const bucketSeconds =
    Math.max(
      PROFILE_MIN_BUCKET_SECONDS,
      Math.ceil(lastSecond / PROFILE_MAX_BUCKETS / PROFILE_MIN_BUCKET_SECONDS) *
        PROFILE_MIN_BUCKET_SECONDS
    ) || PROFILE_MIN_BUCKET_SECONDS;
  const bucketCount = Math.floor(lastSecond / bucketSeconds) + 1;

  const sums = PROFILE_CHANNELS.map(() => new Float64Array(bucketCount));
  const counts = PROFILE_CHANNELS.map(() => new Uint32Array(bucketCount));
  const seen = PROFILE_CHANNELS.map(() => false);

  for (const sample of usable) {
    const bucket = Math.floor(sample.offsetMilliseconds / 1000 / bucketSeconds);
    PROFILE_CHANNELS.forEach((channel, index) => {
      const value = sample.values[PROFILE_SAMPLE_KEYS[channel]];
      if (typeof value === 'number' && Number.isFinite(value)) {
        sums[index][bucket] += value;
        counts[index][bucket] += 1;
        seen[index] = true;
      }
    });
  }
  if (!seen.some(Boolean)) {
    return null;
  }

  const series = (index: number): ProfileSeries | null =>
    seen[index]
      ? Array.from(sums[index], (sum, bucket) =>
          counts[index][bucket] === 0
            ? null
            : Math.round((sum / counts[index][bucket]) * 10) / 10
        )
      : null;

  return {
    bucketSeconds,
    durationSeconds: bucketCount * bucketSeconds,
    power: series(0),
    heartRate: series(1),
    cadence: series(2),
    elevation: series(3),
    ftpWatts,
  };
}

/** PlanMyPeak's smoothing slider: off to a minute, in steps, 30 s at first. */
export const PROFILE_SMOOTHING_MAX_SECONDS = 60;
export const PROFILE_SMOOTHING_INITIAL_SECONDS = 30;

/**
 * A centred rolling mean over `windowSeconds`, skipping gaps. Off (0) or a
 * window no wider than a bucket returns the series as it is.
 */
export function smoothProfileSeries(
  series: ProfileSeries,
  bucketSeconds: number,
  windowSeconds: number
): ProfileSeries {
  const width = Math.round(windowSeconds / bucketSeconds);
  if (width <= 1) {
    return series;
  }
  const half = Math.floor(width / 2);
  return series.map((value, index) => {
    if (value === null) {
      return null;
    }
    let sum = 0;
    let count = 0;
    for (
      let at = Math.max(0, index - half);
      at <= Math.min(series.length - 1, index + half);
      at += 1
    ) {
      const entry = series[at];
      if (entry !== null) {
        sum += entry;
        count += 1;
      }
    }
    return sum / count;
  });
}

function peak(series: ProfileSeries | null): number {
  let highest = 0;
  for (const value of series ?? []) {
    if (value !== null && value > highest) {
      highest = value;
    }
  }
  return highest;
}

/** The heart-rate axis: 40 bpm at the bottom, the peak plus 5% at the top, never under 140. */
export const HR_AXIS_FLOOR_BPM = 40;
export function heartRateAxisMax(series: ProfileSeries | null): number {
  const padded = Math.max(140, peak(series) * 1.05);
  return Math.ceil(padded / 10) * 10;
}

/** The power axis: zero to a whole 100 W above both the ride's peak and its FTP. */
export function powerAxisMax(
  series: ProfileSeries | null,
  ftpWatts: number | null
): number {
  const top = Math.max(peak(series), (ftpWatts ?? 0) * 1.1, 100);
  return Math.ceil(top / 100) * 100;
}

/** Power gridline values: every 100 W, or every 200 W above 600 W. */
export function wattGridlines(axisMax: number): number[] {
  const step = axisMax > 600 ? 200 : 100;
  const ticks: number[] = [];
  for (let watts = step; watts < axisMax; watts += step) {
    ticks.push(watts);
  }
  return ticks;
}

/** Times along the bottom: about five, on whole 5, 10, 15, 30 or 60 minutes. */
export function profileTimeTicks(durationSeconds: number): number[] {
  const steps = [300, 600, 900, 1800, 3600, 7200];
  const step =
    steps.find((candidate) => durationSeconds / candidate <= 5) ?? 7200;
  const ticks: number[] = [];
  for (let second = 0; second <= durationSeconds; second += step) {
    ticks.push(second);
  }
  return ticks;
}

/** Elapsed time as a clock: `0:00`, `45:00`, `1:30:00`. */
export function formatElapsed(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  const two = (value: number): string => String(value).padStart(2, '0');
  return hours > 0
    ? `${hours}:${two(minutes)}:${two(secs)}`
    : `${minutes}:${two(secs)}`;
}
