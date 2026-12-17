/**
 * UI-free rules behind the activity view of the athlete side panel.
 *
 * They mirror what PlanMyPeak's own activity page shows for the same ride:
 * which efforts count as repeats of each other, where the decoupling tiers
 * sit, how this ride is set against earlier ones. A component that works any
 * of this out on its own will drift from that page; change the rule here.
 */

import type {
  ComparedRide,
  ActivityDecoupling,
  RideEffort,
  RideEnvironment,
  ActivityFeedbackStatus,
} from '@/schemas/planMyPeakActivity.schema';

// ── Aerobic decoupling ──────────────────────────────────────────────────────

export const DECOUPLING_GOOD_BELOW_PCT = 5;
export const DECOUPLING_HIGH_FROM_PCT = 10;

export type DecouplingTier =
  | 'efficiency_gain'
  | 'good'
  | 'moderate'
  | 'concerning';

export function decouplingTier(pct: number): DecouplingTier {
  if (pct < 0) return 'efficiency_gain';
  if (pct < DECOUPLING_GOOD_BELOW_PCT) return 'good';
  if (pct < DECOUPLING_HIGH_FROM_PCT) return 'moderate';
  return 'concerning';
}

/**
 * Where a decoupling value sits on the three-band track (good, caution,
 * bad), as a percentage of its width. Each band is a third; the middle one
 * spans 5-10%, and the outer ones reach one band's worth past their edge.
 * Kept a little in from either end so the marker is always seen whole.
 */
export function decouplingTrackPosition(pct: number): number {
  const low = DECOUPLING_GOOD_BELOW_PCT;
  const high = DECOUPLING_HIGH_FROM_PCT;
  const span = high - low;
  const third = 100 / 3;
  const position =
    pct < low
      ? ((pct - (low - span)) / span) * third
      : pct <= high
        ? third + ((pct - low) / span) * third
        : 2 * third + ((pct - high) / span) * third;
  return Math.min(98, Math.max(2, position));
}

export const DECOUPLING_DIRECTION_LABEL: Record<
  'positive_drift' | 'stable' | 'efficiency_gain',
  string
> = {
  positive_drift: 'Drift',
  stable: 'Stable',
  efficiency_gain: 'Efficiency gain',
};

/** The one reason that is shown even when empty metrics are hidden. */
const ALWAYS_SHOWN_REASON = 'no_power_or_ftp';

const DECOUPLING_REASON_TEXT: Record<string, string> = {
  no_hr_stream:
    "No heart-rate data was recorded for this workout, so we can't measure aerobic decoupling.",
  no_power_stream:
    'We have your heart-rate data, but no power data — decoupling needs both to compare effort to response.',
  no_work_intervals:
    "We couldn't find a sustained steady effort in this session — decoupling is measured over time, not in short bursts.",
  hr_unusable:
    'The selected segment does not have enough usable heart-rate data in both halves for a reliable comparison.',
  duration_below_minimum:
    'The recorded Zone 2 segment is shorter than 45 minutes, so decoupling would not be meaningful.',
  stop_go_motion_pattern:
    'This workout has too much stop-and-go — decoupling needs a steady effort to measure the drift cleanly.',
  no_planned_structure_and_telemetry_inconclusive:
    "There was no planned workout to compare against, and we couldn't reliably pick out a steady effort from the data.",
  no_power_or_ftp:
    'We have your power data, but no FTP is set for the athlete — decoupling needs FTP for its baseline.',
  insufficient_zone2_duration:
    'Aerobic decoupling needs a continuous planned Zone 2 segment of at least 45 minutes.',
  power_unusable:
    'The selected segment has incomplete or invalid power data, so decoupling would not be reliable.',
  actual_zone2_execution_insufficient:
    'The selected segment did not contain enough recorded Zone 2 riding for aerobic decoupling.',
  effort_not_steady:
    'Power varied too much across the selected segment for a reliable first-half to second-half comparison.',
  computation_error:
    'Something went wrong working out aerobic decoupling for this workout. The other measurements are unaffected, and the problem has been logged for us to look into.',
};

