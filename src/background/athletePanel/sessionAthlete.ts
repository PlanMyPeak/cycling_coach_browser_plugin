/**
 * The PlanMyPeak session's own athlete, and whether a panel read is for it.
 *
 * Rules — do not weaken these:
 *
 * - **Own or coached is decided here, by equality.** A read is for the
 *   session's own data exactly when its athlete id equals `/me` `athlete.id`.
 *   The panel never names a scope: PlanMyPeak's athlete routes take no id and
 *   answer for the session's own athlete, so a scope chosen by the panel
 *   could draw one person's data under another person's name.
 * - **Fail closed.** When `/me` cannot be read the read fails. It never falls
 *   back to a coach route: for a coach who is also an athlete, the coach
 *   route of their own id carries coaching content they have not released.
 * - **Memory only.** The answer is kept in the service worker for at most
 *   `PANEL_STALE_MS`, keyed by the token's subject and the PlanMyPeak
 *   environment, and is never written to storage. A worker restart, another
 *   token or an environment switch drops it.
 */

import { fetchPlanMyPeakSessionAthlete } from '@/background/api/planMyPeak';
import type { AthleteReadScope } from '@/background/api/planMyPeak';
import { PANEL_STALE_MS } from '@/hooks/athletePanelQueryKeys';
import type { PlanMyPeakSessionAthlete } from '@/schemas/planMyPeakAthlete.schema';
import { getPlanMyPeakEnvironment } from '@/services/planMyPeakConfigService';
import type { ApiResponse } from '@/types/api.types';
import {
  ATHLETE_PANEL_NOT_SERVED_CODE,
  PLANMYPEAK_NOT_FOUND_CODE,
  PLANMYPEAK_UPSTREAM_ERROR_CODE,
  STORAGE_KEYS,
} from '@/utils/constants';
import { readJwtSubject } from '@/utils/jwt';

/** Error code of an own read PlanMyPeak does not serve yet. */
export const NOT_SERVED_CODE = ATHLETE_PANEL_NOT_SERVED_CODE;

interface CachedSessionAthlete {
  key: string;
  readAt: number;
  athlete: PlanMyPeakSessionAthlete | null;
}

let cached: CachedSessionAthlete | null = null;
let inFlight: {
  key: string | null;
  promise: Promise<ApiResponse<PlanMyPeakSessionAthlete | null>>;
} | null = null;

/** Drop the remembered answer. For tests and sign-out paths. */
export function clearSessionAthleteCache(): void {
  cached = null;
  inFlight = null;
}

/** Subject and environment of the stored session, or null when unknown. */
async function sessionKey(): Promise<string | null> {
  const stored = await chrome.storage.local.get(STORAGE_KEYS.MYPEAK_AUTH_TOKEN);
  const token = stored[STORAGE_KEYS.MYPEAK_AUTH_TOKEN];
  const subject = readJwtSubject(typeof token === 'string' ? token : null);
  if (!subject) {
    return null;
  }
  return `${await getPlanMyPeakEnvironment()}:${subject}`;
}

/**
 * The session's own athlete profile, or null when the session has none.
 *
 * `fresh` skips the remembered answer (and replaces it); a session without a
 * readable subject is never remembered.
 */
export async function getSessionAthlete(
  options: { fresh?: boolean } = {}
): Promise<ApiResponse<PlanMyPeakSessionAthlete | null>> {
  const key = await sessionKey();
  const now = Date.now();

  if (
    !options.fresh &&
    key !== null &&
    cached?.key === key &&
    now - cached.readAt < PANEL_STALE_MS
  ) {
    return { success: true, data: cached.athlete };
  }
  if (!options.fresh && key !== null && inFlight?.key === key) {
    return inFlight.promise;
  }

  const promise = fetchPlanMyPeakSessionAthlete();
  const request = { key, promise };
  inFlight = request;
  try {
    const result = await promise;
    if (result.success && key !== null) {
      cached = { key, readAt: Date.now(), athlete: result.data };
    } else if (cached?.key === key) {
      cached = null;
    }
    return result;
  } finally {
    if (inFlight === request) {
      inFlight = null;
    }
  }
}

/**
 * Which routes serve reads for this athlete: `own` when it is the session's
 * own athlete, else `coach`. A failure to read `/me` is returned as is.
 */
export async function athleteReadScope(
  athleteId: string
): Promise<ApiResponse<AthleteReadScope>> {
  const session = await getSessionAthlete();
  if (!session.success) {
    return session;
  }
  return {
    success: true,
    data: session.data?.athleteId === athleteId ? 'own' : 'coach',
  };
}

/** The answer for an own read PlanMyPeak does not serve yet. */
export function notServed<T>(): ApiResponse<T> {
  return {
    success: false,
    error: {
      message: 'PlanMyPeak does not serve this for your own data yet',
      code: NOT_SERVED_CODE,
    },
  };
}

/**
 * An own read's framework `404` means the route is not served. PlanMyPeak's
 * own `not_found` answer keeps its meaning.
 */
export function ownNotFoundAsNotServed<T>(
  scope: AthleteReadScope,
  result: ApiResponse<T>
): ApiResponse<T> {
  if (
    scope === 'own' &&
    !result.success &&
    result.error.status === 404 &&
    result.error.code !== PLANMYPEAK_NOT_FOUND_CODE
  ) {
    return notServed();
  }
  return result;
}

/**
 * An own power read refused by the performance app. It answers a person's
 * own id only once it serves athletes; until then it refuses the session
 * (401 or 403), does not know the id (404), or cannot get the view from the
 * main API (502 `upstream_error`, when it is deployed before the API). That
 * is "not served yet", not a failure, and never a reason to sign anyone out.
 */
export function ownPowerRefusalAsNotServed<T>(
  result: ApiResponse<T>
): ApiResponse<T> {
  if (
    !result.success &&
    (result.error.status === 401 ||
      result.error.status === 403 ||
      result.error.status === 404 ||
      (result.error.status === 502 &&
        result.error.code === PLANMYPEAK_UPSTREAM_ERROR_CODE))
  ) {
    return notServed();
  }
  return result;
}
