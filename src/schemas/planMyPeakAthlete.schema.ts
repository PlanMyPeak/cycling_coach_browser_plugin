/**
 * PlanMyPeak responses read by the athlete side panel.
 *
 * Each schema keeps only the fields the panel uses and is strict about those:
 * the training-load and weekly-summary responses are large, additive shapes,
 * so unknown fields are dropped rather than rejected, while a missing or
 * mistyped field the panel shows is a validation failure, never a guess.
 */

import { z } from 'zod';

import type { TrainingPeaksEnvironment } from '@/utils/constants';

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
 * Lookup of a PlanMyPeak athlete by TrainingPeaks athlete id. A 404 means the
 * athlete is not linked, not visible to the coach, or ambiguous.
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

/**
 * A person's own daily fitness, which PlanMyPeak's athlete routes serve
 * inside the weekly summary (`dailyFitness=true`) rather than as a training
 * load route. Same day fields as the coach route; `available` is per week.
 * Only `dailyFitness` is parsed; a week without it counts as unavailable.
 */
export const PlanMyPeakOwnDailyFitnessResponseSchema = z.object({
  weeks: z.array(
    z.object({
      dailyFitness: z
        .discriminatedUnion('available', [
          z.object({
            available: z.literal(true),
            days: z.array(
              TrainingLoadDaySchema.extend({
                warmUp: z.boolean().optional().default(false),
                projected: z.boolean().optional().default(false),
              })
            ),
          }),
          z.object({ available: z.literal(false) }),
        ])
        .optional(),
    })
  ),
});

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

