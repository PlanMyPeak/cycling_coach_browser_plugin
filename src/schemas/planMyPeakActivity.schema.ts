/**
 * PlanMyPeak's answers about one activity, and what the athlete side panel is
 * given of them.
 *
 * The response schemas are tolerant on purpose. Only identity is strict (the
 * activity id and the athlete it belongs to): a wrong identity must fail,
 * because it would show one athlete's ride under another. Everything else is
 * read section by section, so a feedback block in an unexpected shape costs
 * the feedback card and nothing more.
 *
 * The review answer carries the ride's full sample streams. The background
 * projects it to the handful of fields below; the streams reach the panel
 * only as the profile chart's time buckets, never as recorded.
 */

import { z } from 'zod';

import {
  DETECTED_SEGMENT_TYPES,
  type ActivityProfile,
} from '@/utils/activityProfileModel';
import { logger } from '@/utils/logger';

const PLANMYPEAK_ACTIVITY_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPlanMyPeakActivityId(value: unknown): value is string {
  return typeof value === 'string' && PLANMYPEAK_ACTIVITY_ID.test(value);
}

/**
 * The fallback of a block that came in an unexpected shape. It names the
 * block in the development log and nothing else: a card that reads "nothing
 * there" because PlanMyPeak changed a shape must be tellable from one that is
 * really empty. Never the content.
 */
function fallback<T>(block: string, value: T): () => T {
  return () => {
    logger.debug(`[PlanMyPeak activity] unexpected shape: ${block}`);
    return value;
  };
}

const finite = z.number().refine(Number.isFinite);
const optionalNumber = finite.nullish().catch(null);
const optionalText = z.string().nullish().catch(null);
const textList = z.array(z.string()).catch([]);

// ── Resolution ──────────────────────────────────────────────────────────────

/**
 * The lookup of the PlanMyPeak activity synced from a TrainingPeaks workout.
 * PlanMyPeak answers only for an activity of the athlete named in the path;
 * any extra field is ignored.
 */
export const PlanMyPeakActivityLookupResponseSchema = z.object({
  activityId: z.string().regex(PLANMYPEAK_ACTIVITY_ID),
});

/**
 * Which PlanMyPeak activity a TrainingPeaks workout is: `lookup` when
 * PlanMyPeak named it, `override` for the development mock or typed id, and
 * `not_available` when PlanMyPeak has no activity for the workout.
 */
export type PlanMyPeakActivityResolution =
  | { status: 'not_available' }
  | {
      status: 'resolved';
      activityId: string;
      source: 'lookup' | 'override';
    };

// ── Review: the activity, the coach feedback and aerobic decoupling ─────────

const SegmentNoteSchema = z.object({
  segmentLabel: z.string(),
  note: z.string(),
});

const FeedbackSchema = z.object({
  narrative: z.string().catch(''),
  strengths: textList,
  areasForImprovement: textList,
  actionItems: textList,
  segmentNotes: z.array(SegmentNoteSchema).catch([]),
  /** How closely the ride followed the plan, 0 to 10. Coach sessions only. */
  overallCompliance: optionalNumber,
  generatedAt: optionalText,
  // Read item by item in the background (`DetectedSegmentSchema`), so one odd
  // entry is dropped rather than costing the feedback card.
  detectedSegments: z.array(z.unknown()).nullish().catch(null),
});

/** One segment PlanMyPeak detected in the ride. */
export const DetectedSegmentSchema = z.object({
  detectedSegmentId: z.number().int().min(1),
  segmentType: z.enum(DETECTED_SEGMENT_TYPES),
  startSeconds: finite.min(0),
  endSeconds: finite.min(0),
  plannedSegmentIds: z.array(z.number().int().min(1)).catch([]),
  matchConfidence: z.enum(['high', 'medium', 'low']).catch('low'),
});

const PowerZoneSchema = z.object({
  label: optionalText,
  minimum: optionalNumber,
});
const powerZoneList = z.array(PowerZoneSchema).nullish().catch(null);

