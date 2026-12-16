/**
 * PlanMyPeak responses read by the athlete side panel.
 *
 * Each schema keeps only the fields the panel uses and is strict about those:
 * the training-load and weekly-summary responses are large, additive shapes,
 * so unknown fields are dropped rather than rejected, while a missing or
 * mistyped field the panel shows is a validation failure, never a guess.
 */

import { z } from 'zod';

/**
 * A PlanMyPeak athlete id as it may appear in a URL path: letters, digits and
 * hyphens only. Anything else is refused before it can be put in a request.
 */
export const PLANMYPEAK_ATHLETE_ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

export function isPlanMyPeakAthleteId(value: unknown): value is string {
  return typeof value === 'string' && PLANMYPEAK_ATHLETE_ID_PATTERN.test(value);
}

const AthleteIdSchema = z.string().regex(PLANMYPEAK_ATHLETE_ID_PATTERN);

/**
 * Lookup of a PlanMyPeak athlete by TrainingPeaks athlete id.
 *
 * Provisional: the endpoint does not exist yet, so this shape is the one the
 * extension expects, not one it has observed.
 */
export const PlanMyPeakAthleteLookupResponseSchema = z.object({
  athleteId: AthleteIdSchema,
  displayName: z.string(),
});

export type PlanMyPeakAthleteLookupResponse = z.infer<
  typeof PlanMyPeakAthleteLookupResponseSchema
>;

const CalendarDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const TrainingLoadDaySchema = z.object({
  date: CalendarDateSchema,
  ctl: z.number(),
  atl: z.number(),
  tsb: z.number(),
  warmUp: z.boolean(),
  projected: z.boolean(),
});

export type PlanMyPeakTrainingLoadDay = z.infer<typeof TrainingLoadDaySchema>;

export const PlanMyPeakTrainingLoadResponseSchema = z.discriminatedUnion(
  'available',
  [
    z.object({
      available: z.literal(true),
      days: z.array(TrainingLoadDaySchema),
    }),
    z.object({
      available: z.literal(false),
      reason: z.string(),
    }),
  ]
);

export type PlanMyPeakTrainingLoadResponse = z.infer<
  typeof PlanMyPeakTrainingLoadResponseSchema
>;

const PlannedTotalsSchema = z.object({
  tss: z.number().optional(),
  durationSeconds: z.number().optional(),
  activityCount: z.number().optional(),
});

const WeeklySummaryWeekSchema = z.object({
  isoWeek: z.string().regex(/^\d{4}-W\d{2}$/),
  totals: z.object({
    activityCount: z.number(),
    durationSeconds: z.number(),
    tss: z.number(),
    distanceMeters: z.number().optional(),
    energyKilojoules: z.number().optional(),
  }),
  plannedTss: z.number(),
  plannedTotals: PlannedTotalsSchema.optional(),
});

export const PlanMyPeakWeeklySummaryResponseSchema = z.object({
  weeks: z.array(WeeklySummaryWeekSchema),
});

export type PlanMyPeakWeeklySummaryResponse = z.infer<
  typeof PlanMyPeakWeeklySummaryResponseSchema
>;

/** The athlete's own record: only the name and time zone are read. */
export const PlanMyPeakAthleteDetailResponseSchema = z.object({
  athlete: z.object({
    firstName: z.string(),
    lastName: z.string().nullish(),
    timeZone: z.string().nullish(),
  }),
});

export type PlanMyPeakAthleteDetailResponse = z.infer<
  typeof PlanMyPeakAthleteDetailResponseSchema
>;

const WellnessDaySchema = z.object({
  date: CalendarDateSchema,
  restingHeartRateBpm: z.number().nullable(),
  sleepHours: z.number().nullable(),
});

/** Resting heart rate and sleep per athlete-local date; empty days are omitted. */
export const PlanMyPeakDailyWellnessResponseSchema = z.object({
  days: z.array(WellnessDaySchema),
});

export type PlanMyPeakDailyWellnessResponse = z.infer<
  typeof PlanMyPeakDailyWellnessResponseSchema
>;

const LoadProgressionSchema = z.discriminatedUnion('available', [
  z.object({
    available: z.literal(true),
    score: z.number(),
    evidence: z.array(z.string()).default([]),
  }),
  z.object({
    available: z.literal(false),
    suppressedReason: z.string(),
  }),
]);

/** A week's absorption check: only the load-progression component is read. */
export const PlanMyPeakWeeklyAbsorptionResponseSchema = z.object({
  components: z.object({ loadProgression: LoadProgressionSchema }),
});

export type PlanMyPeakWeeklyAbsorptionResponse = z.infer<
  typeof PlanMyPeakWeeklyAbsorptionResponseSchema
>;

/** What the panel is told about an athlete resolution. */
export type PlanMyPeakAthleteResolution =
  | {
      status: 'resolved';
      athleteId: string;
      displayName: string;
      /** `override` only in local-target builds; see athleteLookupOverride. */
      source: 'lookup' | 'override';
    }
  | { status: 'not_linked' }
  | { status: 'unsupported' };

/** One completed (never projected) day of the fitness series, at full precision. */
export interface PlanMyPeakAthleteLoadDay {
  date: string;
  ctl: number;
  atl: number;
  tsb: number;
  warmUp: boolean;
}

/**
 * The athlete's recent completed days, oldest first: enough for the current
 * values, the change over 7 days and a 28-day trend line.
 */
export type PlanMyPeakAthleteTrainingLoad =
  | { available: true; days: PlanMyPeakAthleteLoadDay[] }
  | { available: false };

/** One week as PlanMyPeak buckets it. Null means the server sent no value. */
export interface PlanMyPeakAthleteWeek {
  isoWeek: string;
  completedTss: number;
  plannedTss: number;
  durationSeconds: number;
  plannedDurationSeconds: number | null;
  activityCount: number;
  plannedActivityCount: number | null;
  distanceMeters: number | null;
  energyKilojoules: number | null;
}

/** The current week (last) preceded by up to four completed weeks, oldest first. */
export interface PlanMyPeakAthleteWeeks {
  weeks: PlanMyPeakAthleteWeek[];
}

/** The athlete's name and time zone, from their PlanMyPeak record. */
export interface PlanMyPeakAthleteProfile {
  displayName: string;
  timeZone: string | null;
}

/** One day of the athlete's wellness, at full precision. */
export interface PlanMyPeakAthleteWellnessDay {
  date: string;
  restingHeartRateBpm: number | null;
  sleepHours: number | null;
}

export interface PlanMyPeakAthleteWellness {
  days: PlanMyPeakAthleteWellnessDay[];
}

/** Why next week's load has no score, in the terms the panel explains. */
export type PlanMyPeakLoadCheckSuppressedReason =
  | 'insufficient_history'
  | 'no_planned_next_week'
  | 'other';

/**
 * Next week's planned load against recent training: a score out of 100 with
 * PlanMyPeak's own one-line explanation, or the reason there is none.
 */
export type PlanMyPeakAthleteLoadCheck =
  | { available: true; score: number; headline: string | null }
  | { available: false; reason: PlanMyPeakLoadCheckSuppressedReason };