const DECOUPLING_REASON_FALLBACK =
  'Aerobic decoupling could not be measured for this workout.';

export function decouplingReasonText(reason: string): string {
  return DECOUPLING_REASON_TEXT[reason] ?? DECOUPLING_REASON_FALLBACK;
}

/**
 * Whether the decoupling card is drawn at all. Nothing computed draws
 * nothing; a metric PlanMyPeak could not measure is drawn only when the
 * review says to show empty metrics, or for the missing-power reason.
 */
export function isDecouplingShown(
  decoupling: ActivityDecoupling | null,
  suppressEmptyMetrics: boolean
): boolean {
  if (decoupling === null) {
    return false;
  }
  if (decoupling.available) {
    return true;
  }
  return (
    !suppressEmptyMetrics || decoupling.suppressedReason === ALWAYS_SHOWN_REASON
  );
}

// ── Similar efforts: repeats of the same effort within the ride ─────────────

/** Two efforts are repeats when their moving time is within this share. */
export const REPEAT_DURATION_TOLERANCE_PCT = 10;

export interface RepeatGroup {
  zonePosition: number;
  /** The shortest moving time in the group, in seconds. */
  durationSeconds: number;
  /** In ride order; two or more. */
  efforts: RideEffort[];
}

/**
 * Efforts in the same zone whose moving time is within 10% of the shortest
 * of them. The window is anchored on the shortest so groups cannot chain.
 * Groups of two or more only, longest first, the earlier one first on a tie.
 */
export function groupRepeatsInRide(
  efforts: readonly RideEffort[]
): RepeatGroup[] {
  const byZone = new Map<number, RideEffort[]>();
  for (const effort of efforts) {
    const zone = byZone.get(effort.zonePosition) ?? [];
    zone.push(effort);
    byZone.set(effort.zonePosition, zone);
  }

  const groups: RepeatGroup[] = [];
  for (const [zonePosition, zone] of byZone) {
    const sorted = [...zone].sort((a, b) => a.movingSeconds - b.movingSeconds);
    let index = 0;
    while (index < sorted.length) {
      const shortest = sorted[index].movingSeconds;
      const limit = shortest * (1 + REPEAT_DURATION_TOLERANCE_PCT / 100);
      let end = index + 1;
      while (end < sorted.length && sorted[end].movingSeconds <= limit) {
        end += 1;
      }
      if (end - index >= 2) {
        groups.push({
          zonePosition,
          durationSeconds: shortest,
          efforts: sorted
            .slice(index, end)
            .sort((a, b) => a.startSeconds - b.startSeconds),
        });
      }
      index = end;
    }
  }

  return groups.sort(
    (a, b) =>
      b.durationSeconds - a.durationSeconds ||
      a.efforts[0].startSeconds - b.efforts[0].startSeconds
  );
}

/** How a metric's change across the repeats reads. */
export type RepeatTone = 'good' | 'watch' | 'bad' | 'muted';

export type RepeatMetricKey =
  | 'avgPower'
  | 'normalizedPower'
  | 'avgHr'
  | 'maxHr'
  | 'pctFtp'
  | 'cadence'
  | 'efficiency'
  | 'decoupling'
  | 'powerVariability'
  | 'hrDrop';

/** How a value of the metric is written: whole, up to two decimals, or up to one. */
export type RepeatMetricFormat = 'whole' | 'upToTwo' | 'upToOne';

export interface RepeatMetric {
  key: RepeatMetricKey;
  label: string;
  unit: string;
  field: keyof RideEffort;
  format: RepeatMetricFormat;
  /** Watts and beats read as a difference too: `+6 · 2%`. */
  showsDelta: boolean;
  /** What a rise from the first repeat to the last means. */
  rising: 'good' | 'watch' | 'bad' | 'none';
  /** The colour of the metric's line, as PlanMyPeak draws it. */
  color: string;
}