/** One planned step as PlanMyPeak's compliance analysis lists it. */
const PlannedStepSchema = z.object({
  planned_duration_sec: finite,
  planned_power_low: optionalNumber,
  planned_power_high: optionalNumber,
  planned_zone: z.number().int().catch(1),
  planned_cadence_low: optionalNumber,
  planned_cadence_high: optionalNumber,
});

export const ACTIVITY_FEEDBACK_STATUSES = [
  'ready',
  'awaiting_selection',
  'failed',
  'analysis_only',
  'pending',
  'none',
] as const;
export type ActivityFeedbackStatus =
  (typeof ACTIVITY_FEEDBACK_STATUSES)[number];

const DecouplingAvailableSchema = z.object({
  available: z.literal(true),
  totalDecayPct: finite,
  firstHalfEf: finite,
  secondHalfEf: finite,
  direction: z.enum(['positive_drift', 'stable', 'efficiency_gain']),
  confidence: z.enum(['high', 'medium', 'low']),
  durationSec: finite,
  segmentSource: z.enum(['planned', 'actual']).nullish().catch(null),
  ftpUnverified: z.boolean().nullish().catch(null),
});

const DecouplingSuppressedSchema = z.object({
  available: z.literal(false),
  suppressedReason: z.string(),
});

const DecouplingSchema = z.union([
  DecouplingAvailableSchema,
  DecouplingSuppressedSchema,
]);

export const PlanMyPeakActivityReviewResponseSchema = z.object({
  activity: z.object({
    id: z.string().regex(PLANMYPEAK_ACTIVITY_ID),
    athleteId: z.string().min(1),
    title: optionalText,
    workoutDate: optionalText,
    startTime: optionalText,
    plannedAt: optionalText,
    workoutType: optionalText,
    activitySubtype: optionalText,
    isCompleted: z.boolean().catch(false),
    isAnalyzable: z.boolean().catch(true),
    actual: z
      .object({ durationSeconds: optionalNumber, tss: optionalNumber })
      .nullish()
      .catch(fallback('activity.actual', null)),
    // The activity's resolved load, and its planned target for a ride
    // without one: read for the TSS in the header only.
    load: z
      .object({ tss: optionalNumber })
      .nullish()
      .catch(fallback('activity.load', null)),
    planned: z
      .object({ tss: optionalNumber })
      .nullish()
      .catch(fallback('activity.planned', null)),
    // The recording: read loosely here and sample by sample in the
    // background, so one odd sample is skipped rather than failing the chart.
    details: z
      .object({
        availability: z.string().catch(''),
        samples: z.array(z.unknown()).catch([]),
        zoneDefinitions: z
          .array(
            z.object({
              kind: z.string().catch(''),
              unit: z.string().catch(''),
              threshold: optionalNumber,
              zones: powerZoneList,
            })
          )
          .catch([]),
      })
      .nullish()
      .catch(fallback('activity.details', null)),
    // The planned workout: walked step by step in the background
    // (`expandPlannedWorkout`), so an odd structure costs the plan lane only.
    plannedStructure: z
      .object({
        availability: z.string().catch(''),
        structure: z.unknown(),
      })
      .nullish()
      .catch(fallback('activity.plannedStructure', null)),
  }),
  feedback: FeedbackSchema.nullish().catch(fallback('feedback', null)),
  // The compliance analysis: only the planned steps and the FTP it used are
  // read, for the chart's zone bars.
  pythonAnalysis: z
    .object({
      analysis: z
        .object({
          segments: z.array(PlannedStepSchema).catch([]),
        })
        .nullish()
        .catch(null),
      context: z.object({ athlete_ftp: optionalNumber }).nullish().catch(null),
    })
    .nullish()
    .catch(fallback('pythonAnalysis', null)),
  analysisKind: z.enum(['compliance', 'performance']).nullish().catch(null),
  athleteFtpWatts: optionalNumber,
  athletePowerZones: powerZoneList,
  feedbackStatus: z
    .enum(ACTIVITY_FEEDBACK_STATUSES)
    .catch(fallback('feedbackStatus', 'none' as const)),
  coachEditedMarkdown: optionalText,
  /** PlanMyPeak's explanation of the compliance score. Coach sessions only. */
  complianceSummary: optionalText,
  derivedMetrics: z
    .object({
      metrics: z
        .object({
          aerobicDecoupling: DecouplingSchema.nullish().catch(
            fallback('derivedMetrics.metrics.aerobicDecoupling', null)
          ),
          completedLoad: z
            .object({
              available: z.boolean().catch(false),
              completedLoadTss: optionalNumber,
            })
            .nullish()
            .catch(fallback('derivedMetrics.metrics.completedLoad', null)),
        })
        .nullish()
        .catch(fallback('derivedMetrics.metrics', null)),
    })
    .nullish()
    .catch(fallback('derivedMetrics', null)),
  // Absent means "hide what was not computed", as PlanMyPeak reads it.
  suppressEmptyMetrics: z.boolean().catch(true),
  // Absent means "nothing to compare".
  hasComparableSessions: z.boolean().catch(false),
});