/** The athlete's own record: only the time zone is read. */
export const PlanMyPeakAthleteDetailResponseSchema = z.object({
  athlete: z.object({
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
    }
  | { status: 'not_linked' }
  | { status: 'unsupported' };

/**
 * The PlanMyPeak athlete id of the session's own athlete profile, read from
 * `/me`, or null when the session has none.
 *
 * An athlete session, and a coach who is also an athlete, answer with an
 * `athlete` profile; whether `coach` is also set does not matter here. Having
 * an athlete profile is not what makes a calendar the user's own: that needs
 * the lookup to name this same athlete (`confirmAthleteAccount`). Only the id
 * is read: the profile's name, email and the athlete's own coach are never
 * kept. A missing or malformed id is "no athlete profile", never a guess.
 */
export function readPlanMyPeakSessionAthleteId(body: unknown): string | null {
  return readPlanMyPeakSessionAthlete(body)?.athleteId ?? null;
}

/** The session's own athlete profile: its id and time zone, nothing else. */
export interface PlanMyPeakSessionAthlete {
  athleteId: string;
  /** Null when PlanMyPeak has none or it is blank. */
  timeZone: string | null;
}

/**
 * The session's own athlete profile from `/me`, or null when it has none.
 * `/me` is also the only athlete read of the profile: PlanMyPeak serves no
 * athlete version of the coach's athlete record, so the panel's time zone
 * for a person's own data comes from here.
 */
export function readPlanMyPeakSessionAthlete(
  body: unknown
): PlanMyPeakSessionAthlete | null {
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const session = body as { athlete?: unknown };
  const athlete = session.athlete as
    | { id?: unknown; timeZone?: unknown }
    | null
    | undefined;
  if (
    typeof athlete !== 'object' ||
    athlete === null ||
    !isPlanMyPeakAthleteId(athlete.id)
  ) {
    return null;
  }
  return {
    athleteId: athlete.id,
    timeZone:
      typeof athlete.timeZone === 'string' && athlete.timeZone.trim()
        ? athlete.timeZone.trim()
        : null,
  };
}

export const PlanMyPeakSessionAthleteSchema = z
  .unknown()
  .transform(readPlanMyPeakSessionAthlete);

/**
 * Who the signed-in accounts are, for the athlete's own calendar.
 *
 * - `athlete`: PlanMyPeak's athlete session and the signed-in TrainingPeaks
 *   user are the same person, confirmed by PlanMyPeak's self-lookup.
 *   `tpAthleteId` is that TrainingPeaks user.
 * - `not_athlete`: the PlanMyPeak session has no athlete profile.
 * - `unconfirmed`: an athlete session whose TrainingPeaks user PlanMyPeak does
 *   not name as that athlete, or that cannot be checked here.
 */
export type PlanMyPeakSelfAccount =
  | {
      kind: 'athlete';
      tpAthleteId: string;
      tpEnvironment: TrainingPeaksEnvironment;
      athleteId: string;
      displayName: string;
    }
  | { kind: 'not_athlete' }
  | { kind: 'unconfirmed' };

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

/** The athlete's time zone, from their PlanMyPeak record. */
export interface PlanMyPeakAthleteProfile {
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

/**
 * Power analysis reads. PlanMyPeak's power analysis is served beside the main
 * API on the same origin; only the fields the panel draws are read.
 */

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a value is a calendar day spelled `YYYY-MM-DD`. */
export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY_PATTERN.test(value);
}

const DateKeySchema = z.string().regex(DATE_KEY_PATTERN);
const DateRangeSchema = z.object({ start: DateKeySchema, end: DateKeySchema });
const RideCountSchema = z.number().int().nonnegative();
const PeakSchema = z.object({
  durationSeconds: z.number().positive(),
  watts: z.number().nullable(),
});

/** An inclusive range of calendar days. */
export interface PlanMyPeakDateRange {
  start: string;
  end: string;
}

/** Peak power over a range: per-day bests and the best ever. */
export const PlanMyPeakPeakPowerResponseSchema = z.object({
  range: DateRangeSchema,
  workoutsWithPower: RideCountSchema,
  recentBests: z.object({
    allTime: z.object({ peaks: z.array(PeakSchema) }),
  }),
  days: z.array(
    z.object({
      date: DateKeySchema,
      values: z.record(z.string(), z.number().nullable()),
    })
  ),
});

export interface PlanMyPeakAthletePeakPower {
  range: PlanMyPeakDateRange;
  /** Completed cycling rides with power in the range. */
  workoutsWithPower: number;
  /** Best power ever per duration. */
  allTime: { durationSeconds: number; watts: number | null }[];
  /**
   * One entry per day with a ride: best power per duration under
   * `power<seconds>` and best normalized power under `normalized<seconds>`.
   */
  days: { date: string; values: Record<string, number | null> }[];
}

export const PLANMYPEAK_POWER_LEVEL_KEYS = [
  'neuromuscular',
  'anaerobicPower',
  'anaerobicCapacity',
  'aboveThreshold',
  'threshold',
  'subThreshold',
  'tempo',
  'endurance',
  'recovery',
] as const;

export type PlanMyPeakPowerLevelKey =
  (typeof PLANMYPEAK_POWER_LEVEL_KEYS)[number];

const PowerLevelSchema = z.object({
  key: z.enum(PLANMYPEAK_POWER_LEVEL_KEYS),
  minPower: z.number().nullable(),
  maxPower: z.number().nullable(),
  minDurationSeconds: z.number().nullable(),
  maxDurationSeconds: z.number().nullable(),
});

export type PlanMyPeakPowerLevel = z.infer<typeof PowerLevelSchema>;

/** The power-duration model of a range and the curve it was fitted to. */
export const PlanMyPeakPowerModelResponseSchema = z.object({
  range: DateRangeSchema,
  workoutsWithPower: RideCountSchema,
  points: z.array(z.object({ durationSeconds: z.number(), watts: z.number() })),
  model: z
    .object({
      parameters: z.object({ ftp: z.number() }),
      maxPower: z.number(),
      levels: z.array(PowerLevelSchema),
      curve: z.array(
        z.object({ durationSeconds: z.number(), power: z.number() })
      ),
    })
    .nullable(),
});

export interface PlanMyPeakAthletePowerModel {
  range: PlanMyPeakDateRange;
  workoutsWithPower: number;
  /** Best power per duration (mean-maximal power). */
  points: { durationSeconds: number; watts: number }[];
  /** Null when the range's riding cannot support a model. */
  model: {
    ftp: number;
    maxPower: number;
    /** Highest level first, as PlanMyPeak sends them. */
    levels: PlanMyPeakPowerLevel[];
    curve: { durationSeconds: number; watts: number }[];
  } | null;
}

export const PLANMYPEAK_FATIGUE_RATINGS = [
  'good',
  'average',
  'poor',
  'bad',
] as const;

export type PlanMyPeakFatigueRating =
  (typeof PLANMYPEAK_FATIGUE_RATINGS)[number];

/** Power after work done within a ride, against fresh power. */
export const PlanMyPeakFatigueResistanceResponseSchema = z.object({
  range: DateRangeSchema,
  workoutsWithPower: RideCountSchema,
  fresh: z.object({ peaks: z.array(PeakSchema) }),
  afterWork: z.array(
    z.object({
      thresholdKj: z.number().positive(),
      workoutsPastThreshold: RideCountSchema,
      peaks: z.array(
        PeakSchema.extend({
          decline: z.number().nullable(),
          rating: z.enum(PLANMYPEAK_FATIGUE_RATINGS).nullable(),
        })
      ),
    })
  ),
});

export interface PlanMyPeakFatigueAfterWork {
  /** Work done in a ride before the efforts counted, kJ. */
  thresholdKj: number;
  workoutsPastThreshold: number;
  peaks: {
    durationSeconds: number;
    watts: number | null;
    /** Post-work peak / fresh peak - 1 (-0.1 is a 10% loss). */
    decline: number | null;
    /** PlanMyPeak's own rating; never worked out in the extension. */
    rating: PlanMyPeakFatigueRating | null;
  }[];
}

export interface PlanMyPeakAthleteFatigueResistance {
  range: PlanMyPeakDateRange;
  workoutsWithPower: number;
  freshPeaks: { durationSeconds: number; watts: number | null }[];
  afterWork: PlanMyPeakFatigueAfterWork[];
}
