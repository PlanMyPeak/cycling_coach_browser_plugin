import type { ReactElement } from 'react';

import type { PlanMyPeakActivityReview } from '@/schemas/planMyPeakActivity.schema';
import { Card } from '@/sidepanel/activityCardParts';
import { ActivityIcon, type ActivityIconName } from '@/sidepanel/activityIcons';
import {
  formatEfficiency,
  formatSignedDecoupling,
  formatWhole,
} from '@/sidepanel/format';
import {
  DECOUPLING_DIRECTION_LABEL,
  DECOUPLING_GOOD_BELOW_PCT,
  DECOUPLING_HIGH_FROM_PCT,
  decouplingReasonText,
  decouplingTier,
  decouplingTrackPosition,
  feedbackEmptyText,
  isDecouplingShown,
  type DecouplingTier,
} from '@/utils/activityPanelModel';

/**
 * The coach feedback and aerobic decoupling cards, laid out and worded as on
 * PlanMyPeak's activity review, without the actions the panel does not have
 * (edit, revert, generate, retry, choose a version).
 */

const BODY_TEXT = 'text-sm text-[#1b2540]';
const QUIET_TEXT = 'text-sm text-[#4b5563]';

// ── Coach feedback ──────────────────────────────────────────────────────────

function TitledList({
  title,
  icon,
  iconClass,
  items,
  ordered = false,
}: {
  title: string;
  icon: ActivityIconName;
  iconClass: string;
  items: readonly string[];
  ordered?: boolean;
}): ReactElement | null {
  if (items.length === 0) {
    return null;
  }
  const List = ordered ? 'ol' : 'ul';
  return (
    <div className="mt-6">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1b2540]">
        <ActivityIcon name={icon} className={iconClass} />
        {title}
      </h3>
      <List
        className={`mt-2 space-y-2 pl-6 ${
          ordered ? 'list-decimal text-[#2563eb]' : 'list-disc text-[#4b5563]'
        }`}
      >
        {items.map((item, index) => (
          <li
            key={`${index}-${item}`}
            className={`break-words marker:text-[#4b5563] ${BODY_TEXT}`}
          >
            {item}
          </li>
        ))}
      </List>
    </div>
  );
}

