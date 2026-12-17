/**
 * Background handlers for the athlete side panel's three reads.
 *
 * Rules — do not weaken these:
 *
 * - **Extension pages only.** A sender with a `tab` is refused before
 *   anything else, so no content script (on TrainingPeaks, on an allowlisted
 *   PlanMyPeak page, anywhere) can resolve an athlete or read athlete data.
 *   None of these messages is a site-control request type.
 * - **Fail closed on resolution.** Only a successful lookup (or, in a
 *   local-target build, the fixed dev mock) resolves an athlete. A failure
 *   is returned as a failure; nothing is inferred from one.
 * - **Passive credential.** No auth run is passed, so a missing or rejected
 *   session never opens a sign-in tab from the panel.
 * - **Nothing is stored.** Results go back to the panel and are kept nowhere.
 * - **Health events carry no athlete information.** Only which read failed,
 *   an allowlisted failure code and the HTTP status. A lookup 404 and a
 *   missing session are normal answers and are not reported.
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
  lookupPlanMyPeakAthlete,
} from '@/background/api/planMyPeak';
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
} from '@/schemas/planMyPeakAthlete.schema';
import {
  isDateKey,
  isPlanMyPeakAthleteId,
} from '@/schemas/planMyPeakAthlete.schema';
import { mockAthleteLookup } from '@/services/athleteLookupMock';
import { getPlanMyPeakEnvironment } from '@/services/planMyPeakConfigService';
import { captureTelemetry } from '@/services/telemetryService';
import type { ApiResponse } from '@/types/api.types';
import type { AthletePanelReadOperation } from '@/types/telemetry.types';
import {
  ATHLETE_LOOKUP_OVERRIDE_AVAILABLE,
  isTrainingPeaksEnvironment,
} from '@/utils/constants';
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

  // Dev only: off in every distribution build, on production PlanMyPeak and
  // in a build that was given no pair. While it is on it answers for every
  // athlete, so the one mocked athlete resolves and all others are not found.
  if (ATHLETE_LOOKUP_OVERRIDE_AVAILABLE) {
    const mocked = await mockAthleteLookup({ tpAthleteId, tpEnvironment });
    if (mocked.status === 'resolved') {
      return {
        success: true,
        data: {
          status: 'resolved',
          athleteId: mocked.athleteId,
          displayName: `Athlete ${tpAthleteId} (lookup mock)`,
          source: 'override',
        },
      };
    }
    if (mocked.status === 'not_found') {
      return { success: true, data: { status: 'not_linked' } };
    }
  }

  const result = await lookupPlanMyPeakAthlete(tpAthleteId);
  reportReadFailure('lookup', result);
  return result;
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

  const result = await fetchPlanMyPeakAthleteTrainingLoad(message.athleteId);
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

  const result = await fetchPlanMyPeakAthleteWeek(message.athleteId);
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

  const result = await fetchPlanMyPeakAthleteWellness(message.athleteId);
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

  const result = await fetchPlanMyPeakAthleteLoadCheck(
    message.athleteId,
    message.isoWeek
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

  const result = await fetchPlanMyPeakAthletePeakPower(
    message.athleteId,
    range,
    message.today
  );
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

  const result = await fetchPlanMyPeakAthletePowerModel(
    message.athleteId,
    range
  );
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

  const result = await fetchPlanMyPeakAthleteFatigueResistance(
    message.athleteId,
    range
  );
  reportReadFailure('fatigue_resistance', result);
  return result;
}
