import { useState, type ReactElement, type ReactNode } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type { ActivityPanelState } from '@/hooks/useActivityPanel';
import type {
  PlanMyPeakActivityComparison,
  PlanMyPeakActivityEfforts,
  PlanMyPeakActivityReview,
} from '@/schemas/planMyPeakActivity.schema';
import { ActivityIdField } from '@/sidepanel/ActivityIdField';
import {
  CAPTION_CLASS,
  CARD_CLASS,
  ERROR_CLASS,
  MONO_LABEL_CLASS,
  QUIET_CLASS,
  RETRY_BUTTON_CLASS,
} from '@/sidepanel/cardStyles';
import {
  formatBpm,
  formatDay,
  formatDecoupling,
  formatDelta,
  formatDuration,
  formatEffortDuration,
  formatEfficiency,
  formatSignedDecoupling,
  formatSignedPercent,
  formatWatts,
  formatWhole,
} from '@/sidepanel/format';
import {
  COMPARISON_VERDICT_LABEL,
  DECOUPLING_DIRECTION_LABEL,
  DECOUPLING_TIER_TEXT,
  changePct,
  comparisonAnchor,
  comparisonKpis,
  decouplingCellTone,
  decouplingReasonText,
  decouplingTier,
  feedbackEmptyText,
  groupRepeatsInRide,
  isDecouplingShown,
  repeatPowerMetric,
  repeatTakeaway,
  type ComparisonKpi,
  type ComparisonTone,
  type RepeatGroup,
} from '@/utils/activityPanelModel';
import type { AthletePanelSectionVisibility } from '@/utils/athletePanelSections';
import { ATHLETE_LOOKUP_OVERRIDE_AVAILABLE } from '@/utils/constants';

const TONE_CLASS: Record<ComparisonTone, string> = {
  better: 'text-[#15803d]',
  worse: 'text-[#c2410c]',
  neutral: 'text-[#4b5563]',
};

