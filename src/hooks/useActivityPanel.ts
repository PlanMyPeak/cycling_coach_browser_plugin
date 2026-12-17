/**
 * State of the activity view: the PlanMyPeak side of the workout the coach
 * has open on the TrainingPeaks calendar.
 *
 * ```
 * open workout ── resolve ─┬─ no answer names it ─▶ not_available
 *                          ├─ failed ─────────────▶ unavailable (retry)
 *                          └─ resolved ── review ─┬─ failed ─▶ unavailable
 *                                                 └─ ok ─────▶ activity
 * ```
 *
 * Rules, on top of the athlete panel's (see `useAthletePanel.ts`):
 *
 * - **The review comes first.** It is the read that proves the activity
 *   belongs to the resolved athlete. The efforts and the comparison are
 *   asked for only after it succeeded, so nothing about a ride is shown
 *   before PlanMyPeak has said whose it is.
 * - **Addressed by athlete and workout.** Every key carries both
 *   environments, both athlete ids and the open workout; no previous data is
 *   kept as a placeholder, so an answer for the previous workout cannot
 *   render under the next one.
 * - **A hidden section is not requested**, and the comparison is not
 *   requested for a ride PlanMyPeak says has nothing to compare with.
 */

import { useQuery } from '@tanstack/react-query';

import {
  ATHLETE_PANEL_QUERY_KEY,
  PANEL_STALE_MS,
  panelRead,
  section,
  type AthletePanelSection,
} from '@/hooks/useAthletePanel';
import type {
  PlanMyPeakActivityComparison,
  PlanMyPeakActivityEfforts,
  PlanMyPeakActivityResolution,
  PlanMyPeakActivityReview,
} from '@/schemas/planMyPeakActivity.schema';
import type {
  GetPlanMyPeakActivityComparisonMessage,
  GetPlanMyPeakActivityEffortsMessage,
  GetPlanMyPeakActivityReviewMessage,
  ResolvePlanMyPeakActivityMessage,
} from '@/types';
import {
  ATHLETE_LOOKUP_OVERRIDE_AVAILABLE,
  type PlanMyPeakEnvironment,
  type TrainingPeaksEnvironment,
} from '@/utils/constants';

/**
 * The review is a large answer and changes only when PlanMyPeak re-analyses
 * the ride, so it is not re-read on every focus. Refresh still re-reads it.
 */
const REVIEW_STALE_MS = 15 * 60 * 1000;

export interface ActivityPanelTarget {
  environment: PlanMyPeakEnvironment;
  tpEnvironment: TrainingPeaksEnvironment;
  tpAthleteId: string;
  /** The resolved PlanMyPeak athlete the workout must belong to. */
  athleteId: string;
  tpWorkoutId: string;
}

/** Which activity reads the coach's visible sections need. */
export interface ActivityPanelReads {
  efforts: boolean;
  comparison: boolean;
}

export type ActivityPanelState =
  | { kind: 'idle' }
  | { kind: 'resolving' }
  | { kind: 'not_available' }
  | { kind: 'unavailable'; retry: () => void }
  | {
      kind: 'activity';
      /** `lookup` when PlanMyPeak named the activity; `override` in development. */
      source: 'lookup' | 'override';
      review: PlanMyPeakActivityReview;
      efforts: AthletePanelSection<PlanMyPeakActivityEfforts>;
      /** Null when PlanMyPeak has no earlier ride to compare this one with. */
      comparison: AthletePanelSection<PlanMyPeakActivityComparison> | null;
    };