export function CoachFeedbackCard({
  review,
}: {
  review: PlanMyPeakActivityReview;
}): ReactElement {
  const { feedback, coachEditedMarkdown } = review;
  const choosing = review.feedbackStatus === 'awaiting_selection';
  const shown = !choosing && feedback !== null;

  return (
    <Card
      testId="card-coach-feedback"
      title="Coach Feedback"
      icon="sparkle"
      aside={
        shown ? (
          <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#4b5563]">
            {coachEditedMarkdown !== null ? 'Coach edit' : 'Cached'}
          </span>
        ) : undefined
      }
    >
      {!shown && (
        <p className={`mt-2 ${QUIET_TEXT}`}>
          {feedbackEmptyText(review.feedbackStatus, review)}
        </p>
      )}

      {shown && coachEditedMarkdown !== null && (
        <>
          <p className="mt-1 font-mono text-[11px] text-[#4b5563]">
            Edited by a coach
          </p>
          {/* The coach's own text, exactly as written: shown as text, never
              interpreted as markup. */}
          <p
            data-testid="coach-edited-text"
            className={`mt-4 whitespace-pre-wrap break-words ${BODY_TEXT}`}
          >
            {coachEditedMarkdown}
          </p>
        </>
      )}

      {shown && coachEditedMarkdown === null && feedback !== null && (
        <div>
          {feedback.narrative && (
            <p className={`mt-1 whitespace-pre-wrap break-words ${BODY_TEXT}`}>
              {feedback.narrative}
            </p>
          )}
          <TitledList
            title="Strengths"
            icon="thumbUp"
            iconClass="text-[#2563eb]"
            items={feedback.strengths}
          />
          <TitledList
            title="Areas for Improvement"
            icon="trendUp"
            iconClass="text-[#f59e0b]"
            items={feedback.areasForImprovement}
          />
          <TitledList
            title="Action Items"
            icon="flag"
            iconClass="text-[#2563eb]"
            items={feedback.actionItems}
            ordered
          />
          {feedback.segmentNotes.length > 0 && (
            <div className="mt-6">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1b2540]">
                <ActivityIcon name="note" className="text-[#1e293b]" />
                Segment Notes
              </h3>
              <ul className="mt-2 space-y-2">
                {feedback.segmentNotes.map((entry, index) => (
                  <li
                    key={`${index}-${entry.segmentLabel}`}
                    className={`break-words ${BODY_TEXT}`}
                  >
                    <span className="font-semibold text-[#2563eb]">
                      [{entry.segmentLabel}]
                    </span>{' '}
                    {entry.note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ── Aerobic decoupling ──────────────────────────────────────────────────────

const TIER_NUMBER_CLASS: Record<DecouplingTier, string> = {
  efficiency_gain: 'text-[#2563eb]',
  good: 'text-[#2563eb]',
  moderate: 'text-[#1b2540]',
  concerning: 'text-[#b91c1c]',
};

const TIER_PILL_CLASS: Record<DecouplingTier, string> = {
  efficiency_gain: 'border-[#2563eb] text-[#2563eb]',
  good: 'border-[#2563eb] text-[#2563eb]',
  moderate: 'border-[#d6dbe4] text-[#1b2540]',
  concerning: 'border-[#b91c1c] text-[#b91c1c]',
};

// Good, caution, bad: PlanMyPeak's status colours at 60%.
const BAND_FILLS = ['#22c55e99', '#fbbf2499', '#f8717199'];

function DecouplingTrack({ pct }: { pct: number }): ReactElement {
  const position = decouplingTrackPosition(pct);
  const ticks = [
    {
      threshold: `Under ${DECOUPLING_GOOD_BELOW_PCT}%`,
      meaning: 'Excellent stability',
      align: 'text-left',
    },
    {
      threshold: `${DECOUPLING_GOOD_BELOW_PCT}-${DECOUPLING_HIGH_FROM_PCT}%`,
      meaning: 'Moderate drift',
      align: 'text-center',
    },
    {
      threshold: `Above ${DECOUPLING_HIGH_FROM_PCT}%`,
      meaning: 'Check fuel & base',
      align: 'text-right',
    },
  ];
  return (
    <div className="mt-2.5" data-testid="decoupling-track">
      <svg
        aria-hidden="true"
        className="h-4 w-full"
        viewBox="0 0 100 16"
        preserveAspectRatio="none"
      >
        {BAND_FILLS.map((fill, index) => (
          <rect
            key={fill}
            x={(index * 100) / 3}
            y={4.5}
            width={100 / 3}
            height={7}
            fill={fill}
          />
        ))}
        <line
          x1={position}
          x2={position}
          y1={0}
          y2={16}
          stroke="#eef1f7"
          strokeWidth={8}
          vectorEffect="non-scaling-stroke"
        />
        <line
          data-testid="decoupling-track-marker"
          data-position={Math.round(position)}
          x1={position}
          x2={position}
          y1={0.5}
          y2={15.5}
          stroke="#1b2540"
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="mt-1.5 flex gap-1 text-[11px] leading-tight text-[#4b5563]">
        {ticks.map((tick) => (
          <span key={tick.threshold} className={`flex-1 ${tick.align}`}>
            <span className="block text-xs font-semibold text-[#1b2540]">
              {tick.threshold}
            </span>
            {tick.meaning}
          </span>
        ))}
      </div>
    </div>
  );
}

export function AerobicDecouplingCard({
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
      <Card testId="card-aerobic-decoupling" title="Aerobic Decoupling">
        <p role="alert" className={`mt-3 ${QUIET_TEXT}`}>
          {decouplingReasonText(decoupling.suppressedReason)}
        </p>
      </Card>
    );
  }

  const pct = decoupling.totalDecayPct;
  const tier = decouplingTier(pct);
  const direction = DECOUPLING_DIRECTION_LABEL[decoupling.direction];

  return (
    <Card testId="card-aerobic-decoupling" title="Aerobic Decoupling">
      <div className="mt-4 grid gap-6 @xl:grid-cols-[minmax(13rem,auto)_minmax(0,1fr)] @xl:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <span
              data-testid="decoupling-value"
              aria-label={`Aerobic decoupling: ${formatSignedDecoupling(pct)}, ${direction}.`}
              className={`text-[44px] font-bold leading-none tracking-[-0.03em] tabular-nums ${TIER_NUMBER_CLASS[tier]}`}
            >
              {formatSignedDecoupling(pct)}
            </span>
            <span
              data-testid="decoupling-direction"
              className={`inline-flex items-center gap-2 rounded-full border-2 bg-white px-3.5 py-1 text-sm font-semibold ${TIER_PILL_CLASS[tier]}`}
            >
              <ActivityIcon name="chart" />
              {direction}
            </span>
          </div>

          <p className="mt-2 text-sm tabular-nums text-[#4b5563]">
            EF {formatEfficiency(decoupling.firstHalfEf)}{' '}
            <span aria-hidden="true">→</span>{' '}
            {formatEfficiency(decoupling.secondHalfEf)}
            <span className="block text-[#4b5563]/70">
              over {formatWhole(decoupling.durationSec / 60)} min ·{' '}
              {decoupling.confidence} confidence
            </span>
            {decoupling.segmentSource !== null && (
              <span className="block text-[#4b5563]/70">
                {decoupling.segmentSource === 'planned'
                  ? 'measured over the planned Zone 2 segment'
                  : 'measured over a steady segment from the ride'}
              </span>
            )}
          </p>
          {decoupling.ftpUnverified && (
            <p className="mt-3 text-xs text-[#4b5563]">
              FTP was not verified for this ride date. This was calculated with
              the athlete&apos;s current FTP, not their historical FTP for this
              workout.
            </p>
          )}
        </div>

        <div className="min-w-0 border-t border-[#d6dbe4] pt-4 @xl:border-l @xl:border-t-0 @xl:pl-6 @xl:pt-0">
          <p className="text-[13px] leading-snug text-[#1b2540]">
            Drift in your power-to-heart-rate ratio, first half of the ride to
            second. <strong>Lower is better.</strong>
          </p>
          <DecouplingTrack pct={pct} />
        </div>
      </div>
    </Card>
  );
}
