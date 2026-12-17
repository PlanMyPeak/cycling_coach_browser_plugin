/**
 * Which TrainingPeaks athlete a tab is showing, read from its URL.
 *
 * TrainingPeaks routes are fragment based. A tab shows an athlete only when
 * its origin is a TrainingPeaks app origin and the fragment is exactly
 * `{view}/athletes/{digits}` with optional further segments. Anything else,
 * including `#calendar/blank` and the transient `#calendar/athletes/undefined`
 * the app passes through while starting, yields no athlete: an unrecognised
 * route costs a missing panel, never the wrong athlete.
 *
 * The side panel, the popup entry and the chip's inlined copy all follow this
 * one rule; new route shapes are added here.
 */

import {
  trainingPeaksEnvironmentForAppOrigin,
  type TrainingPeaksEnvironment,
} from '@/utils/constants';

export interface TrainingPeaksAthleteRoute {
  /** Digits only. Kept as a string: it is an identifier, not a quantity. */
  tpAthleteId: string;
  tpEnvironment: TrainingPeaksEnvironment;
}

/** The fragment without its leading `#`. */
export const TRAININGPEAKS_ATHLETE_FRAGMENT =
  /^[^/]+\/athletes\/(\d+)(?:\/.*)?$/;

export function parseTrainingPeaksAthleteRoute(
  url: string | null | undefined
): TrainingPeaksAthleteRoute | null {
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
  if (!tpEnvironment) {
    return null;
  }

  const match = TRAININGPEAKS_ATHLETE_FRAGMENT.exec(parsed.hash.slice(1));
  if (!match) {
    return null;
  }

  return { tpAthleteId: match[1], tpEnvironment };
}
