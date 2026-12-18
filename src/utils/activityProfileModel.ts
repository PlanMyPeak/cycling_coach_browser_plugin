/**
 * The rules behind the activity profile chart: the ride's power, heart rate,
 * cadence, elevation and temperature over time, the planned workout as zone
 * bars behind them and the segments PlanMyPeak detected, as PlanMyPeak's
 * activity review draws them.
 *
 * The background turns PlanMyPeak's raw samples into fixed time buckets
 * (`resampleActivityProfile`), so the panel receives a few thousand numbers
 * instead of the whole recording, and reduces the planned steps and detected
 * segments to what the chart draws (`buildActivityProfile`). The view smooths
 * and scales them with the helpers below.
 */

/** The channels the chart draws, by the key PlanMyPeak's samples use. */
export const PROFILE_SAMPLE_KEYS = {
  power: 'power_watts',
  heartRate: 'heart_rate_bpm',
  cadence: 'cadence',
  elevation: 'elevation_meters',
  temperature: 'temperature_celsius',
} as const;

export type ProfileChannel = keyof typeof PROFILE_SAMPLE_KEYS;

export const PROFILE_CHANNELS: readonly ProfileChannel[] = [
  'power',
  'heartRate',
  'cadence',
  'elevation',
  'temperature',
];

/** A channel over the ride: one mean per bucket, null where nothing was recorded. */
export type ProfileSeries = (number | null)[];

/** The recording, bucketed and cropped to where power was produced. */
export interface ProfileRecording {
  /** The width of each bucket, in seconds. */
  bucketSeconds: number;
  /** Where the first bucket starts in the recording, in seconds. */
  startSeconds: number;
  /** From the first bucket's start to the last bucket's end, in seconds. */
  durationSeconds: number;
  /** Null for a channel the ride did not record at all. */
  power: ProfileSeries | null;
  heartRate: ProfileSeries | null;
  cadence: ProfileSeries | null;
  elevation: ProfileSeries | null;
  temperature: ProfileSeries | null;
}

/** One step of the planned workout, as a bar. */
export interface PlannedStep {
  durationSeconds: number;
  /** The top of the bar: the step's highest target, else the FTP. */
  ceilingWatts: number | null;
  /** The legend position the bar is coloured by. */
  zone: number;
  cadenceLow: number | null;
  cadenceHigh: number | null;
}

/** One entry of the zone legend under the chart. */
export interface ProfileZoneLabel {
  zone: number;
  /** The zone's name; null shows its `Z{n}` badge alone. */
  name: string | null;
}

export const DETECTED_SEGMENT_TYPES = [
  'warm_up',
  'work',
  'recovery',
  'interruption',
  'cool_down',
  'other',
] as const;
export type DetectedSegmentType = (typeof DETECTED_SEGMENT_TYPES)[number];

export interface DetectedSegment {
  id: number;
  type: DetectedSegmentType;
  /** Elapsed from the activity's start, in seconds. */
  startSeconds: number;
  endSeconds: number;
  /** One-based planned steps it was matched to; empty for ride-only detections. */
  plannedStepIds: number[];
  confidence: 'high' | 'medium' | 'low';
}

/** One step of the planned workout as prescribed, on the plan's clock. */
export interface PlanStep {
  /** One-based, as detected segments name it. */
  number: number;
  name: string;
  startSeconds: number;
  endSeconds: number;
  targetWatts: number;
  zone: number;
}

/** A repeated block of the planned workout, by its first and last step. */
export interface PlanRepeat {
  firstStep: number;
  lastStep: number;
  reps: number;
}

