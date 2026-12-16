/**
 * Dev-only stand-in for the PlanMyPeak athlete lookup.
 *
 * The lookup endpoint is built after the extension side. Until it exists, a
 * developer types the PlanMyPeak athlete id for the TrainingPeaks athlete on
 * screen into the side panel, and that id is used in place of the lookup
 * call.
 *
 * Rules:
 *
 * - **Local-target builds only**, and only while the selected PlanMyPeak
 *   environment is staging or local. A distribution build returns nothing
 *   whatever storage holds and refuses to save.
 * - **Session storage only.** The typed id is the single thing stored: no
 *   name, no athlete data. It is gone when the browser restarts.
 * - **One id, one athlete.** The key carries the PlanMyPeak environment, the
 *   TrainingPeaks environment and the TrainingPeaks athlete id. There is no
 *   default entry and no fallback to another athlete.
 * - **Not reachable from a web page.** The side panel calls this module
 *   directly; there is no runtime message or site-control request for it, and
 *   content scripts cannot read session storage.
 */

import { isPlanMyPeakAthleteId } from '@/schemas/planMyPeakAthlete.schema';
import { getPlanMyPeakEnvironment } from '@/services/planMyPeakConfigService';
import {
  ATHLETE_LOOKUP_OVERRIDE_AVAILABLE,
  ATHLETE_LOOKUP_OVERRIDE_ENVIRONMENTS,
  SESSION_STORAGE_KEYS,
  type PlanMyPeakEnvironment,
  type TrainingPeaksEnvironment,
} from '@/utils/constants';

export interface AthleteLookupOverrideTarget {
  tpAthleteId: string;
  tpEnvironment: TrainingPeaksEnvironment;
}

const KEY = SESSION_STORAGE_KEYS.ATHLETE_LOOKUP_OVERRIDE;

/** The environment the override applies to right now, or null when it is off. */
async function activeEnvironment(): Promise<PlanMyPeakEnvironment | null> {
  if (!ATHLETE_LOOKUP_OVERRIDE_AVAILABLE) {
    return null;
  }
  const environment = await getPlanMyPeakEnvironment();
  return ATHLETE_LOOKUP_OVERRIDE_ENVIRONMENTS.includes(environment)
    ? environment
    : null;
}

function entryKey(
  environment: PlanMyPeakEnvironment,
  target: AthleteLookupOverrideTarget
): string {
  return `${environment}:${target.tpEnvironment}:${target.tpAthleteId}`;
}

async function readMap(): Promise<Record<string, unknown>> {
  const stored = await chrome.storage.session.get([KEY]);
  const value: unknown = stored[KEY];
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function isAthleteLookupOverrideOffered(): Promise<boolean> {
  return (await activeEnvironment()) !== null;
}

/** The id typed for this athlete on the current environments, or null. */
export async function getAthleteLookupOverride(
  target: AthleteLookupOverrideTarget
): Promise<string | null> {
  const environment = await activeEnvironment();
  if (!environment) {
    return null;
  }

  const value = (await readMap())[entryKey(environment, target)];
  return isPlanMyPeakAthleteId(value) ? value : null;
}

/**
 * Save the id typed for this athlete; an empty value removes it.
 *
 * @throws when the override is not available here, or the id is not 1 to 64
 * letters, digits and hyphens (it becomes a URL path segment).
 */
export async function setAthleteLookupOverride(
  target: AthleteLookupOverrideTarget,
  athleteId: string
): Promise<void> {
  const environment = await activeEnvironment();
  if (!environment) {
    throw new Error('The athlete lookup override is not available here');
  }
  if (!/^\d+$/.test(target.tpAthleteId)) {
    throw new Error('Invalid TrainingPeaks athlete id');
  }

  const trimmed = athleteId.trim();
  if (trimmed !== '' && !isPlanMyPeakAthleteId(trimmed)) {
    throw new Error(
      'A PlanMyPeak athlete id is 1 to 64 letters, digits and hyphens'
    );
  }

  const map = { ...(await readMap()) };
  if (trimmed === '') {
    delete map[entryKey(environment, target)];
  } else {
    map[entryKey(environment, target)] = trimmed;
  }
  await chrome.storage.session.set({ [KEY]: map });
}
