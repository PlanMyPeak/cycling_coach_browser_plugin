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

export const DECOUPLING_TIER_TEXT: Record<DecouplingTier, string> = {
  efficiency_gain:
    'Efficiency gain; usually a cold start where heart rate caught up to the effort.',
  good: 'Under 5%: excellent aerobic stability.',
  moderate: '5-10%: moderate drift; fatigue, heat or pacing showing up.',
  concerning:
    'Above 10%: significant decoupling; check fueling, heat or aerobic base.',
};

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
    "No heart-rate data was recorded for this workout, so aerobic decoupling can't be measured.",
  no_power_stream:
    "No power data was recorded for this workout, so aerobic decoupling can't be measured.",
  no_power_or_ftp:
    'Aerobic decoupling needs recorded power and an FTP for the athlete.',
  duration_below_minimum:
    'The recorded Zone 2 segment is shorter than 45 minutes, so decoupling would not be meaningful.',
  insufficient_zone2_duration:
    'Aerobic decoupling needs a continuous Zone 2 segment of at least 45 minutes.',
  computation_error:
    'Something went wrong working out aerobic decoupling for this workout.',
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

/** The power shown for a group: normalised when any repeat has it. */
export function repeatPowerMetric(
  group: RepeatGroup
): 'normalizedPowerW' | 'avgPowerW' {
  return group.efforts.some((effort) => effort.normalizedPowerW !== null)
    ? 'normalizedPowerW'
    : 'avgPowerW';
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
    if (delta !== null && baseline !== null && baseline !== 0) {
      if (Math.abs(delta) / Math.abs(baseline) > COMPARISON_NOISE_SHARE) {
        tone = delta > 0 !== lowerIsBetter ? 'better' : 'worse';
      }
    }
    return [{ key, label, value, baseline, delta, tone }];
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

// ── Coach feedback ──────────────────────────────────────────────────────────

/** What the feedback card says when there is no feedback to show. */
export function feedbackEmptyText(
  status: ActivityFeedbackStatus,
  activity: { isCompleted: boolean; isAnalyzable: boolean }
): string {
  if (status === 'awaiting_selection') {
    return 'Two versions of the feedback are waiting for the coach to choose one in PlanMyPeak.';
  }
  if (status === 'pending') {
    return 'Feedback for this activity is being prepared.';
  }
  if (status === 'failed') {
    return 'Feedback could not be generated for this activity.';
  }
  if (status === 'analysis_only') {
    return 'This activity was too old for feedback when it was analysed.';
  }
  if (!activity.isCompleted) {
    return 'Feedback can be generated once the workout is completed.';
  }
  if (!activity.isAnalyzable) {
    return "Feedback needs a recorded power stream and an FTP, so it isn't available for this ride.";
  }
  return 'No feedback has been generated for this activity yet.';
}