export function useActivityPanel(
  target: ActivityPanelTarget | null,
  reads: ActivityPanelReads,
  /**
   * Development only: an activity id typed in the panel, used in place of the
   * resolved one. Ignored in a distribution build and against production
   * PlanMyPeak. It goes through the same review read, so it is still shown
   * only when PlanMyPeak says it is this athlete's.
   */
  typedActivityId: string | null = null
): ActivityPanelState {
  let typed: string | null = null;
  if (ATHLETE_LOOKUP_OVERRIDE_AVAILABLE) {
    typed =
      target !== null && target.environment !== 'production'
        ? typedActivityId
        : null;
  }

  const baseKey = [
    ATHLETE_PANEL_QUERY_KEY,
    target?.environment ?? null,
    target?.tpEnvironment ?? null,
    target?.tpAthleteId ?? null,
    target?.athleteId ?? null,
    'activity',
    target?.tpWorkoutId ?? null,
  ] as const;

  const resolution = useQuery<PlanMyPeakActivityResolution, Error>({
    queryKey: [...baseKey, 'resolve'],
    queryFn: () =>
      panelRead<ResolvePlanMyPeakActivityMessage, PlanMyPeakActivityResolution>(
        {
          type: 'RESOLVE_PLANMYPEAK_ACTIVITY',
          athleteId: (target as ActivityPanelTarget).athleteId,
          tpAthleteId: (target as ActivityPanelTarget).tpAthleteId,
          tpEnvironment: (target as ActivityPanelTarget).tpEnvironment,
          tpWorkoutId: (target as ActivityPanelTarget).tpWorkoutId,
        }
      ),
    enabled: target !== null && typed === null,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  const resolved =
    target !== null &&
    !resolution.isError &&
    resolution.data?.status === 'resolved'
      ? resolution.data
      : null;
  const activityId = typed ?? resolved?.activityId ?? null;
  const athleteId = target?.athleteId ?? null;

  const review = useQuery<PlanMyPeakActivityReview, Error>({
    queryKey: [...baseKey, activityId, 'review'],
    queryFn: () =>
      panelRead<GetPlanMyPeakActivityReviewMessage, PlanMyPeakActivityReview>({
        type: 'GET_PLANMYPEAK_ACTIVITY_REVIEW',
        activityId: activityId as string,
        athleteId: athleteId as string,
      }),
    enabled: activityId !== null && athleteId !== null,
    retry: false,
    staleTime: REVIEW_STALE_MS,
    refetchOnMount: true,
  });

  // Only a review that answered for this athlete opens the other reads.
  const reviewed =
    activityId !== null && !review.isError && review.data !== undefined
      ? review.data
      : null;

  const efforts = useQuery<PlanMyPeakActivityEfforts, Error>({
    queryKey: [...baseKey, activityId, 'efforts'],
    queryFn: () =>
      panelRead<GetPlanMyPeakActivityEffortsMessage, PlanMyPeakActivityEfforts>(
        {
          type: 'GET_PLANMYPEAK_ACTIVITY_EFFORTS',
          activityId: activityId as string,
          athleteId: athleteId as string,
        }
      ),
    enabled: reviewed !== null && reads.efforts,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  const comparable = reviewed?.hasComparableSessions === true;
  const comparison = useQuery<PlanMyPeakActivityComparison, Error>({
    queryKey: [...baseKey, activityId, 'comparison'],
    queryFn: () =>
      panelRead<
        GetPlanMyPeakActivityComparisonMessage,
        PlanMyPeakActivityComparison
      >({
        type: 'GET_PLANMYPEAK_ACTIVITY_COMPARISON',
        activityId: activityId as string,
      }),
    enabled: comparable && reads.comparison,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  if (target === null) {
    return { kind: 'idle' };
  }
  if (typed === null) {
    if (resolution.isError) {
      return { kind: 'unavailable', retry: () => void resolution.refetch() };
    }
    if (resolution.data === undefined) {
      return { kind: 'resolving' };
    }
    if (resolved === null) {
      return { kind: 'not_available' };
    }
  }
  if (review.isError) {
    return { kind: 'unavailable', retry: () => void review.refetch() };
  }
  if (reviewed === null) {
    return { kind: 'resolving' };
  }

  return {
    kind: 'activity',
    source: typed !== null ? 'override' : (resolved?.source ?? 'override'),
    review: reviewed,
    efforts: section(efforts),
    comparison: comparable ? section(comparison) : null,
  };
}