/** Every metric a repeat can be read by, in the order they are offered. */
export const REPEAT_METRICS: readonly RepeatMetric[] = [
  {
    key: 'avgPower',
    label: 'Avg power',
    unit: 'W',
    field: 'avgPowerW',
    format: 'whole',
    showsDelta: true,
    rising: 'good',
    color: '#38bdf8',
  },
  {
    key: 'normalizedPower',
    label: 'Normalised power',
    unit: 'W',
    field: 'normalizedPowerW',
    format: 'whole',
    showsDelta: true,
    rising: 'good',
    color: '#ec4899',
  },
  {
    key: 'avgHr',
    label: 'Avg HR',
    unit: 'bpm',
    field: 'avgHrBpm',
    format: 'whole',
    showsDelta: true,
    rising: 'watch',
    color: '#f59e0b',
  },
  {
    key: 'maxHr',
    label: 'Max HR',
    unit: 'bpm',
    field: 'maxHrBpm',
    format: 'whole',
    showsDelta: true,
    rising: 'watch',
    color: '#9333ea',
  },
  {
    key: 'pctFtp',
    label: '%FTP',
    unit: '%',
    field: 'pctFtp',
    format: 'whole',
    showsDelta: false,
    rising: 'good',
    color: '#2563eb',
  },
  {
    key: 'cadence',
    label: 'Avg cadence',
    unit: 'rpm',
    field: 'avgCadenceRpm',
    format: 'whole',
    showsDelta: false,
    rising: 'none',
    color: '#0891b2',
  },
  {
    key: 'efficiency',
    label: 'Efficiency',
    unit: 'W/bpm',
    field: 'efficiency',
    format: 'upToTwo',
    showsDelta: false,
    rising: 'good',
    color: '#15803d',
  },
  {
    key: 'decoupling',
    label: 'Decoupling',
    unit: '%',
    field: 'decouplingPct',
    format: 'upToOne',
    showsDelta: false,
    rising: 'bad',
    color: '#22c55e',
  },
  {
    key: 'powerVariability',
    label: 'Power variability',
    unit: 'VI',
    field: 'powerCvPct',
    format: 'upToOne',
    showsDelta: false,
    rising: 'watch',
    color: '#a16207',
  },
  {
    key: 'hrDrop',
    label: 'HR drop',
    unit: 'bpm',
    field: 'hrDrop60sBpm',
    format: 'whole',
    showsDelta: true,
    rising: 'good',
    color: '#dc2626',
  },
];

function hasMetric(group: RepeatGroup, metric: RepeatMetric): boolean {
  return group.efforts.some((effort) => effort[metric.field] !== null);
}

/** The metrics at least one repeat of the group recorded. */
export function availableRepeatMetrics(group: RepeatGroup): RepeatMetric[] {
  return REPEAT_METRICS.filter((metric) => hasMetric(group, metric));
}

/**
 * The metrics shown before the coach chooses: normalised power when any
 * repeat has it (else average power), average heart rate, and efficiency
 * when any repeat has it.
 */
export function defaultRepeatMetricKeys(group: RepeatGroup): RepeatMetricKey[] {
  const has = (key: RepeatMetricKey): boolean =>
    hasMetric(
      group,
      REPEAT_METRICS.find((metric) => metric.key === key) as RepeatMetric
    );
  return [
    has('normalizedPower') ? 'normalizedPower' : 'avgPower',
    'avgHr',
    ...(has('efficiency') ? (['efficiency'] as const) : []),
  ];
}

/** The most metrics shown at once. */
export const REPEAT_METRICS_MAX_SHOWN = 6;

/**
 * The repeats named along the top of the rows: the first, the last and the
 * quarter points of the count between them, each once.
 */
export function repeatAxisTicks(count: number): number[] {
  if (count < 1) {
    return [];
  }
  const ticks = [1, count * 0.25, count * 0.5, count * 0.75, count].map(
    (tick) => Math.max(1, Math.round(tick))
  );
  return [...new Set(ticks)];
}

