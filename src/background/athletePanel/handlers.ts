/**
 * Background handlers for the athlete side panel's three reads.
 *
 * Rules — do not weaken these:
 *
 * - **Extension pages only.** A sender with a `tab` is refused before
 *   anything else, so no content script (on TrainingPeaks, on an allowlisted
 *   PlanMyPeak page, anywhere) can resolve an athlete or read athlete data.
 *   None of these messages is a site-control request type.
 * - **Fail closed on resolution.** Only a successful lookup resolves an
 *   athlete. A failure is returned as a failure; nothing is inferred from
 *   one.
 * - **Passive credential.** No auth run is passed, so a missing or rejected
 *   session never opens a sign-in tab from the panel.
 * - **Nothing is stored.** Results go back to the panel and are kept nowhere.
 * - **Health events carry no athlete information.** Only which read failed,
 *   an allowlisted failure code and the HTTP status. A lookup 404, a missing
 *   session and an own read PlanMyPeak does not serve yet are normal answers
 *   and are not reported.
 * - **Own data through the athlete routes.** Each read asks
 *   `athleteReadScope` whether its athlete is the session's own and sends it
 *   to the athlete route when it is (see `sessionAthlete.ts`). An own read
 *   with no athlete route answers `NOT_SERVED`.
 */

import {
  fetchPlanMyPeakAthleteFatigueResistance,
  fetchPlanMyPeakAthleteLoadCheck,
  fetchPlanMyPeakAthletePeakPower,
  fetchPlanMyPeakAthletePowerModel,
  fetchPlanMyPeakAthleteProfile,
  fetchPlanMyPeakAthleteTrainingLoad,
  fetchPlanMyPeakAthleteWeek,
  fetchPlanMyPeakAthleteWellness,
  fetchPlanMyPeakOwnTrainingLoad,
  lookupPlanMyPeakAthlete,
  lookupPlanMyPeakAthleteRoleNeutral,
  type AthleteReadScope,
} from '@/background/api/planMyPeak';
import { fetchUser } from '@/background/api/trainingPeaks';
import {
  athleteReadScope,
  getSessionAthlete,
  NOT_SERVED_CODE,
  ownNotFoundAsNotServed,
  ownPowerRefusalAsNotServed,
} from '@/background/athletePanel/sessionAthlete';
import type {
  PlanMyPeakAthleteResolution,
  PlanMyPeakAthleteFatigueResistance,
  PlanMyPeakAthleteLoadCheck,
  PlanMyPeakAthletePeakPower,
  PlanMyPeakAthletePowerModel,
  PlanMyPeakAthleteProfile,
  PlanMyPeakAthleteTrainingLoad,
  PlanMyPeakAthleteWeeks,
  PlanMyPeakAthleteWellness,
  PlanMyPeakSelfAccount,
} from '@/schemas/planMyPeakAthlete.schema';
import {
  isDateKey,
  isPlanMyPeakAthleteId,
} from '@/schemas/planMyPeakAthlete.schema';
import { getPlanMyPeakEnvironment } from '@/services/planMyPeakConfigService';
import { getTrainingPeaksEnvironment } from '@/services/trainingPeaksConfigService';
import { captureTelemetry } from '@/services/telemetryService';
import type { ApiResponse } from '@/types/api.types';
import type { AthletePanelReadOperation } from '@/types/telemetry.types';
import { confirmAthleteAccount } from '@/utils/accountMatch';
import { isTrainingPeaksEnvironment, STORAGE_KEYS } from '@/utils/constants';
import { classifyErrorMessage } from '@/utils/errorReport';
import { isPlanMyPeakAuthErrorCode } from '@/utils/planMyPeakAuthErrors';
import { logger } from '@/utils/logger';

export function refused<T>(message: string): ApiResponse<T> {
  return { success: false, error: { message } };
}

export function fromTab(
  sender: chrome.runtime.MessageSender,
  type: string
): boolean {
  if (sender.tab) {
    logger.warn(`Rejected ${type} from a tab`);
    return true;
  }
  return false;
}

