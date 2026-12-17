import type { ReactElement } from 'react';

import type { ActivityPanelState } from '@/hooks/useActivityPanel';
import type { PlanMyPeakActivityReview } from '@/schemas/planMyPeakActivity.schema';
import { ActivityIdField } from '@/sidepanel/ActivityIdField';
import { ActivityProfileChart } from '@/sidepanel/ActivityProfileChart';
import {
  AerobicDecouplingCard,
  CoachFeedbackCard,
} from '@/sidepanel/ActivityReviewCards';
import {
  CAPTION_CLASS,
  CARD_CLASS,
  ERROR_CLASS,
  QUIET_CLASS,
  RETRY_BUTTON_CLASS,
} from '@/sidepanel/cardStyles';
import { ProgressComparisonCard } from '@/sidepanel/ProgressComparisonCard';
import { SimilarEffortsCard } from '@/sidepanel/SimilarEffortsCard';
import {
  formatAnalysisTime,
  formatDay,
  formatDuration,
} from '@/sidepanel/format';
import type { AthletePanelSectionVisibility } from '@/utils/athletePanelSections';
import { ATHLETE_LOOKUP_OVERRIDE_AVAILABLE } from '@/utils/constants';

// ── Compliance assessment ───────────────────────────────────────────────────

/**
 * PlanMyPeak's coach-only read of how closely the ride followed the plan,
 * laid out as on PlanMyPeak's activity review: the score tile on the left,
 * under the time of the analysis.
 */
function ComplianceCard({
  review,
}: {
  review: PlanMyPeakActivityReview;
}): ReactElement | null {
  const { compliance } = review;
  if (compliance === null) {
    return null;
  }
  return (
    <div className="mt-2">
      <section
        data-testid="card-compliance"
        className={`mt-2 ${CARD_CLASS} flex items-start gap-4`}
      >
        {compliance.score !== null && (
          <div
            data-testid="compliance-score"
            className="flex shrink-0 flex-col items-center justify-center gap-1 rounded-lg bg-white px-4 py-3"
          >
            <p>
              <span className="text-2xl font-bold leading-none text-[#1b2540]">
                {compliance.score}
              </span>
              <span className="text-sm font-semibold text-[#4b5563]">/10</span>
            </p>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.05em] text-[#4b5563]">
              Compliance
            </p>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded bg-[#dbe4ff] px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.05em] text-[#10108c]">
              Coach only
            </span>
            <h2 className="text-sm font-semibold text-[#1b2540]">
              Compliance assessment
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#4b5563]">
            Only visible to you — athletes don&apos;t see this on their report.
          </p>
          {compliance.environment !== null && (
            <p
              data-testid="compliance-environment"
              className="mt-2 text-xs text-[#4b5563]"
            >
              This ride was classified as:{' '}
              <span className="font-mono font-bold uppercase tracking-[0.05em] text-[#1b2540]">
                {compliance.environment}
              </span>
            </p>
          )}
          {compliance.summary !== null && (
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[#4b5563]">
              {compliance.summary}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

// ── The view ────────────────────────────────────────────────────────────────

interface ActivityViewProps {
  tpWorkoutId: string;
  activity: ActivityPanelState;
  /** The coach's visible sections; null until the stored choice is read. */
  show: AthletePanelSectionVisibility | null;
  onBack: () => void;
  /** Development only: the typed activity id and its setter. */
  typedActivityId?: string | null;
  onTypedActivityId?: (activityId: string | null) => void;
}

/**
 * Shown in place of the athlete's sections while the coach has one of that
 * athlete's workouts open on the TrainingPeaks calendar. PlanMyPeak data is
 * drawn only for an activity that an answer named and that PlanMyPeak says
 * belongs to this athlete; every other state is an explanation with no data.
 */
export function ActivityView({
  tpWorkoutId,
  activity,
  show,
  onBack,
  typedActivityId = null,
  onTypedActivityId,
}: ActivityViewProps): ReactElement {
  const review = activity.kind === 'activity' ? activity.review : null;

  return (
    <section data-testid="activity-view" className="mt-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words text-sm font-semibold text-gray-900">
            {review?.title ?? 'Activity'}
          </h2>
          {review && (
            <p className={`${CAPTION_CLASS} tabular-nums`}>
              {[
                review.date ? formatDay(review.date) : null,
                review.sport,
                review.durationSeconds !== null
                  ? formatDuration(review.durationSeconds)
                  : null,
              ]
                .filter((part): part is string => Boolean(part))
                .join(' · ')}
            </p>
          )}
          <p className="text-xs tabular-nums text-[#4b5563]">
            TrainingPeaks workout {tpWorkoutId}
          </p>
          {ATHLETE_LOOKUP_OVERRIDE_AVAILABLE &&
            activity.kind === 'activity' &&
            activity.source === 'override' && (
              <p className="text-xs font-medium text-amber-700">
                Development activity mock
              </p>
            )}
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-800 hover:bg-gray-50"
        >
          Back to athlete
        </button>
      </div>

      {ATHLETE_LOOKUP_OVERRIDE_AVAILABLE && onTypedActivityId && (
        <ActivityIdField value={typedActivityId} onChange={onTypedActivityId} />
      )}

      {activity.kind === 'resolving' && (
        <p className={`mt-3 ${QUIET_CLASS}`}>Loading…</p>
      )}
      {activity.kind === 'not_available' && (
        <p className="mt-3 text-xs text-gray-600">
          PlanMyPeak details for this activity are not available here yet.
        </p>
      )}
      {activity.kind === 'unavailable' && (
        <div className="mt-3">
          <p className={ERROR_CLASS}>
            This activity could not be read from PlanMyPeak, so nothing is
            shown.
          </p>
          <button
            type="button"
            onClick={activity.retry}
            className={RETRY_BUTTON_CLASS}
          >
            Try again
          </button>
        </div>
      )}

      {activity.kind === 'activity' && show !== null && (
        <>
          {show.coachFeedback && <CoachFeedbackCard review={activity.review} />}
          {/* Under the feedback, as on PlanMyPeak's activity review. */}
          {show.activityProfile && activity.review.profile !== null && (
            <ActivityProfileChart profile={activity.review.profile} />
          )}
          {show.aerobicDecoupling && (
            <AerobicDecouplingCard review={activity.review} />
          )}
          {show.similarEfforts && (
            <SimilarEffortsCard section={activity.efforts} />
          )}
          {show.activityComparison && (
            <ProgressComparisonCard section={activity.comparison} />
          )}
          {/* The foot of the review, as on PlanMyPeak: when it was analysed
              (a dash when unknown), then the coach-only assessment. */}
          <p
            data-testid="analyzed-at"
            className="mt-4 text-center text-xs tabular-nums text-[#4b5563]"
          >
            Analyzed: {formatAnalysisTime(activity.review.analyzedAt)}
          </p>
          {show.compliance && <ComplianceCard review={activity.review} />}
        </>
      )}
    </section>
  );
}