/** A change smaller than this share of the first repeat is not toned. */
export const REPEAT_CHANGE_NOISE_PCT = 2;

export interface RepeatMetricRow {
  metric: RepeatMetric;
  /** One per repeat, in ride order; null where the repeat has no value. */
  values: (number | null)[];
  first: number | null;
  last: number | null;
  low: number | null;
  high: number | null;
  /** Last minus first. */
  delta: number | null;
  changePct: number | null;
  tone: RepeatTone;
}

/** One metric across the repeats of a group, first to last. */
export function repeatMetricRow(
  group: RepeatGroup,
  metric: RepeatMetric
): RepeatMetricRow {
  const values = group.efforts.map(
    (effort) => effort[metric.field] as number | null
  );
  const recorded = values.filter((value): value is number => value !== null);
  const first = values[0];
  const last = values[values.length - 1];
  const change = changePct(first, last);

  let tone: RepeatTone = 'muted';
  if (
    change !== null &&
    Math.abs(change) >= REPEAT_CHANGE_NOISE_PCT &&
    metric.rising !== 'none'
  ) {
    const rose = change > 0;
    // A fall turns good into bad and bad into good; "watch" stays "watch".
    tone =
      metric.rising === 'watch'
        ? 'watch'
        : (metric.rising === 'good') === rose
          ? 'good'
          : 'bad';
  }

  return {
    metric,
    values,
    first,
    last,
    low: recorded.length ? Math.min(...recorded) : null,
    high: recorded.length ? Math.max(...recorded) : null,
    delta: first !== null && last !== null ? last - first : null,
    changePct: change,
    tone,
  };
}

/** Change from the first value to the last, as a share of the first. */
export function changePct(
  first: number | null,
  last: number | null
): number | null {
  if (first === null || last === null || first === 0) {
    return null;
  }
  return ((last - first) / Math.abs(first)) * 100;
}

export interface RepeatTakeaway {
  firstHrBpm: number;
  lastHrBpm: number;
  meanPowerW: number;
  /** Null when efficiency is missing on either end. */
  efficiencyChangePct: number | null;
}

/**
 * What happened across the repeats, first to last. Needs power and heart
 * rate on both ends; otherwise there is nothing to say.
 */
export function repeatTakeaway(group: RepeatGroup): RepeatTakeaway | null {
  const first = group.efforts[0];
  const last = group.efforts[group.efforts.length - 1];
  if (
    first.avgPowerW === null ||
    last.avgPowerW === null ||
    first.avgHrBpm === null ||
    last.avgHrBpm === null
  ) {
    return null;
  }
  const powers = group.efforts
    .map((effort) => effort.avgPowerW)
    .filter((value): value is number => value !== null);
  return {
    firstHrBpm: first.avgHrBpm,
    lastHrBpm: last.avgHrBpm,
    meanPowerW: powers.reduce((sum, value) => sum + value, 0) / powers.length,
    efficiencyChangePct: changePct(first.efficiency, last.efficiency),
  };
}

// ── Comparison with earlier rides ───────────────────────────────────────────

/** A change smaller than this share of the baseline is noise. */
export const COMPARISON_NOISE_SHARE = 0.02;
/** Decoupling within this many points of zero is neither good nor bad. */
export const DECOUPLING_TONE_FROM_PCT = 3;

export type ComparisonTone = 'better' | 'worse' | 'neutral';

export type ComparisonKpiKey =
  | 'avgPower'
  | 'avgHr'
  | 'normalizedPower'
  | 'decoupling';

export interface ComparisonKpi {
  key: ComparisonKpiKey;
  label: string;
  /** This ride's value. */
  value: number | null;
  /** The mean of the earlier rides that recorded it; null when none did. */
  baseline: number | null;
  /** This ride minus the baseline. */
  delta: number | null;
  tone: ComparisonTone;
  /**
   * How far this ride sits from the baseline next to the widest any ride
   * did, 0-100: the length of the bar under the tile.
   */
  barPct: number;
}

