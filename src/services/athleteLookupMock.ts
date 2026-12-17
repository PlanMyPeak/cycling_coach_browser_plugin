/**
 * Dev-only stand-in for the PlanMyPeak athlete lookup.
 *
 * The lookup endpoint is built after the extension side. Until it exists, a
 * local-target build can be given one fixed pair: a TrainingPeaks athlete id
 * and the PlanMyPeak athlete id it stands for. That athlete resolves; every
 * other athlete is "not found", exactly as the real lookup would answer for
 * an athlete it does not know.
 *
 * Rules:
 *
 * - **The pair is not in this repository.** It names a real athlete, so it
 *   lives in an ignored file on the developer's machine and the build injects
 *   it (see `vite.config.ts`). Tests use invented ids.
 * - **Local-target builds only**, and only while the selected PlanMyPeak
 *   environment is staging or local. A distribution build is given `null`
 *   and carries none of this code.
 * - **One pair, one athlete.** The TrainingPeaks environment is part of the
 *   match, so a sandbox athlete with the same number does not resolve.
 * - **One activity, optionally.** The same file may name one PlanMyPeak
 *   activity of that athlete, for the activity view, because PlanMyPeak has
 *   no lookup from a TrainingPeaks workout yet. With a TrainingPeaks workout
 *   id beside it only that workout resolves; without one, any workout the
 *   coach opens for the mocked athlete stands for that activity. The panel
 *   still shows the activity only when PlanMyPeak says it belongs to the
 *   athlete.
 * - **Nothing is stored and nothing is typed.** There is no field, no storage
 *   key, no runtime message and no site-control request for it.
 */

import { isPlanMyPeakActivityId } from '@/schemas/planMyPeakActivity.schema';
import { isPlanMyPeakAthleteId } from '@/schemas/planMyPeakAthlete.schema';
import { getPlanMyPeakEnvironment } from '@/services/planMyPeakConfigService';
import {
  ATHLETE_LOOKUP_OVERRIDE_AVAILABLE,
  isTrainingPeaksEnvironment,
  type PlanMyPeakEnvironment,
  type TrainingPeaksEnvironment,
} from '@/utils/constants';

/** Injected by the build: the pair from the developer's ignored file, or null. */
declare const __ATHLETE_LOOKUP_MOCK__: unknown;

export interface AthleteLookupMockPair {
  tpAthleteId: string;
  tpEnvironment: TrainingPeaksEnvironment;
  mockedPlanMyPeakAthleteId: string;
  /** The one activity the activity view may show; null when none is given. */
  mockedPlanMyPeakActivityId: string | null;
  /** The only workout that stands for it; null for any of the athlete's. */
  mockedTpWorkoutId: string | null;
}

export interface ActivityLookupMockTarget extends AthleteLookupMockTarget {
  tpWorkoutId: string;
}

export type ActivityLookupMockAnswer =
  | { status: 'off' }
  | { status: 'resolved'; activityId: string };

export interface AthleteLookupMockTarget {
  tpAthleteId: string;
  tpEnvironment: TrainingPeaksEnvironment;
}

export type AthleteLookupMockAnswer =
  /** No mock here: ask the real lookup. */
  | { status: 'off' }
  | { status: 'not_found' }
  | { status: 'resolved'; athleteId: string };

// Declared here, not in constants: a shared chunk would keep it in every
// build, and a distribution bundle must not carry the mock at all.

/**
 * PlanMyPeak environments the mock may answer for. Never production: that is
 * where a wrong pair would put a real athlete's data under another athlete's
 * name.
 */
export const ATHLETE_LOOKUP_MOCK_ENVIRONMENTS: readonly PlanMyPeakEnvironment[] =
  ['staging', 'local'];

/** The pair in `value`, or null when it is absent or not well formed. */
export function parseAthleteLookupMock(
  value: unknown
): AthleteLookupMockPair | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const {
    tpAthleteId,
    tpEnvironment,
    planMyPeakAthleteId,
    planMyPeakActivityId,
    tpWorkoutId,
  } = value as Record<string, unknown>;
  const environment = tpEnvironment ?? 'production';
  if (
    typeof tpAthleteId !== 'string' ||
    !/^\d+$/.test(tpAthleteId) ||
    typeof environment !== 'string' ||
    !isTrainingPeaksEnvironment(environment) ||
    !isPlanMyPeakAthleteId(planMyPeakAthleteId)
  ) {
    return null;
  }
  return {
    tpAthleteId,
    tpEnvironment: environment,
    mockedPlanMyPeakAthleteId: planMyPeakAthleteId,
    mockedPlanMyPeakActivityId: isPlanMyPeakActivityId(planMyPeakActivityId)
      ? planMyPeakActivityId
      : null,
    mockedTpWorkoutId:
      typeof tpWorkoutId === 'string' && /^\d+$/.test(tpWorkoutId)
        ? tpWorkoutId
        : null,
  };
}

/** The pair this build was given, when the mock may answer right now. */
async function activePair(): Promise<AthleteLookupMockPair | null> {
  const pair = parseAthleteLookupMock(
    typeof __ATHLETE_LOOKUP_MOCK__ === 'undefined'
      ? null
      : __ATHLETE_LOOKUP_MOCK__
  );
  if (pair === null) {
    return null;
  }
  return ATHLETE_LOOKUP_MOCK_ENVIRONMENTS.includes(
    await getPlanMyPeakEnvironment()
  )
    ? pair
    : null;
}

/** What the mock answers for this athlete on the current environment. */
export async function mockAthleteLookup(
  target: AthleteLookupMockTarget
): Promise<AthleteLookupMockAnswer> {
  if (!ATHLETE_LOOKUP_OVERRIDE_AVAILABLE) {
    return { status: 'off' };
  }
  const pair = await activePair();
  if (pair === null) {
    return { status: 'off' };
  }

  return target.tpAthleteId === pair.tpAthleteId &&
    target.tpEnvironment === pair.tpEnvironment
    ? { status: 'resolved', athleteId: pair.mockedPlanMyPeakAthleteId }
    : { status: 'not_found' };
}

/**
 * Which PlanMyPeak activity the mock gives for a workout the coach opened.
 * `off` for everything but the mocked athlete's mocked activity.
 */
export async function mockActivityLookup(
  target: ActivityLookupMockTarget
): Promise<ActivityLookupMockAnswer> {
  if (!ATHLETE_LOOKUP_OVERRIDE_AVAILABLE) {
    return { status: 'off' };
  }
  const pair = await activePair();
  if (
    pair === null ||
    pair.mockedPlanMyPeakActivityId === null ||
    target.tpAthleteId !== pair.tpAthleteId ||
    target.tpEnvironment !== pair.tpEnvironment ||
    (pair.mockedTpWorkoutId !== null &&
      pair.mockedTpWorkoutId !== target.tpWorkoutId)
  ) {
    return { status: 'off' };
  }
  return { status: 'resolved', activityId: pair.mockedPlanMyPeakActivityId };
}