/**
 * Report a failed read. Fire-and-forget; never awaited by a handler.
 *
 * A read that was not sent for lack of a usable session is not a broken
 * extension and is not reported.
 */
export function reportReadFailure<T>(
  operation: AthletePanelReadOperation,
  result: ApiResponse<T>
): void {
  if (result.success) {
    return;
  }
  const { code, status, message } = result.error;
  if (isPlanMyPeakAuthErrorCode(code) && status === undefined) {
    return;
  }
  if (code === NOT_SERVED_CODE) {
    return;
  }

  captureTelemetry({
    name: 'extension_athlete_panel_read_failed',
    operation,
    failureCode:
      code === 'VALIDATION_ERROR'
        ? 'validation_failed'
        : classifyErrorMessage(
            status === undefined ? message : `HTTP ${status}`
          ),
    ...(status === undefined ? {} : { httpStatus: status }),
  });
}

/**
 * Own or coach routes for a read, reporting a failure to read the session as
 * that read's failure: a `/me` outage blanks every section, and must show.
 */
export async function readScopeFor(
  athleteId: string,
  operation: AthletePanelReadOperation
): Promise<ApiResponse<AthleteReadScope>> {
  const scope = await athleteReadScope(athleteId);
  reportReadFailure(operation, scope);
  return scope;
}