function Card({
  testId,
  title,
  aside,
  children,
}: {
  testId: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <section data-testid={testId} className={`mt-3 ${CARD_CLASS}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={MONO_LABEL_CLASS}>{title}</h2>
        {aside}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function SectionBody<T>({
  section,
  what,
  children,
}: {
  section: AthletePanelSection<T>;
  what: string;
  children: (data: T) => ReactNode;
}): ReactElement {
  if (section.status === 'loading') {
    return <p className={QUIET_CLASS}>Loading…</p>;
  }
  if (section.status === 'error') {
    return (
      <div>
        <p className={ERROR_CLASS}>{what} could not be loaded.</p>
        <button
          type="button"
          onClick={section.retry}
          className={RETRY_BUTTON_CLASS}
        >
          Try again
        </button>
      </div>
    );
  }
  return <>{children(section.data)}</>;
}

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

// ── Similar efforts ─────────────────────────────────────────────────────────

function groupLabel(group: RepeatGroup): string {
  return `${group.efforts.length} × ${formatEffortDuration(group.durationSeconds)} · Zone ${formatWhole(group.zonePosition)}`;
}

function RepeatGroupView({ group }: { group: RepeatGroup }): ReactElement {
  const powerKey = repeatPowerMetric(group);
  const hasEfficiency = group.efforts.some(
    (effort) => effort.efficiency !== null
  );
  const first = group.efforts[0];
  const last = group.efforts[group.efforts.length - 1];
  const takeaway = repeatTakeaway(group);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs tabular-nums text-[#1b2540]">
          <thead className={CAPTION_CLASS}>
            <tr>
              <th className="py-1 pr-2 font-medium">Rep</th>
              <th className="py-1 pr-2 font-medium">Starts at</th>
              <th className="py-1 pr-2 text-right font-medium">
                {powerKey === 'normalizedPowerW' ? 'NP' : 'Avg power'}
              </th>
              <th className="py-1 pr-2 text-right font-medium">Avg HR</th>
              {hasEfficiency && (
                <th className="py-1 text-right font-medium">Efficiency</th>
              )}
            </tr>
          </thead>
          <tbody>
            {group.efforts.map((effort, index) => (
              <tr key={effort.id} className="border-t border-[#dfe4ed]">
                <td className="py-1 pr-2">{index + 1}</td>
                <td className="py-1 pr-2">
                  {formatEffortDuration(effort.startSeconds)}
                </td>
                <td className="py-1 pr-2 text-right">
                  {formatWatts(effort[powerKey])}
                </td>
                <td className="py-1 pr-2 text-right">
                  {formatBpm(effort.avgHrBpm)}
                </td>
                {hasEfficiency && (
                  <td className="py-1 text-right">
                    {formatEfficiency(effort.efficiency)}
                  </td>
                )}
              </tr>
            ))}
            <tr className="border-t border-[#c9d0dc] font-medium">
              <td className="py-1 pr-2" colSpan={2}>
                Change, rep 1 → {group.efforts.length}
              </td>
              <td className="py-1 pr-2 text-right">
                {formatSignedPercent(
                  changePct(first[powerKey], last[powerKey])
                )}
              </td>
              <td className="py-1 pr-2 text-right">
                {formatSignedPercent(changePct(first.avgHrBpm, last.avgHrBpm))}
              </td>
              {hasEfficiency && (
                <td className="py-1 text-right">
                  {formatSignedPercent(
                    changePct(first.efficiency, last.efficiency)
                  )}
                </td>
              )}
            </tr>
          </tbody>
        </table>
      </div>

      {takeaway && (
        <p data-testid="efforts-takeaway" className={`mt-2 ${CAPTION_CLASS}`}>
          Heart rate went from {formatBpm(takeaway.firstHrBpm)} to{' '}
          {formatBpm(takeaway.lastHrBpm)} across the repeats at{' '}
          {formatWatts(takeaway.meanPowerW)} on average
          {takeaway.efficiencyChangePct !== null &&
            `, and efficiency changed ${formatSignedPercent(takeaway.efficiencyChangePct)}`}
          .
        </p>
      )}
    </div>
  );
}

function SimilarEffortsCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakActivityEfforts>;
}): ReactElement | null {
  const [selected, setSelected] = useState(0);
  const groups =
    section.status === 'ready'
      ? groupRepeatsInRide(section.data.efforts)
      : null;

  // A ride with no repeats has nothing to show here, as on PlanMyPeak.
  if (groups !== null && groups.length === 0) {
    return null;
  }
  const group = groups?.[Math.min(selected, groups.length - 1)];

  return (
    <Card testId="card-similar-efforts" title="Similar efforts">
      <SectionBody section={section} what="The efforts of this ride">
        {() => (
          <div>
            <p className={CAPTION_CLASS}>
              Repeats of the same effort in this ride: same zone, duration
              within 10%.
            </p>
            {groups && groups.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {groups.map((entry, index) => (
                  <button
                    key={`${entry.zonePosition}-${entry.durationSeconds}`}
                    type="button"
                    aria-pressed={index === selected}
                    onClick={() => setSelected(index)}
                    className={`rounded-md border px-2 py-1 text-xs font-medium ${
                      index === selected
                        ? 'border-[#1b2540] bg-[#1b2540] text-white'
                        : 'border-[#d6dbe4] bg-white text-[#1b2540]'
                    }`}
                  >
                    {groupLabel(entry)}
                  </button>
                ))}
              </div>
            )}
            {groups && groups.length === 1 && group && (
              <p className="mt-2 text-xs font-medium text-[#1b2540]">
                {groupLabel(group)}
              </p>
            )}
            {group && (
              <div className="mt-2">
                <RepeatGroupView group={group} />
              </div>
            )}
          </div>
        )}
      </SectionBody>
    </Card>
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
        </>
      )}
    </section>
  );
}