export type PlanMyPeakActivityReviewResponse = z.infer<
  typeof PlanMyPeakActivityReviewResponseSchema
>;

export interface ActivityFeedback {
  narrative: string;
  strengths: string[];
  areasForImprovement: string[];
  actionItems: string[];
  segmentNotes: { segmentLabel: string; note: string }[];
}

export type ActivityDecoupling =
  | {
      available: true;
      totalDecayPct: number;
      firstHalfEf: number;
      secondHalfEf: number;
      direction: 'positive_drift' | 'stable' | 'efficiency_gain';
      confidence: 'high' | 'medium' | 'low';
      durationSec: number;
      segmentSource: 'planned' | 'actual' | null;
      ftpUnverified: boolean;
    }
  | { available: false; suppressedReason: string };

/** Where PlanMyPeak's analysis took the ride to have happened. */
export type RideEnvironment = 'indoor' | 'outdoor';

/** PlanMyPeak's coach-only read of how closely the ride followed the plan. */
export interface ActivityCompliance {
  /** A whole score from 0 to 10, or null when none was given. */
  score: number | null;
  summary: string | null;
  /** Null when the ride's kind does not say. */
  environment: RideEnvironment | null;
}

/** What the panel is given of the review answer. */
export interface PlanMyPeakActivityReview {
  activityId: string;
  title: string | null;
  /** `YYYY-MM-DD`, or null when the activity carries no usable date. */
  date: string | null;
  sport: string | null;
  /** The ride's kind as PlanMyPeak labels it (`Indoor cycling`); null if none. */
  kind: string | null;
  durationSeconds: number | null;
  /** The ride's TSS as PlanMyPeak shows it in the review header; null if none. */
  tss: number | null;
  isCompleted: boolean;
  isAnalyzable: boolean;
  feedback: ActivityFeedback | null;
  feedbackStatus: ActivityFeedbackStatus;
  /** The coach's own edit of the feedback, as they wrote it. */
  coachEditedMarkdown: string | null;
  /** Null when nothing was computed for the activity. */
  decoupling: ActivityDecoupling | null;
  suppressEmptyMetrics: boolean;
  hasComparableSessions: boolean;
  /** Null when PlanMyPeak sent neither a score nor a summary. */
  compliance: ActivityCompliance | null;
  /** When the feedback was written, as an ISO time; null when unknown. */
  analyzedAt: string | null;
  /** The ride over time, in buckets; null without a usable recording. */
  profile: ActivityProfile | null;
}

// ── Efforts within the ride ─────────────────────────────────────────────────

const EffortSchema = z.object({
  id: z.string(),
  athleteId: z.string(),
  startSeconds: finite,
  movingSeconds: finite,
  zonePosition: finite,
  avgPowerW: optionalNumber,
  normalizedPowerW: optionalNumber,
  avgHrBpm: optionalNumber,
  efficiency: optionalNumber,
  decouplingPct: optionalNumber,
  maxHrBpm: optionalNumber,
  pctFtp: optionalNumber,
  avgCadenceRpm: optionalNumber,
  powerCvPct: optionalNumber,
  hrDrop60sBpm: optionalNumber,
});