export async function handleResolvePlanMyPeakAthlete(
  message: { tpAthleteId: unknown; tpEnvironment: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthleteResolution>> {
  if (fromTab(sender, 'RESOLVE_PLANMYPEAK_ATHLETE')) {
    return refused('Athletes can only be resolved from the extension');
  }

  const { tpAthleteId, tpEnvironment } = message;
  if (
    typeof tpAthleteId !== 'string' ||
    !/^\d+$/.test(tpAthleteId) ||
    typeof tpEnvironment !== 'string' ||
    !isTrainingPeaksEnvironment(tpEnvironment)
  ) {
    return refused('Invalid athlete');
  }

  // Athlete ids of the two TrainingPeaks deployments are unrelated: a sandbox
  // id must never be looked up against production PlanMyPeak.
  if (
    tpEnvironment === 'sandbox' &&
    (await getPlanMyPeakEnvironment()) === 'production'
  ) {
    return { success: true, data: { status: 'unsupported' } };
  }

  const result = await lookupPlanMyPeakAthlete(tpAthleteId);
  reportReadFailure('lookup', result);
  return result;
}

/**
 * Who the signed-in accounts are, for the athlete's own calendar
 * (`#calendar`, which carries no athlete id).
 *
 * Takes nothing from the message: both accounts are read from the stored
 * sessions. The answer is `athlete` only when PlanMyPeak's session has an
 * athlete profile (an athlete, or a coach who is also an athlete) **and**
 * PlanMyPeak's lookup of the signed-in TrainingPeaks user names that same
 * athlete, not one the user coaches; the two sign-ins are separate, and this is
 * the only thing that ties them together. A failure is returned as a failure
 * and means "unknown" to the panel. Not reported to telemetry: until
 * PlanMyPeak serves the role-neutral lookup, its refusal is the normal answer.
 */
export async function handleResolvePlanMyPeakSelfAccount(
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakSelfAccount>> {
  if (fromTab(sender, 'RESOLVE_PLANMYPEAK_SELF_ACCOUNT')) {
    return refused('Accounts can only be resolved from the extension');
  }

  // Without a TrainingPeaks sign-in there is nothing to confirm. Answered
  // here, so an open panel does not log a failed user read on every check.
  const stored = await chrome.storage.local.get(STORAGE_KEYS.AUTH_TOKEN);
  if (!stored[STORAGE_KEYS.AUTH_TOKEN]) {
    return refused('TrainingPeaks is not signed in');
  }

  // Read afresh: this is the check that ties the two sign-ins together.
  const session = await getSessionAthlete({ fresh: true });
  if (!session.success) {
    return session;
  }
  if (session.data === null) {
    return { success: true, data: { kind: 'not_athlete' } };
  }

  const [tpUser, tpEnvironment, planMyPeakEnvironment] = await Promise.all([
    fetchUser(),
    getTrainingPeaksEnvironment(),
    getPlanMyPeakEnvironment(),
  ]);
  if (!tpUser.success) {
    return tpUser;
  }
  // Sandbox TrainingPeaks ids are unrelated to production ones.
  if (tpEnvironment === 'sandbox' && planMyPeakEnvironment === 'production') {
    return { success: true, data: { kind: 'unconfirmed' } };
  }

  const tpAthleteId = String(tpUser.data.userId);
  const lookup = await lookupPlanMyPeakAthleteRoleNeutral(tpAthleteId);
  if (!lookup.success) {
    return lookup;
  }

  const athlete = confirmAthleteAccount({
    sessionAthleteId: session.data.athleteId,
    lookup: lookup.data,
  });
  return {
    success: true,
    data: athlete
      ? { kind: 'athlete', tpAthleteId, tpEnvironment, ...athlete }
      : { kind: 'unconfirmed' },
  };
}

export async function handleGetPlanMyPeakAthleteTrainingLoad(
  message: { athleteId: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthleteTrainingLoad>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD')) {
    return refused('Athlete data can only be read from the extension');
  }
  if (!isPlanMyPeakAthleteId(message.athleteId)) {
    return refused('Invalid athlete');
  }

  const scope = await readScopeFor(message.athleteId, 'training_load');
  if (!scope.success) {
    return scope;
  }
  const result =
    scope.data === 'own'
      ? ownNotFoundAsNotServed('own', await fetchPlanMyPeakOwnTrainingLoad())
      : await fetchPlanMyPeakAthleteTrainingLoad(message.athleteId);
  reportReadFailure('training_load', result);
  return result;
}

export async function handleGetPlanMyPeakAthleteWeek(
  message: { athleteId: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthleteWeeks>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ATHLETE_WEEK')) {
    return refused('Athlete data can only be read from the extension');
  }
  if (!isPlanMyPeakAthleteId(message.athleteId)) {
    return refused('Invalid athlete');
  }

  const scope = await readScopeFor(message.athleteId, 'week');
  if (!scope.success) {
    return scope;
  }

  const result = ownNotFoundAsNotServed(
    scope.data,
    await fetchPlanMyPeakAthleteWeek(message.athleteId, scope.data)
  );
  reportReadFailure('week', result);
  return result;
}

export async function handleGetPlanMyPeakAthleteProfile(
  message: { athleteId: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthleteProfile>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ATHLETE_PROFILE')) {
    return refused('Athlete data can only be read from the extension');
  }
  if (!isPlanMyPeakAthleteId(message.athleteId)) {
    return refused('Invalid athlete');
  }

  // The own profile is the `/me` athlete: no athlete route reads it.
  const session = await getSessionAthlete();
  if (!session.success) {
    reportReadFailure('profile', session);
    return session;
  }
  if (session.data?.athleteId === message.athleteId) {
    return { success: true, data: { timeZone: session.data.timeZone } };
  }

  const result = await fetchPlanMyPeakAthleteProfile(message.athleteId);
  reportReadFailure('profile', result);
  return result;
}

export async function handleGetPlanMyPeakAthleteWellness(
  message: { athleteId: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthleteWellness>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ATHLETE_WELLNESS')) {
    return refused('Athlete data can only be read from the extension');
  }
  if (!isPlanMyPeakAthleteId(message.athleteId)) {
    return refused('Invalid athlete');
  }

  const scope = await readScopeFor(message.athleteId, 'wellness');
  if (!scope.success) {
    return scope;
  }

  const result = ownNotFoundAsNotServed(
    scope.data,
    await fetchPlanMyPeakAthleteWellness(
      message.athleteId,
      new Date(),
      scope.data
    )
  );
  reportReadFailure('wellness', result);
  return result;
}

export async function handleGetPlanMyPeakAthleteLoadCheck(
  message: { athleteId: unknown; isoWeek: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthleteLoadCheck>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ATHLETE_LOAD_CHECK')) {
    return refused('Athlete data can only be read from the extension');
  }
  if (!isPlanMyPeakAthleteId(message.athleteId)) {
    return refused('Invalid athlete');
  }
  if (
    typeof message.isoWeek !== 'string' ||
    !/^\d{4}-W\d{2}$/.test(message.isoWeek)
  ) {
    return refused('Invalid week');
  }

  const scope = await readScopeFor(message.athleteId, 'load_check');
  if (!scope.success) {
    return scope;
  }

  const result = ownNotFoundAsNotServed(
    scope.data,
    await fetchPlanMyPeakAthleteLoadCheck(
      message.athleteId,
      message.isoWeek,
      scope.data
    )
  );
  reportReadFailure('load_check', result);
  return result;
}

/** The range of a power analysis read, or null when it is not one. */
function readRange(message: {
  start: unknown;
  end: unknown;
}): { start: string; end: string } | null {
  const { start, end } = message;
  return isDateKey(start) && isDateKey(end) && start <= end
    ? { start, end }
    : null;
}

export async function handleGetPlanMyPeakAthletePeakPower(
  message: { athleteId: unknown; start: unknown; end: unknown; today: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthletePeakPower>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ATHLETE_PEAK_POWER')) {
    return refused('Athlete data can only be read from the extension');
  }
  if (!isPlanMyPeakAthleteId(message.athleteId)) {
    return refused('Invalid athlete');
  }
  const range = readRange(message);
  if (!range || !isDateKey(message.today)) {
    return refused('Invalid dates');
  }

  const scope = await readScopeFor(message.athleteId, 'peak_power');
  if (!scope.success) {
    return scope;
  }
  // The performance app serves a person's own id by the same paths.
  const read = await fetchPlanMyPeakAthletePeakPower(
    message.athleteId,
    range,
    message.today
  );
  const result = scope.data === 'own' ? ownPowerRefusalAsNotServed(read) : read;
  reportReadFailure('peak_power', result);
  return result;
}

export async function handleGetPlanMyPeakAthletePowerModel(
  message: { athleteId: unknown; start: unknown; end: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthletePowerModel>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ATHLETE_POWER_MODEL')) {
    return refused('Athlete data can only be read from the extension');
  }
  if (!isPlanMyPeakAthleteId(message.athleteId)) {
    return refused('Invalid athlete');
  }
  const range = readRange(message);
  if (!range) {
    return refused('Invalid dates');
  }

  const scope = await readScopeFor(message.athleteId, 'power_model');
  if (!scope.success) {
    return scope;
  }
  // The performance app serves a person's own id by the same paths.
  const read = await fetchPlanMyPeakAthletePowerModel(message.athleteId, range);
  const result = scope.data === 'own' ? ownPowerRefusalAsNotServed(read) : read;
  reportReadFailure('power_model', result);
  return result;
}

export async function handleGetPlanMyPeakAthleteFatigueResistance(
  message: { athleteId: unknown; start: unknown; end: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakAthleteFatigueResistance>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE')) {
    return refused('Athlete data can only be read from the extension');
  }
  if (!isPlanMyPeakAthleteId(message.athleteId)) {
    return refused('Invalid athlete');
  }
  const range = readRange(message);
  if (!range) {
    return refused('Invalid dates');
  }

  const scope = await readScopeFor(message.athleteId, 'fatigue_resistance');
  if (!scope.success) {
    return scope;
  }
  // The performance app serves a person's own id by the same paths.
  const read = await fetchPlanMyPeakAthleteFatigueResistance(
    message.athleteId,
    range
  );
  const result = scope.data === 'own' ? ownPowerRefusalAsNotServed(read) : read;
  reportReadFailure('fatigue_resistance', result);
  return result;
}
