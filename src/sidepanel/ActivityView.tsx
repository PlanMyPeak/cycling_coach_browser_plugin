import type { ReactElement } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type { ActivityPanelState } from '@/hooks/useActivityPanel';
import type {
  PlanMyPeakActivityComparison,
  PlanMyPeakActivityReview,
} from '@/schemas/planMyPeakActivity.schema';
import { ActivityIdField } from '@/sidepanel/ActivityIdField';
import { Card, SectionBody } from '@/sidepanel/activityCardParts';
import {
  CAPTION_CLASS,
  CARD_CLASS,
  ERROR_CLASS,
  MONO_LABEL_CLASS,
  QUIET_CLASS,
  RETRY_BUTTON_CLASS,
} from '@/sidepanel/cardStyles';
import { SimilarEffortsCard } from '@/sidepanel/SimilarEffortsCard';
import {
  formatAnalysisTime,
  formatBpm,
  formatDay,
  formatDecoupling,
  formatDelta,
  formatDuration,
  formatEfficiency,
  formatSignedDecoupling,
  formatWatts,
  formatWhole,
} from '@/sidepanel/format';
import {
  COMPARISON_VERDICT_LABEL,
  DECOUPLING_DIRECTION_LABEL,
  DECOUPLING_TIER_TEXT,
  comparisonAnchor,
  comparisonKpis,
  decouplingCellTone,
  decouplingReasonText,
  decouplingTier,
  feedbackEmptyText,
  isDecouplingShown,
  type ComparisonKpi,
  type ComparisonTone,
} from '@/utils/activityPanelModel';
import type { AthletePanelSectionVisibility } from '@/utils/athletePanelSections';
import { ATHLETE_LOOKUP_OVERRIDE_AVAILABLE } from '@/utils/constants';

const TONE_CLASS: Record<ComparisonTone, string> = {
  better: 'text-[#15803d]',
  worse: 'text-[#c2410c]',
  neutral: 'text-[#4b5563]',
};

function TextList({
  title,
  items,
  ordered = false,
}: {
  title: string;
  items: readonly string[];
  ordered?: boolean;
}): ReactElement | null {
  if (items.length === 0) {
    return null;
  }
  const List = ordered ? 'ol' : 'ul';
  return (
    <div className="mt-3">
      <h3 className="text-xs font-semibold text-[#1b2540]">{title}</h3>
      <List
        className={`mt-1 space-y-1 pl-5 text-sm text-[#1b2540] ${ordered ? 'list-decimal' : 'list-disc'}`}
      >
        {items.map((item, index) => (
          <li key={`${index}-${item}`} className="break-words">
            {item}
          </li>
        ))}
      </List>
    </div>
  );
}

// ── Coach feedback ──────────────────────────────────────────────────────────

function CoachFeedbackCard({
  review,
}: {
  review: PlanMyPeakActivityReview;
}): ReactElement {
  const { feedback, coachEditedMarkdown } = review;
  const hasFeedback =
    feedback !== null && review.feedbackStatus !== 'awaiting_selection';

  return (
    <Card
      testId="card-coach-feedback"
      title="Coach feedback"
      aside={
        hasFeedback && coachEditedMarkdown !== null ? (
          <span className={CAPTION_CLASS}>Edited by the coach</span>
        ) : undefined
      }
    >
      {!hasFeedback && coachEditedMarkdown === null && (
        <p className={QUIET_CLASS}>
          {feedbackEmptyText(review.feedbackStatus, review)}
        </p>
      )}

      {/* The coach's own text, exactly as written: shown as text, never
          interpreted as markup. */}
      {coachEditedMarkdown !== null && (
        <p className="whitespace-pre-wrap break-words text-sm text-[#1b2540]">
          {coachEditedMarkdown}
        </p>
      )}

      {hasFeedback && coachEditedMarkdown === null && feedback !== null && (
        <div>
          {feedback.narrative && (
            <p className="whitespace-pre-wrap break-words text-sm text-[#1b2540]">
              {feedback.narrative}
            </p>
          )}
          <TextList title="Strengths" items={feedback.strengths} />
          <TextList
            title="Areas for improvement"
            items={feedback.areasForImprovement}
          />
          <TextList title="Action items" items={feedback.actionItems} ordered />
          <TextList
            title="Segment notes"
            items={feedback.segmentNotes.map(
              (entry) => `[${entry.segmentLabel}] ${entry.note}`
            )}
          />
        </div>
      )}
    </Card>
  );
}