const KPI_FIELDS: readonly {
  key: ComparisonKpiKey;
  label: string;
  field: keyof ComparedRide;
  lowerIsBetter: boolean;
}[] = [
  {
    key: 'avgPower',
    label: 'Avg power',
    field: 'avgPowerWatts',
    lowerIsBetter: false,
  },
  {
    key: 'avgHr',
    label: 'Avg HR',
    field: 'avgHeartRateBpm',
    lowerIsBetter: true,
  },
  {
    key: 'normalizedPower',
    label: 'Normalised power',
    field: 'normalizedPowerWatts',
    lowerIsBetter: false,
  },
  {
    key: 'decoupling',
    label: 'Decoupling',
    field: 'aerobicDecouplingPct',
    lowerIsBetter: true,
  },
];

/** This ride in a comparison: the one marked as such, else the last. */
export function comparisonAnchor(
  sessions: readonly ComparedRide[]
): ComparedRide | null {
  return (
    sessions.find((session) => session.isAnchor) ??
    sessions[sessions.length - 1] ??
    null
  );
}

/**
 * This ride against the mean of the earlier ones. Decoupling is left out
 * when this ride has none.
 */
export function comparisonKpis(
  sessions: readonly ComparedRide[]
): ComparisonKpi[] {
  const anchor = comparisonAnchor(sessions);
  if (anchor === null) {
    return [];
  }
  const earlier = sessions.filter((session) => session !== anchor);

  return KPI_FIELDS.flatMap(({ key, label, field, lowerIsBetter }) => {
    const value = anchor[field] as number | null;
    if (key === 'decoupling' && value === null) {
      return [];
    }
    const recorded = earlier
      .map((session) => session[field] as number | null)
      .filter((entry): entry is number => entry !== null);
    const baseline =
      recorded.length === 0
        ? null
        : recorded.reduce((sum, entry) => sum + entry, 0) / recorded.length;
    const delta = value !== null && baseline !== null ? value - baseline : null;

    let tone: ComparisonTone = 'neutral';
    if (delta !== null && baseline !== null) {
      if (
        Math.abs(delta) / (Math.abs(baseline) || 1) >
        COMPARISON_NOISE_SHARE
      ) {
        tone = delta > 0 !== lowerIsBetter ? 'better' : 'worse';
      }
    }
    const widest = Math.max(
      ...recorded.map((entry) => Math.abs(entry - (baseline ?? 0))),
      Math.abs(delta ?? 0)
    );
    const barPct =
      delta === null || widest === 0
        ? 0
        : Math.min(100, Math.round((Math.abs(delta) / widest) * 100));
    return [{ key, label, value, baseline, delta, tone, barPct }];
  });
}

export function decouplingCellTone(value: number | null): ComparisonTone {
  if (value === null || Math.abs(value) < DECOUPLING_TONE_FROM_PCT) {
    return 'neutral';
  }
  return value > 0 ? 'worse' : 'better';
}

export const COMPARISON_VERDICT_LABEL: Record<
  'improved' | 'flat' | 'regressed',
  string
> = {
  improved: 'Improved',
  flat: 'Held steady',
  regressed: 'Down on last time',
};

/** The line under the comparison's heading. */
export function comparisonDescription(
  sessions: readonly ComparedRide[]
): string {
  const anchor = sessions.find((session) => session.isAnchor);
  const earlier = sessions.filter((session) => !session.isAnchor).length;
  if (!anchor || earlier === 0) {
    return 'How this ride compares to the same session done before, over the last 12 months. Based on recorded power, heart rate, and intensity — not compliance.';
  }
  return `${anchor.label} versus the last ${earlier} ${earlier === 1 ? 'time' : 'times'} it was ridden, over 12 months. Based on recorded power, heart rate, and intensity — not compliance.`;
}

// ── Coach feedback ──────────────────────────────────────────────────────────