export const PlanMyPeakActivityEffortsResponseSchema = z.object({
  activityId: z.string(),
  efforts: z.array(EffortSchema),
});

export interface RideEffort {
  id: string;
  startSeconds: number;
  movingSeconds: number;
  zonePosition: number;
  avgPowerW: number | null;
  normalizedPowerW: number | null;
  avgHrBpm: number | null;
  /** Normalised power over average heart rate. */
  efficiency: number | null;
  decouplingPct: number | null;
  maxHrBpm: number | null;
  /** Average power as a share of the ride's FTP, in percent. */
  pctFtp: number | null;
  avgCadenceRpm: number | null;
  /** How much power varied within the effort. */
  powerCvPct: number | null;
  /** Heart-rate drop in the minute after the effort. */
  hrDrop60sBpm: number | null;
}

export interface PlanMyPeakActivityEfforts {
  /** In ride order. Empty when the ride has none. */
  efforts: RideEffort[];
}

// ── Comparison with earlier rides of the same session ───────────────────────

const ComparisonSessionSchema = z.object({
  activityId: z.string(),
  workoutDate: z.string(),
  label: z.string().catch(''),
  isAnchor: z.boolean().catch(false),
  durationSeconds: optionalNumber,
  avgPowerWatts: optionalNumber,
  normalizedPowerWatts: optionalNumber,
  tss: optionalNumber,
  avgHeartRateBpm: optionalNumber,
  aerobicDecouplingPct: optionalNumber,
});

const ComparisonSessionsSchema = z
  .array(ComparisonSessionSchema)
  .catch(fallback('comparison sessions', []));

export const ACTIVITY_COMPARISON_DIRECTIONS = [
  'improved',
  'flat',
  'regressed',
] as const;
export type ComparisonDirection =
  (typeof ACTIVITY_COMPARISON_DIRECTIONS)[number];

export const PlanMyPeakActivityComparisonResponseSchema = z.object({
  activityId: z.string(),
  eligible: z.boolean().catch(false),
  comparison: z
    .object({
      sessions: ComparisonSessionsSchema,
      feedback: z
        .object({
          narrative: z.string().catch(''),
          strengths: textList,
          actionItems: textList,
        })
        .nullish()
        .catch(fallback('comparison.feedback', null)),
      verdict: z
        .object({
          direction: z.enum(ACTIVITY_COMPARISON_DIRECTIONS),
          trainingPeaksNote: optionalText,
        })
        .nullish()
        .catch(fallback('comparison.verdict', null)),
      droppedMatches: z.array(z.unknown()).catch([]),
    })
    .nullish()
    .catch(fallback('comparison', null)),
  sessions: ComparisonSessionsSchema,
  droppedMatches: z.array(z.unknown()).catch([]),
});

export interface ComparedRide {
  activityId: string;
  /** `YYYY-MM-DD`. */
  workoutDate: string;
  label: string;
  isAnchor: boolean;
  durationSeconds: number | null;
  avgPowerWatts: number | null;
  normalizedPowerWatts: number | null;
  tss: number | null;
  avgHeartRateBpm: number | null;
  aerobicDecouplingPct: number | null;
}

export interface PlanMyPeakActivityComparison {
  /** Whether PlanMyPeak has earlier rides this one can be compared with. */
  eligible: boolean;
  /** Oldest first, this ride last. Empty when nothing is compared. */
  sessions: ComparedRide[];
  /** Null until PlanMyPeak has written its read of the comparison. */
  verdict: {
    direction: ComparisonDirection;
    trainingPeaksNote: string | null;
  } | null;
  narrative: string | null;
  strengths: string[];
  actionItems: string[];
  /** Matching rides PlanMyPeak left out of the comparison. */
  droppedCount: number;
}
