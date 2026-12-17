import type { ReactElement } from 'react';

import type { ActivityPanelState } from '@/hooks/useActivityPanel';
import type { PlanMyPeakActivityReview } from '@/schemas/planMyPeakActivity.schema';
import { ActivityProfileChart } from '@/sidepanel/ActivityProfileChart';
import {
  AerobicDecouplingCard,
  CoachFeedbackCard,
} from '@/sidepanel/ActivityReviewCards';
import {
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

// ── Header ──────────────────────────────────────────────────────────────────

const PILL_CLASS =
  'inline-flex items-center rounded-full border border-[#d1d5db] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4b5563]';

type MetaIcon = 'date' | 'ftp' | 'duration' | 'tss';

const META_ICON_PATH: Record<MetaIcon, string> = {
  date: 'M3 6.5h14M6.5 2.5v3M13.5 2.5v3M4 4.5h12a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z',
  ftp: 'M11 2.5 4.5 11h5l-1 6.5L15 9h-5l1-6.5z',
  duration:
    'M10 6.5V10l2.5 1.5M8 2.5h4M10 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z',
  tss: 'M10 17.5a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15zM10 5.5V10h3.5',
};

function MetaItem({
  icon,
  label,
  children,
}: {
  icon: MetaIcon;
  label: string;
  children: string;
}): ReactElement {
  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap text-[#4b5563]">
      <svg
        viewBox="0 0 20 20"
        className="h-3.5 w-3.5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={META_ICON_PATH[icon]} />
      </svg>
      <dt className="sr-only">{label}</dt>
      <dd className="m-0 flex items-baseline gap-x-1">
        <span>{label}:</span>
        <span className="font-semibold tabular-nums text-gray-900">
          {children}
        </span>
      </dd>
    </div>
  );
}

/**
 * The activity's header as PlanMyPeak's activity review opens: the title, the
 * sport and ride kind as pills, then the date, FTP and duration.
 */
function ActivityHeader({
  review,
}: {
  review: PlanMyPeakActivityReview;
}): ReactElement {
  const ftp = review.profile?.ftpWatts ?? null;
  return (
    <div data-testid="activity-header" className="min-w-0">
      <h2 className="break-words text-lg font-semibold leading-6 text-gray-900">
        {review.title ?? 'Untitled workout'}
      </h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {review.sport && <span className={PILL_CLASS}>{review.sport}</span>}
        {review.kind && <span className={PILL_CLASS}>{review.kind}</span>}
        <span className="text-xs text-[#4b5563]">Compliance Analysis</span>
      </div>
      {/* One line, wrapping item by item when the panel is narrow. */}
      <dl className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <MetaItem icon="date" label="Date">
          {formatDay(review.date)}
        </MetaItem>
        <MetaItem icon="ftp" label="FTP">
          {ftp === null ? '—' : `${Math.round(ftp)} W`}
        </MetaItem>
        <MetaItem icon="duration" label="Duration">
          {formatDuration(review.durationSeconds)}
        </MetaItem>
        <MetaItem icon="tss" label="TSS">
          {review.tss === null ? '—' : String(Math.round(review.tss))}
        </MetaItem>
      </dl>
    </div>
  );
}

// ── The view ────────────────────────────────────────────────────────────────

interface ActivityViewProps {
  activity: ActivityPanelState;
  /** The coach's visible sections; null until the stored choice is read. */
  show: AthletePanelSectionVisibility | null;
  onBack: () => void;
}

/**
 * Shown in place of the athlete's sections while the coach has one of that
 * athlete's workouts open on the TrainingPeaks calendar. PlanMyPeak data is
 * drawn only for an activity that an answer named and that PlanMyPeak says
 * belongs to this athlete; every other state is an explanation with no data.
 */
export function ActivityView({
  activity,
  show,
  onBack,
}: ActivityViewProps): ReactElement {
  const review = activity.kind === 'activity' ? activity.review : null;

  return (
    <section data-testid="activity-view" className="mt-3">
      <button
        type="button"
        onClick={onBack}
        className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-[#4b5563] hover:text-gray-900"
      >
        <span aria-hidden="true">←</span>
        Back to athlete
      </button>

      {review ? (
        <ActivityHeader review={review} />
      ) : (
        <h2 className="text-lg font-semibold leading-6 text-gray-900">
          Activity
        </h2>
      )}
      {ATHLETE_LOOKUP_OVERRIDE_AVAILABLE &&
        activity.kind === 'activity' &&
        activity.source === 'override' && (
          <p className="mt-1 text-xs font-medium text-amber-700">
            Development activity mock
          </p>
        )}

      {activity.kind === 'resolving' && (
        <p className={`mt-3 ${QUIET_CLASS}`}>Loading…</p>
      )}
      {activity.kind === 'not_available' && (
        <p className="mt-3 text-xs text-gray-600">
          PlanMyPeak has no activity synced from this workout.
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