// ── Aerobic decoupling ──────────────────────────────────────────────────────

function AerobicDecouplingCard({
  review,
}: {
  review: PlanMyPeakActivityReview;
}): ReactElement | null {
  const { decoupling } = review;
  if (
    decoupling === null ||
    !isDecouplingShown(decoupling, review.suppressEmptyMetrics)
  ) {
    return null;
  }

  if (!decoupling.available) {
    return (
      <Card testId="card-aerobic-decoupling" title="Aerobic decoupling">
        <p className={QUIET_CLASS}>
          {decouplingReasonText(decoupling.suppressedReason)}
        </p>
      </Card>
    );
  }

  const tier = decouplingTier(decoupling.totalDecayPct);
  const valueClass =
    tier === 'concerning'
      ? 'text-[#b91c1c]'
      : tier === 'moderate'
        ? 'text-[#1b2540]'
        : 'text-[#15803d]';

  return (
    <Card
      testId="card-aerobic-decoupling"
      title="Aerobic decoupling"
      aside={
        <span className={CAPTION_CLASS}>
          {DECOUPLING_DIRECTION_LABEL[decoupling.direction]}
        </span>
      }
    >
      <p
        data-testid="decoupling-value"
        className={`text-2xl font-bold tabular-nums ${valueClass}`}
      >
        {formatSignedDecoupling(decoupling.totalDecayPct)}
      </p>
      <p className="mt-1 text-sm tabular-nums text-[#1b2540]">
        EF {formatEfficiency(decoupling.firstHalfEf)} →{' '}
        {formatEfficiency(decoupling.secondHalfEf)}
      </p>
      <p className={`mt-1 ${CAPTION_CLASS}`}>
        over {formatWhole(decoupling.durationSec / 60)} min ·{' '}
        {decoupling.confidence} confidence
        {decoupling.segmentSource === 'planned' &&
          ' · measured over the planned Zone 2 segment'}
        {decoupling.segmentSource === 'actual' &&
          ' · measured over a steady segment from the ride'}
      </p>
      <p className={`mt-2 ${CAPTION_CLASS}`}>{DECOUPLING_TIER_TEXT[tier]}</p>
      {decoupling.ftpUnverified && (
        <p className={`mt-2 ${CAPTION_CLASS}`}>
          FTP was not verified for this ride date; the athlete&apos;s current
          FTP was used.
        </p>
      )}
    </Card>
  );
}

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

// ── Progress comparison ─────────────────────────────────────────────────────

function kpiValue(kpi: ComparisonKpi, value: number | null): string {
  return kpi.key === 'decoupling'
    ? formatDecoupling(value)
    : kpi.key === 'avgHr'
      ? formatBpm(value)
      : formatWatts(value);
}

function KpiView({ kpi }: { kpi: ComparisonKpi }): ReactElement {
  const delta =
    kpi.key === 'decoupling'
      ? `${formatDelta(kpi.delta, 1)}pt`
      : formatDelta(kpi.delta);
  return (
    <div data-testid={`comparison-kpi-${kpi.key}`}>
      <p className={MONO_LABEL_CLASS}>{kpi.label}</p>
      <p className="text-lg font-bold tabular-nums text-[#1b2540]">
        {kpiValue(kpi, kpi.value)}
        {kpi.delta !== null && (
          <span className={`ml-1 text-xs font-medium ${TONE_CLASS[kpi.tone]}`}>
            {delta}
          </span>
        )}
      </p>
      <p className={CAPTION_CLASS}>
        {kpi.baseline === null
          ? 'No earlier ride recorded it'
          : `vs ${kpiValue(kpi, kpi.baseline)} avg`}
      </p>
    </div>
  );
}

