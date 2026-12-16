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

const WeeklySummaryWeekSchema = z.object({
  isoWeek: z.string(),
  totals: z.object({
    activityCount: z.number(),
    durationSeconds: z.number(),
    tss: z.number(),
  }),
  plannedTss: z.number(),
  plannedTotals: z.object({ durationSeconds: z.number() }).optional(),
});

export const PlanMyPeakWeeklySummaryResponseSchema = z.object({
  weeks: z.array(WeeklySummaryWeekSchema),
});

export type PlanMyPeakWeeklySummaryResponse = z.infer<
  typeof PlanMyPeakWeeklySummaryResponseSchema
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

/** The athlete's most recent completed day, at full precision. */
export type PlanMyPeakAthleteTrainingLoad =
  | {
      available: true;
      date: string;
      ctl: number;
      atl: number;
      tsb: number;
      warmUp: boolean;
    }
  | { available: false };

/** The athlete's current week as PlanMyPeak defines it. */
export interface PlanMyPeakAthleteWeek {
  isoWeek: string;
  completedTss: number;
  plannedTss: number;
  durationSeconds: number;
  activityCount: number;
}
