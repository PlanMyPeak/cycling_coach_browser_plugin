/**
 * Background handlers for the activity view of the athlete side panel.
 *
 * The rules of the athlete reads apply unchanged (see `handlers.ts`):
 * extension pages only, passive credential, nothing stored, health events
 * with no athlete or activity information. Two more belong to activities:
 *
 * - **An activity is resolved only by an answer that names it.** PlanMyPeak
 *   has no lookup from a TrainingPeaks workout yet, so outside the fixed
 *   development mock every workout is "not available". Nothing is matched by
 *   day, title or duration.
 * - **The activity must belong to the resolved athlete.** The review and the
 *   efforts are refused when PlanMyPeak says they are someone else's.
 */

import {
  fetchPlanMyPeakActivityComparison,
  fetchPlanMyPeakActivityEfforts,
  fetchPlanMyPeakActivityReview,
} from '@/background/api/planMyPeak';
import {
  fromTab,
  refused,
  reportReadFailure,
} from '@/background/athletePanel/handlers';
import {
  isPlanMyPeakActivityId,
  type PlanMyPeakActivityComparison,
  type PlanMyPeakActivityEfforts,
  type PlanMyPeakActivityResolution,
  type PlanMyPeakActivityReview,
} from '@/schemas/planMyPeakActivity.schema';
import { isPlanMyPeakAthleteId } from '@/schemas/planMyPeakAthlete.schema';
import { mockActivityLookup } from '@/services/athleteLookupMock';
import type { ApiResponse } from '@/types/api.types';
import {
  ATHLETE_LOOKUP_OVERRIDE_AVAILABLE,
  isTrainingPeaksEnvironment,
} from '@/utils/constants';

const EXTENSION_ONLY = 'Activity data can only be read from the extension';

function isDigits(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,20}$/.test(value);
}

export async function handleResolvePlanMyPeakActivity(
  message: {
    tpAthleteId: unknown;
    tpEnvironment: unknown;
    tpWorkoutId: unknown;
  },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakActivityResolution>> {
  if (fromTab(sender, 'RESOLVE_PLANMYPEAK_ACTIVITY')) {
    return refused(EXTENSION_ONLY);
  }

  const { tpAthleteId, tpEnvironment, tpWorkoutId } = message;
  if (
    !isDigits(tpAthleteId) ||
    !isDigits(tpWorkoutId) ||
    typeof tpEnvironment !== 'string' ||
    !isTrainingPeaksEnvironment(tpEnvironment)
  ) {
    return refused('Invalid workout');
  }

  // Dev only: folded away in every distribution build.
  if (ATHLETE_LOOKUP_OVERRIDE_AVAILABLE) {
    const mocked = await mockActivityLookup({
      tpAthleteId,
      tpEnvironment,
      tpWorkoutId,
    });
    if (mocked.status === 'resolved') {
      return {
        success: true,
        data: {
          status: 'resolved',
          activityId: mocked.activityId,
          source: 'override',
        },
      };
    }
  }

  return { success: true, data: { status: 'not_available' } };
}

export async function handleGetPlanMyPeakActivityReview(
  message: { activityId: unknown; athleteId: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakActivityReview>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ACTIVITY_REVIEW')) {
    return refused(EXTENSION_ONLY);
  }
  if (
    !isPlanMyPeakActivityId(message.activityId) ||
    !isPlanMyPeakAthleteId(message.athleteId)
  ) {
    return refused('Invalid activity');
  }
  const result = await fetchPlanMyPeakActivityReview(
    message.activityId,
    message.athleteId
  );
  reportReadFailure('activity_review', result);
  return result;
}

export async function handleGetPlanMyPeakActivityEfforts(
  message: { activityId: unknown; athleteId: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakActivityEfforts>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ACTIVITY_EFFORTS')) {
    return refused(EXTENSION_ONLY);
  }
  if (
    !isPlanMyPeakActivityId(message.activityId) ||
    !isPlanMyPeakAthleteId(message.athleteId)
  ) {
    return refused('Invalid activity');
  }
  const result = await fetchPlanMyPeakActivityEfforts(
    message.activityId,
    message.athleteId
  );
  reportReadFailure('activity_efforts', result);
  return result;
}

export async function handleGetPlanMyPeakActivityComparison(
  message: { activityId: unknown },
  sender: chrome.runtime.MessageSender
): Promise<ApiResponse<PlanMyPeakActivityComparison>> {
  if (fromTab(sender, 'GET_PLANMYPEAK_ACTIVITY_COMPARISON')) {
    return refused(EXTENSION_ONLY);
  }
  if (!isPlanMyPeakActivityId(message.activityId)) {
    return refused('Invalid activity');
  }
  const result = await fetchPlanMyPeakActivityComparison(message.activityId);
  reportReadFailure('activity_comparison', result);
  return result;
}