function ComparisonBody({
  comparison,
}: {
  comparison: PlanMyPeakActivityComparison;
}): ReactElement {
  const { sessions } = comparison;
  if (sessions.length === 0) {
    return (
      <p className={QUIET_CLASS}>
        {comparison.eligible
          ? 'No comparison has been generated for this ride yet.'
          : 'This ride has no comparable earlier session yet.'}
      </p>
    );
  }

  const anchor = comparisonAnchor(sessions);
  const earlierCount = sessions.length - 1;
  const hasDecoupling = sessions.some(
    (session) => session.aerobicDecouplingPct !== null
  );

  return (
    <div>
      {comparison.verdict && (
        <div data-testid="comparison-verdict">
          <p className="text-base font-bold text-[#1b2540]">
            {COMPARISON_VERDICT_LABEL[comparison.verdict.direction]}
          </p>
          <p className={`break-words ${CAPTION_CLASS}`}>
            {comparison.verdict.trainingPeaksNote
              ? `Sent to TrainingPeaks: "${comparison.verdict.trainingPeaksNote}"`
              : `Measured against ${earlierCount} earlier ${earlierCount === 1 ? 'repeat' : 'repeats'} of this session.`}
          </p>
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        {comparisonKpis(sessions).map((kpi) => (
          <KpiView key={kpi.key} kpi={kpi} />
        ))}
      </div>

      {comparison.narrative && (
        <p className="mt-3 whitespace-pre-wrap break-words text-sm text-[#1b2540]">
          {comparison.narrative}
        </p>
      )}
      <TextList title="What improved" items={comparison.strengths} />
      <TextList title="Next time" items={comparison.actionItems} />

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs tabular-nums text-[#1b2540]">
          <thead className={CAPTION_CLASS}>
            <tr>
              <th className="py-1 pr-2 font-medium">Session</th>
              <th className="py-1 pr-2 text-right font-medium">Duration</th>
              <th className="py-1 pr-2 text-right font-medium">Avg power</th>
              <th className="py-1 pr-2 text-right font-medium">TSS</th>
              <th className="py-1 pr-2 text-right font-medium">Avg HR</th>
              {hasDecoupling && (
                <th className="py-1 text-right font-medium">Decoupling</th>
              )}
            </tr>
          </thead>
          <tbody>
            {/* Most recent first, this ride on top. */}
            {[...sessions].reverse().map((session) => (
              <tr
                key={session.activityId}
                className="border-t border-[#dfe4ed] align-top"
              >
                <td className="py-1 pr-2">
                  {formatDay(session.workoutDate)}
                  {session === anchor && (
                    <span className="ml-1 font-semibold">· This ride</span>
                  )}
                  {session.label && (
                    <span className={`block break-words ${CAPTION_CLASS}`}>
                      {session.label}
                    </span>
                  )}
                </td>
                <td className="py-1 pr-2 text-right">
                  {formatDuration(session.durationSeconds)}
                </td>
                <td className="py-1 pr-2 text-right">
                  {formatWatts(session.avgPowerWatts)}
                </td>
                <td className="py-1 pr-2 text-right">
                  {formatWhole(session.tss)}
                </td>
                <td className="py-1 pr-2 text-right">
                  {formatBpm(session.avgHeartRateBpm)}
                </td>
                {hasDecoupling && (
                  <td
                    className={`py-1 text-right ${TONE_CLASS[decouplingCellTone(session.aerobicDecouplingPct)]}`}
                  >
                    {formatDecoupling(session.aerobicDecouplingPct)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {comparison.droppedCount > 0 && (
        <p className={`mt-2 ${CAPTION_CLASS}`}>
          {comparison.droppedCount} matching{' '}
          {comparison.droppedCount === 1 ? 'ride' : 'rides'} left out: outside
          the 12-month window, missing metrics, or beyond the session cap.
        </p>
      )}
    </div>
  );
}

function ComparisonCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakActivityComparison> | null;
}): ReactElement {
  return (
    <Card testId="card-activity-comparison" title="Progress comparison">
      {section === null ? (
        <p className={QUIET_CLASS}>
          This ride has no comparable earlier session yet.
        </p>
      ) : (
        <SectionBody section={section} what="The comparison">
          {(comparison) => <ComparisonBody comparison={comparison} />}
        </SectionBody>
      )}
    </Card>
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
          {show.aerobicDecoupling && (
            <AerobicDecouplingCard review={activity.review} />
          )}
          {show.similarEfforts && (
            <SimilarEffortsCard section={activity.efforts} />
          )}
          {show.activityComparison && (
            <ComparisonCard section={activity.comparison} />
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