export interface ActivityProfile extends ProfileRecording {
  /** The FTP the ride was analysed against, when PlanMyPeak gave one. */
  ftpWatts: number | null;
  plannedSteps: PlannedStep[];
  zoneLegend: ProfileZoneLabel[];
  /** Null when PlanMyPeak does not offer them for this report. */
  detectedSegments: DetectedSegment[] | null;
  /** False for a performance report, whose detections map to no planned step. */
  detectedSegmentsPlanned: boolean;
  /**
   * The planned workout the detected segments are matched to; null when they
   * are not offered, map to no plan, or the plan cannot be placed in time.
   */
  plan: { steps: PlanStep[]; repeats: PlanRepeat[] } | null;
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
 * shape is skipped; null when no sample carries any drawn channel.
 *
 * As PlanMyPeak does, the drawn view is cropped to the first through last
 * bucket with positive power, the same window for every channel, so the
 * stationary edges of a ride do not show as empty space.
 */
export function resampleActivityProfile(
  samples: readonly unknown[]
): ProfileRecording | null {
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

  const full = (index: number): ProfileSeries | null =>
    seen[index]
      ? Array.from(sums[index], (sum, bucket) =>
          counts[index][bucket] === 0
            ? null
            : Math.round((sum / counts[index][bucket]) * 10) / 10
        )
      : null;
  const channels = PROFILE_CHANNELS.map((_, index) => full(index));

  // The powered window; the whole recording when power never rose above zero.
  const power = channels[0];
  const powered = (value: number | null): boolean =>
    value !== null && value > 0;
  const first = power ? power.findIndex(powered) : -1;
  const last = power
    ? power.length - 1 - [...power].reverse().findIndex(powered)
    : -1;
  const [from, to] = first >= 0 ? [first, last + 1] : [0, bucketCount];
  const crop = (series: ProfileSeries | null): ProfileSeries | null =>
    series === null ? null : series.slice(from, to);

  return {
    bucketSeconds,
    startSeconds: from * bucketSeconds,
    durationSeconds: (to - from) * bucketSeconds,
    power: crop(channels[0]),
    heartRate: crop(channels[1]),
    cadence: crop(channels[2]),
    elevation: crop(channels[3]),
    temperature: crop(channels[4]),
  };
}

/** A power zone as PlanMyPeak lists it: its floor in watts and its name. */
export interface PowerZoneRange {
  minimum: number | null;
  label: string | null;
}

/** PlanMyPeak's names for its own six zones, used when the ride has none. */
const STANDARD_ZONE_NAMES = [
  'Recovery',
  'Endurance',
  'Tempo',
  'Threshold',
  'VO2 Max',
  'Anaerobic',
];

/**
 * The zone legend: the ride's own power zones, named as they come (a zone
 * without a name shows its badge), else PlanMyPeak's six standard zones.
 */
export function zoneLegendOf(
  zones: readonly PowerZoneRange[] | null
): ProfileZoneLabel[] {
  if (zones && zones.length > 0) {
    return zones.map((range, index) => ({
      zone: index + 1,
      name: range.label?.trim() || null,
    }));
  }
  return STANDARD_ZONE_NAMES.map((name, index) => ({
    zone: index + 1,
    name: `Z${index + 1} ${name}`,
  }));
}

/**
 * The legend position of the ride's zone that holds `watts`: the last zone
 * starting at or below it, the lowest when it is under all of them. Null
 * when there is no number or no zone with a floor.
 */
export function zoneHolding(
  watts: number | null,
  zones: readonly PowerZoneRange[] | null
): number | null {
  const floors = (zones ?? [])
    .map((range, index) => ({ minimum: range.minimum, zone: index + 1 }))
    .filter(
      (entry): entry is { minimum: number; zone: number } =>
        typeof entry.minimum === 'number' && Number.isFinite(entry.minimum)
    )
    .sort((a, b) => a.minimum - b.minimum);
  if (watts === null || !Number.isFinite(watts) || floors.length === 0) {
    return null;
  }
  let match = floors[0];
  for (const entry of floors) {
    if (entry.minimum <= watts) {
      match = entry;
    }
  }
  return match.zone;
}

/** One planned step as PlanMyPeak's analysis lists it. */
export interface PlannedStepSource {
  durationSeconds: number;
  powerLow: number | null;
  powerHigh: number | null;
  /** PlanMyPeak's own zone for the step, used when the ride's zones cannot place it. */
  zone: number;
  cadenceLow: number | null;
  cadenceHigh: number | null;
}

/**
 * The planned steps as bars: coloured by the ride's zone holding the
 * middle of the target, so a bar matches the legend chip of its colour.
 */
export function plannedStepsOf(
  steps: readonly PlannedStepSource[],
  zones: readonly PowerZoneRange[] | null,
  ftpWatts: number | null
): PlannedStep[] {
  return steps
    .filter((step) => step.durationSeconds > 0)
    .map((step) => {
      const { powerLow: low, powerHigh: high } = step;
      const target =
        low !== null && high !== null ? (low + high) / 2 : (low ?? high);
      return {
        durationSeconds: step.durationSeconds,
        ceilingWatts: high ?? ftpWatts,
        zone: zoneHolding(target, zones) ?? step.zone,
        cadenceLow: step.cadenceLow,
        cadenceHigh: step.cadenceHigh,
      };
    });
}

/**
 * Whether PlanMyPeak offers the detected segments: on a performance report
 * whenever it has any, on a compliance report once its score reaches 6.
 * A person's own review carries no score: PlanMyPeak applies that rule
 * before sending, so the list it sends is the list to show.
 */
export function detectedSegmentsOffered(
  performanceReport: boolean,
  overallCompliance: number | null,
  count: number,
  ownReview = false
): boolean {
  if (performanceReport) {
    return count > 0;
  }
  if (overallCompliance === null) {
    return ownReview && count > 0;
  }
  return overallCompliance >= 6;
}

// ── The planned workout as prescribed ───────────────────────────────────────

/** The most steps a real workout could have; more means a corrupt structure. */
const MAX_PLAN_STEPS = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** A time-based step length in whole seconds; null for distance or repetitions. */
function stepSeconds(length: unknown): number | null {
  if (!isRecord(length)) return null;
  const value = finiteNumber(length.value);
  if (value === null || value <= 0) return null;
  const minutes =
    length.unit === 'second'
      ? value / 60
      : length.unit === 'minute'
        ? value
        : length.unit === 'hour'
          ? value * 60
          : null;
  if (minutes === null) return null;
  const seconds = Math.trunc(minutes * 60);
  return seconds > 0 ? seconds : null;
}

interface StepTarget {
  type: string;
  minValue: number;
  maxValue: number;
  unit: string | null;
}

function targetsOf(step: Record<string, unknown>): StepTarget[] | null {
  if (!Array.isArray(step.targets)) return null;
  const targets: StepTarget[] = [];
  for (const target of step.targets) {
    if (!isRecord(target) || typeof target.type !== 'string') return null;
    const minValue = finiteNumber(target.minValue);
    const maxValue = finiteNumber(target.maxValue);
    if (minValue === null || maxValue === null) return null;
    targets.push({
      type: target.type,
      minValue,
      maxValue,
      unit: typeof target.unit === 'string' ? target.unit : null,
    });
  }
  return targets;
}

/** PlanMyPeak's own zone for a target, by its share of the FTP. */
function zoneByFtpShare(watts: number, ftpWatts: number): number {
  const share = watts / ftpWatts;
  if (share < 0.55) return 1;
  if (share <= 0.75) return 2;
  if (share <= 0.9) return 3;
  if (share <= 1.05) return 4;
  return 5;
}

/** What the planned workout gives the chart: its steps, its repeats and its bars. */
export interface PlannedWorkout {
  steps: PlanStep[];
  repeats: PlanRepeat[];
  /** The steps as zone bars, for a ride PlanMyPeak has not analysed. */
  bars: PlannedStepSource[];
}

/**
 * The planned workout unrolled into its steps, as PlanMyPeak places it in
 * time: each block repeated its count of times, each step as long as its
 * time-based length, aimed at the middle of its power target (a share of the
 * FTP when given as one), with a band 5% either side. Null when the plan
 * cannot be placed in time: an empty or malformed structure, a step measured
 * in distance or repetitions, no power target anywhere, or no FTP.
 */
export function expandPlannedWorkout(
  structure: unknown,
  ftpWatts: number | null,
  zones: readonly PowerZoneRange[] | null
): PlannedWorkout | null {
  if (ftpWatts === null || ftpWatts <= 0) return null;
  if (!isRecord(structure) || !Array.isArray(structure.structure)) return null;
  const blocks = structure.structure;
  if (blocks.length === 0) return null;

  const steps: PlanStep[] = [];
  const repeats: PlanRepeat[] = [];
  const bars: PlannedStepSource[] = [];
  let sawPowerTarget = false;
  let clock = 0;
  for (const block of blocks) {
    if (!isRecord(block) || !Array.isArray(block.steps)) return null;
    const reps = isRecord(block.length)
      ? finiteNumber(block.length.value)
      : null;
    if (reps === null || !Number.isSafeInteger(reps) || reps <= 0) return null;
    const firstStep = steps.length + 1;
    for (let rep = 0; rep < reps; rep += 1) {
      for (const step of block.steps) {
        if (steps.length >= MAX_PLAN_STEPS || !isRecord(step)) return null;
        const seconds = stepSeconds(step.length);
        const targets = targetsOf(step);
        if (seconds === null || targets === null) return null;
        const power = targets.find((target) => target.type === 'power');
        sawPowerTarget ||= power !== undefined;
        // PlanMyPeak's band for a step with no power target in a power workout.
        const [low, high] = power ? [power.minValue, power.maxValue] : [50, 60];
        const middle = (low + high) / 2;
        const targetWatts = targets.some(
          (target) => target.unit === 'percentOfFtp'
        )
          ? (middle * ftpWatts) / 100
          : middle;
        const cadence = targets.find((target) => target.type === 'cadence');
        const zone =
          zoneHolding(targetWatts, zones) ??
          zoneByFtpShare(targetWatts, ftpWatts);
        steps.push({
          number: steps.length + 1,
          name: typeof step.name === 'string' ? step.name : '',
          startSeconds: clock,
          endSeconds: clock + seconds,
          targetWatts,
          zone,
        });
        bars.push({
          durationSeconds: seconds,
          powerLow: targetWatts * 0.95,
          powerHigh: targetWatts * 1.05,
          zone: zoneByFtpShare(targetWatts, ftpWatts),
          cadenceLow: cadence?.minValue ?? null,
          cadenceHigh: cadence?.maxValue ?? null,
        });
        clock += seconds;
      }
    }
    if (block.type === 'repetition' && reps > 1 && block.steps.length > 0) {
      repeats.push({ firstStep, lastStep: steps.length, reps });
    }
  }
  return sawPowerTarget ? { steps, repeats, bars } : null;
}

export function buildActivityProfile(input: {
  recording: ProfileRecording | null;
  ftpWatts: number | null;
  /** The analysis' steps; null when PlanMyPeak has not analysed the ride. */
  plannedSteps: readonly PlannedStepSource[] | null;
  /** The planned workout's structure as PlanMyPeak sent it, when available. */
  plannedStructure: unknown;
  zones: readonly PowerZoneRange[] | null;
  detectedSegments: readonly DetectedSegment[];
  performanceReport: boolean;
  overallCompliance: number | null;
  /** A person's own review, whose segments PlanMyPeak already chose. */
  ownReview?: boolean;
}): ActivityProfile | null {
  if (input.recording === null) {
    return null;
  }
  const offered = detectedSegmentsOffered(
    input.performanceReport,
    input.overallCompliance,
    input.detectedSegments.length,
    input.ownReview === true
  );
  const workout = expandPlannedWorkout(
    input.plannedStructure,
    input.ftpWatts,
    input.zones
  );
  // The analysis owns the bars once it exists; before that, the plan.
  const barSources = input.plannedSteps ?? workout?.bars ?? [];
  return {
    ...input.recording,
    ftpWatts: input.ftpWatts,
    // Bars need an FTP to be scaled against, as on PlanMyPeak.
    plannedSteps:
      input.ftpWatts === null
        ? []
        : plannedStepsOf(barSources, input.zones, input.ftpWatts),
    zoneLegend: zoneLegendOf(input.zones),
    detectedSegments: offered
      ? input.detectedSegments
          .filter(
            (segment) =>
              segment.startSeconds >= 0 &&
              segment.endSeconds > segment.startSeconds
          )
          .map((segment) => ({
            ...segment,
            plannedStepIds: input.performanceReport
              ? []
              : segment.plannedStepIds,
          }))
      : null,
    detectedSegmentsPlanned: !input.performanceReport,
    plan:
      offered && !input.performanceReport && workout
        ? { steps: workout.steps, repeats: workout.repeats }
        : null,
  };
}

/** PlanMyPeak's heat-map colour per zone; a zone past 7 takes the last. */
const ZONE_COLORS = [
  '#a3b1bd',
  '#1ba1dc',
  '#1db868',
  '#f7b032',
  '#ff5c3c',
  '#cc1b11',
  '#7f1d1d',
];
export function zoneFill(zone: number): string {
  return ZONE_COLORS[Math.min(Math.max(zone, 1), ZONE_COLORS.length) - 1];
}

/** The planned workout's length, in seconds. */
export function plannedSeconds(steps: readonly PlannedStep[]): number {
  return steps.reduce((sum, step) => sum + step.durationSeconds, 0);
}

/** The time the chart spans: the longer of the plan and the recording. */
export function profileSpanSeconds(profile: ActivityProfile): number {
  return (
    Math.max(plannedSeconds(profile.plannedSteps), profile.durationSeconds) || 1
  );
}

/** The narrowest a planned bar is drawn, in plot units, so a sprint stays visible. */
const MIN_BAR_WIDTH = 1;

/** Each planned bar's left and right edge across a plot `width` wide. */
export function plannedBarEdges(
  steps: readonly PlannedStep[],
  spanSeconds: number,
  width: number
): { start: number; end: number }[] {
  const scale = spanSeconds > 0 ? width / spanSeconds : 0;
  let elapsed = 0;
  return steps.map((step) => {
    const start = elapsed * scale;
    elapsed += step.durationSeconds;
    const end = elapsed * scale;
    if (end - start >= MIN_BAR_WIDTH) {
      return { start, end };
    }
    return start + MIN_BAR_WIDTH <= width
      ? { start, end: start + MIN_BAR_WIDTH }
      : { start: Math.max(0, width - MIN_BAR_WIDTH), end: width };
  });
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

function peak(values: Iterable<number | null>): number {
  let highest = 0;
  for (const value of values) {
    if (value !== null && value > highest) {
      highest = value;
    }
  }
  return highest;
}

function lowHigh(series: ProfileSeries): [number, number] | null {
  let low = Infinity;
  let high = -Infinity;
  for (const value of series) {
    if (value !== null) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  return low === Infinity ? null : [low, high];
}

/** The heart-rate axis: 40 bpm at the bottom, the peak plus 5% at the top, never under 140. */
export const HR_AXIS_FLOOR_BPM = 40;
export function heartRateAxisMax(series: ProfileSeries | null): number {
  const padded = Math.max(140, peak(series ?? []) * 1.05);
  return Math.ceil(padded / 10) * 10;
}

/** The bpm labels: every 40 bpm from 80 up to the axis top. */
export function bpmLabels(axisMax: number): number[] {
  const labels: number[] = [];
  for (let bpm = 80; bpm <= axisMax; bpm += 40) {
    labels.push(bpm);
  }
  return labels;
}

/**
 * The power axis, zero to a whole 100 W: 10% above the higher of the drawn
 * power's peak and the highest planned target, and high enough that the FTP
 * sits no higher than 95% of it. With no power drawn and no plan, twice the
 * FTP.
 */
export function powerAxisMax(
  drawnPower: ProfileSeries | null,
  ceilings: readonly (number | null)[],
  ftpWatts: number | null
): number {
  const highest = Math.max(peak(drawnPower ?? []), peak(ceilings));
  if (highest === 0 && ftpWatts !== null) {
    return 2 * ftpWatts;
  }
  const top = Math.max(highest * 1.1, (ftpWatts ?? 0) / 0.95, 100);
  return Math.ceil(top / 100) * 100;
}

/** Watts gridlines: every 200 W, wider when that would need more than 8. */
export function wattGridlines(axisMax: number): number[] {
  if (axisMax <= 0) {
    return [];
  }
  let step = 200;
  while (Math.ceil(axisMax / step) > 8) {
    step += 200;
  }
  const lines: number[] = [];
  for (let watts = step; watts < axisMax; watts += step) {
    lines.push(watts);
  }
  return lines;
}

export interface ValueRange {
  low: number;
  high: number;
}

/** Cadence on its own scale: 5% padding (2 rpm at least), on whole 10 rpm, never below 0. */
export function cadenceRange(
  series: ProfileSeries | null,
  steps: readonly PlannedStep[]
): ValueRange {
  const values = [
    ...(series ?? []),
    ...steps.flatMap((step) => [step.cadenceLow, step.cadenceHigh]),
  ];
  const span = lowHigh(values);
  if (span === null) {
    return { low: 0, high: 120 };
  }
  const pad = Math.max(2, (span[1] - span[0]) * 0.05);
  const low = Math.max(0, Math.floor((span[0] - pad) / 10) * 10);
  const high = Math.ceil((span[1] + pad) / 10) * 10;
  return { low, high: high > low ? high : low + 10 };
}

/** Elevation and temperature on their own scales, padded so the line never grazes an edge. */
export function paddedRange(
  series: ProfileSeries | null,
  minimumPad: number
): ValueRange {
  const span = lowHigh(series ?? []);
  if (span === null) {
    return { low: 0, high: minimumPad * 2 };
  }
  const pad = Math.max(minimumPad, (span[1] - span[0]) * 0.05);
  return { low: span[0] - pad, high: span[1] + pad };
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

/** Planned step ids as PlanMyPeak lists them: `3`, `3-5`, or `2, 4`. */
export function stepIdsText(ids: readonly number[]): string {
  if (ids.length === 0) {
    return '—';
  }
  if (ids.length === 1) {
    return String(ids[0]);
  }
  const consecutive = ids.every(
    (id, index) => index === 0 || id === ids[index - 1] + 1
  );
  return consecutive ? `${ids[0]}-${ids[ids.length - 1]}` : ids.join(', ');
}

/** PlanMyPeak's names for the kinds of detected segment. */
export const DETECTED_SEGMENT_LABEL: Record<DetectedSegmentType, string> = {
  warm_up: 'Warm-up',
  work: 'Work',
  recovery: 'Recovery',
  interruption: 'Stop',
  cool_down: 'Cool-down',
  other: 'Other',
};

/** An unmatched part's kind, as PlanMyPeak names it next to "unmatched". */
export const UNMATCHED_SEGMENT_LABEL: Record<DetectedSegmentType, string> = {
  ...DETECTED_SEGMENT_LABEL,
  other: 'Extra riding',
};

/**
 * The mean power between two elapsed times of the activity, weighted by
 * bucket, from the buckets the panel holds. Null where none was recorded.
 */
export function averagePowerBetween(
  profile: ProfileRecording,
  startSeconds: number,
  endSeconds: number
): number | null {
  if (profile.power === null) {
    return null;
  }
  const from = Math.max(
    0,
    Math.floor((startSeconds - profile.startSeconds) / profile.bucketSeconds)
  );
  const to = Math.min(
    profile.power.length,
    Math.ceil((endSeconds - profile.startSeconds) / profile.bucketSeconds)
  );
  let sum = 0;
  let count = 0;
  for (let index = from; index < to; index += 1) {
    const value = profile.power[index];
    if (value !== null) {
      sum += value;
      count += 1;
    }
  }
  return count === 0 ? null : Math.round(sum / count);
}