/** What the feedback card says when there is no feedback to show. */
export function feedbackEmptyText(
  status: ActivityFeedbackStatus,
  activity: { isCompleted: boolean; isAnalyzable: boolean }
): string {
  // PlanMyPeak's wording, without the buttons the panel does not have.
  if (status === 'awaiting_selection') {
    return 'Two AI feedback versions were generated for this activity. Pick the one you think is better in PlanMyPeak.';
  }
  if (status === 'pending') {
    return 'Generating AI feedback…';
  }
  if (status === 'failed') {
    return 'AI coach feedback could not be generated for this activity. You can retry generation in PlanMyPeak.';
  }
  if (status === 'analysis_only') {
    return "This activity was already more than 48 hours old when it first reached us, so it received the compliance analysis only — AI coach feedback isn't generated automatically for back-dated workouts. You can generate it in PlanMyPeak.";
  }
  if (!activity.isCompleted) {
    return 'AI feedback can be generated once the workout is completed.';
  }
  if (!activity.isAnalyzable) {
    return "AI feedback needs a recorded power stream and an FTP, so it isn't available for this ride.";
  }
  return 'No AI feedback has been generated for this activity yet.';
}

// ── Compliance ──────────────────────────────────────────────────────────────

const INDOOR_RIDE_KINDS = ['bike:indoor', 'bike:virtual'];
const OUTDOOR_RIDE_KINDS = [
  'bike:road',
  'bike:gravel',
  'bike:mountain',
  'bike:cyclocross',
  'bike:e_bike',
];

/**
 * Where the analysis took the ride to have happened, from the activity's
 * kind. Null for a kind ridden either way and for an unknown one: nothing is
 * said then, as on PlanMyPeak.
 */
export function rideEnvironment(
  kind: string | null | undefined
): RideEnvironment | null {
  if (!kind) {
    return null;
  }
  if (INDOOR_RIDE_KINDS.includes(kind)) {
    return 'indoor';
  }
  return OUTDOOR_RIDE_KINDS.includes(kind) ? 'outdoor' : null;
}

const RIDE_KIND_LABEL: Readonly<Record<string, string>> = {
  'bike:road': 'Road cycling',
  'bike:gravel': 'Gravel cycling',
  'bike:mountain': 'Mountain biking',
  'bike:track': 'Track cycling',
  'bike:cyclocross': 'Cyclocross',
  'bike:indoor': 'Indoor cycling',
  'bike:virtual': 'Virtual cycling',
  'bike:e_bike': 'E-bike',
  'bike:hand_cycling': 'Hand cycling',
};

/**
 * The label of a ride's kind as PlanMyPeak shows it beside the sport. Only a
 * known cycling kind has one; anything else shows the sport alone.
 */
export function rideKindLabel(kind: string | null | undefined): string | null {
  return (kind && RIDE_KIND_LABEL[kind]) || null;
}

/** The figures an activity's TSS may come from, as the review sends them. */
export interface ActivityTssSources {
  loadTss: number | null | undefined;
  actualTss: number | null | undefined;
  completedLoad:
    | { available: boolean; completedLoadTss?: number | null }
    | null
    | undefined;
  plannedTss: number | null | undefined;
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * The TSS PlanMyPeak's review header shows: the activity's resolved load,
 * else the provider's figure, else the in-house completed load, else the
 * planned target of a ride with none yet.
 */
export function activityTss(sources: ActivityTssSources): number | null {
  const completed = sources.completedLoad?.available
    ? finiteOrNull(sources.completedLoad.completedLoadTss)
    : null;
  return (
    finiteOrNull(sources.loadTss) ??
    finiteOrNull(sources.actualTss) ??
    completed ??
    finiteOrNull(sources.plannedTss)
  );
}

/** A compliance score is a whole number from 0 to 10; anything else is none. */
export function complianceScoreOf(
  value: number | null | undefined
): number | null {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 10
    ? value
    : null;
}
