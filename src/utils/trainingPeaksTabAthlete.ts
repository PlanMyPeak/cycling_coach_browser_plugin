/**
 * Which TrainingPeaks athlete a tab is showing, from its URL and the
 * signed-in account. The one rule the side panel follows; the chip's inlined
 * copy is kept in step with it by a test.
 *
 * Two sources:
 *
 * - `route`: the coach view, `#{view}/athletes/{id}`. The id is in the URL.
 *   This needs no account and is never held back by one.
 * - `self`: an athlete's own calendar, bare `#calendar`. The URL carries no
 *   id, so the athlete is the signed-in account's own, and only once that
 *   account is confirmed to be an athlete (see `confirmAthleteAccount`).
 *
 * Fail closed: a coach or an unknown account on `#calendar`, an athlete on
 * another athlete's route, and a tab of another TrainingPeaks environment
 * than the account's all have no athlete. With `athleteSession` (PlanMyPeak
 * is signed in as an athlete, with no coach profile) a route also needs the
 * confirmed account: the PlanMyPeak session can only show its own data, so
 * it is shown only beside its own TrainingPeaks calendar, never beside
 * another TrainingPeaks user's tab. The wrong athlete is the failure to
 * avoid; a missing one costs a "no athlete" screen.
 */

import {
  parseTrainingPeaksAthleteRoute,
  type TrainingPeaksAthleteRoute,
} from '@/utils/trainingPeaksAthleteRoute';
import {
  trainingPeaksEnvironmentForAppOrigin,
  type TrainingPeaksEnvironment,
} from '@/utils/constants';

/** The fragment (without `#`) of an athlete's own calendar. */
export const TRAININGPEAKS_SELF_CALENDAR_FRAGMENT = /^calendar$/;

export type TabAthleteSource = 'route' | 'self';

/** The PlanMyPeak athlete a confirmed account was matched to. */
export interface ConfirmedPlanMyPeakAthlete {
  athleteId: string;
  displayName: string;
}

/**
 * A `route` athlete still has to be looked up in PlanMyPeak. A `self` athlete
 * carries the PlanMyPeak athlete its confirmation already named, so it is not
 * looked up again.
 */
export type TabAthlete =
  | (TrainingPeaksAthleteRoute & { source: 'route' })
  | (TrainingPeaksAthleteRoute & {
      source: 'self';
      planMyPeakAthlete: ConfirmedPlanMyPeakAthlete;
    });

/** A confirmed athlete account; anything else is passed as null. */
export interface ConfirmedAthleteAccount {
  ownAthleteId: string;
  tpEnvironment: TrainingPeaksEnvironment;
  planMyPeakAthlete: ConfirmedPlanMyPeakAthlete;
}

/**
 * The TrainingPeaks environment of a tab at an athlete's own calendar, or
 * null when the URL is not one.
 */
export function parseTrainingPeaksSelfCalendar(
  url: string | null | undefined
): TrainingPeaksEnvironment | null {
  if (!url) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const tpEnvironment = trainingPeaksEnvironmentForAppOrigin(parsed.origin);
  if (
    !tpEnvironment ||
    !TRAININGPEAKS_SELF_CALENDAR_FRAGMENT.test(parsed.hash.slice(1))
  ) {
    return null;
  }
  return tpEnvironment;
}

export function resolveTabAthlete(
  url: string | null | undefined,
  account: ConfirmedAthleteAccount | null,
  options: { athleteSession?: boolean } = {}
): TabAthlete | null {
  const route = parseTrainingPeaksAthleteRoute(url);
  if (route) {
    if (options.athleteSession && account === null) {
      return null;
    }
    // An athlete sees only their own calendar.
    if (
      account &&
      (route.tpAthleteId !== account.ownAthleteId ||
        route.tpEnvironment !== account.tpEnvironment)
    ) {
      return null;
    }
    return { ...route, source: 'route' };
  }

  const selfEnvironment = parseTrainingPeaksSelfCalendar(url);
  if (
    selfEnvironment === null ||
    account === null ||
    account.tpEnvironment !== selfEnvironment
  ) {
    return null;
  }
  return {
    tpAthleteId: account.ownAthleteId,
    tpEnvironment: selfEnvironment,
    source: 'self',
    planMyPeakAthlete: account.planMyPeakAthlete,
  };
}
