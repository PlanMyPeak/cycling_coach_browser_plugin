import type { ReactElement } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type {
  PlanMyPeakAthleteLoadCheck,
  PlanMyPeakAthleteWeeks,
  PlanMyPeakLoadCheckSuppressedReason,
} from '@/schemas/planMyPeakAthlete.schema';
import {
  CARD_CLASS,
  ERROR_CLASS,
  MONO_LABEL_CLASS,
  QUIET_CLASS,
  RETRY_BUTTON_CLASS,
} from '@/sidepanel/cardStyles';
import {
  formatDistance,
  formatDuration,
  formatKilojoules,
  formatPercent,
  formatWhole,
} from '@/sidepanel/format';
import {
  progressRows,
  recentLoadStats,
  weekRangeLabel,
  type ProgressKey,
  type ProgressRow,
} from '@/utils/athletePanelModel';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

const ROW_LABEL: Record<ProgressKey, string> = {
  tss: 'TSS',
  duration: 'Duration',
  sessions: 'Sessions',
};

const ROW_FORMAT: Record<ProgressKey, (value: number | null) => string> = {
  tss: formatWhole,
  duration: formatDuration,
  sessions: formatWhole,
};

/** An 8px progress bar, capped at full. */
function ProgressBar({ percent }: { percent: number | null }): ReactElement {
  const filled = Math.min(Math.max(percent ?? 0, 0), 100);
  return (
    <svg className="block h-2 w-full" aria-hidden="true">
      <rect width="100%" height="8" rx="4" fill="#dfe4ed" />
      {filled > 0 && (
        <rect width={`${filled}%`} height="8" rx="4" fill="#22c55e" />
      )}
    </svg>
  );
}

/**
 * Two lines in a narrow card (label and values, then bar and percent) and
 * one line, as on the dashboard, once the card is wide enough for the bar.
 */
function ProgressRowView({ row }: { row: ProgressRow }): ReactElement {
  const format = ROW_FORMAT[row.key];
  return (
    <div
      data-testid={`progress-${row.key}`}
      className="grid grid-cols-[minmax(0,1fr)_3.25rem] items-center gap-x-3 gap-y-1.5 @lg:grid-cols-[5.5rem_12.5rem_minmax(0,1fr)_3.25rem]"
    >
      <div className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-3 @lg:contents">
        <span className={MONO_LABEL_CLASS}>{ROW_LABEL[row.key]}</span>
        <span>
          <b className="text-xl font-bold text-[#1b2540]">
            {format(row.actual)}
          </b>
          <span className="ml-1 text-[13px] text-[#4b5563]">
            / {format(row.planned)}
          </span>
        </span>
      </div>
      <ProgressBar percent={row.percent} />
      <span className="text-right font-mono text-xs font-medium text-[#1b2540]">
        {formatPercent(row.percent)}
      </span>
    </div>
  );
}

function Stat({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId: string;
}): ReactElement {
  return (
    <div>
      <dt className={MONO_LABEL_CLASS}>{label}</dt>
      <dd
        data-testid={testId}
        className="mt-0.5 block text-[17px] font-bold text-[#1b2540]"
      >
        {value}
      </dd>
    </div>
  );
}

function WeekBody({ data }: { data: PlanMyPeakAthleteWeeks }): ReactElement {
  const week = data.weeks[data.weeks.length - 1];
  const recent = recentLoadStats(data.weeks);
  return (
    <>
      {week && (
        <div className="grid gap-3.5">
          {progressRows(week).map((row) => (
            <ProgressRowView key={row.key} row={row} />
          ))}
        </div>
      )}
      <dl className="mt-5 grid grid-cols-2 gap-x-3 gap-y-3.5 border-t border-[#d6dbe4] pt-4 @md:grid-cols-4">
        <Stat
          label="Distance"
          value={formatDistance(week?.distanceMeters)}
          testId="week-distance"
        />
        <Stat
          label="Work"
          value={formatKilojoules(week?.energyKilojoules)}
          testId="week-work"
        />
        <Stat
          label="Compliance 28D"
          value={formatPercent(recent.compliancePercent)}
          testId="week-compliance"
        />
        <Stat
          label="4-week avg"
          value={
            recent.averageTss === null
              ? '—'
              : `${formatWhole(recent.averageTss)} TSS`
          }
          testId="week-average"
        />
      </dl>
    </>
  );
}

const LOAD_CHECK_LABEL = 'Next week load check';

const SUPPRESSED_COPY: Record<PlanMyPeakLoadCheckSuppressedReason, string> = {
  insufficient_history:
    'Not enough recent history yet. Sync three weeks of activities to start tracking whether next week is a sensible step.',
  no_planned_next_week:
    "No planned workouts next week. Schedule next week's plan to see how it stacks up against recent training.",
  other:
    'We need a little more data to score this week. Check back after the next sync.',
};

/** The score tile's tone: red below 50, amber from 50 to 74, green from 75. */
function loadScoreToneClass(score: number): string {
  if (score < 50) {
    return 'bg-[#fee2e2] text-[#7f1d1d]';
  }
  if (score < 75) {
    return 'bg-[#fef3c7] text-[#92400e]';
  }
  return 'bg-[#dcfce7] text-[#166534]';
}

function LoadCheckBody({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakAthleteLoadCheck>;
}): ReactElement {
  if (section.status === 'loading') {
    return (
      <div>
        <p className={MONO_LABEL_CLASS}>{LOAD_CHECK_LABEL}</p>
        <p className={`mt-1 ${QUIET_CLASS}`}>Checking next week's load…</p>
      </div>
    );
  }
  if (section.status === 'not_served') {
    return (
      <div>
        <p className={MONO_LABEL_CLASS}>{LOAD_CHECK_LABEL}</p>
        <p className={`mt-1 ${QUIET_CLASS}`}>
          {ATHLETE_PANEL_STRINGS.NOT_SERVED}
        </p>
      </div>
    );
  }
  if (section.status === 'error') {
    return (
      <div>
        <p className={MONO_LABEL_CLASS}>{LOAD_CHECK_LABEL}</p>
        <p role="alert" className={`mt-1 ${ERROR_CLASS}`}>
          Could not check next week's load. Try again in a moment.
        </p>
        <button
          type="button"
          onClick={section.retry}
          className={RETRY_BUTTON_CLASS}
        >
          Retry load check
        </button>
      </div>
    );
  }
  if (!section.data.available) {
    return (
      <div>
        <p className={MONO_LABEL_CLASS}>{LOAD_CHECK_LABEL}</p>
        <p className="mt-1 text-sm text-[#1b2540]">
          {SUPPRESSED_COPY[section.data.reason]}
        </p>
      </div>
    );
  }

  const score = formatWhole(section.data.score);
  return (
    <>
      <div
        role="img"
        aria-label={`Load progression ${score} out of 100`}
        data-testid="load-score"
        className={`grid h-14 w-14 shrink-0 place-content-center rounded-xl text-center leading-none ${loadScoreToneClass(section.data.score)}`}
      >
        <span className="text-[22px] font-bold">{score}</span>
        <span className="mt-1 text-[11px]">/ 100</span>
      </div>
      <div>
        <p className={MONO_LABEL_CLASS}>{LOAD_CHECK_LABEL}</p>
        {section.data.headline && (
          <p className="mt-1 text-sm text-[#1b2540]">{section.data.headline}</p>
        )}
      </div>
    </>
  );
}

/** Next week's planned load against recent training, in a recessed panel. */
function LoadCheckPanel({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakAthleteLoadCheck>;
}): ReactElement {
  return (
    <div
      data-testid="load-check"
      className="mt-[18px] flex items-start gap-3 rounded-xl bg-white p-3.5"
    >
      <LoadCheckBody section={section} />
    </div>
  );
}

/** The current week against its plan, with recent load figures. */
export function ThisWeekCard({
  section,
  loadCheck,
}: {
  section: AthletePanelSection<PlanMyPeakAthleteWeeks>;
  /** Null when the coach has hidden the load check. */
  loadCheck: AthletePanelSection<PlanMyPeakAthleteLoadCheck> | null;
}): ReactElement {
  const current =
    section.status === 'ready'
      ? section.data.weeks[section.data.weeks.length - 1]
      : undefined;
  return (
    <section
      aria-label="This week"
      aria-busy={section.status === 'loading'}
      data-testid="card-this-week"
      className={`${CARD_CLASS} @container mt-3`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#1b2540]">
          This week
        </h2>
        {current && (
          <span className="text-[12.5px] text-[#4b5563]">
            {weekRangeLabel(current.isoWeek)}
          </span>
        )}
      </div>
      {section.status === 'loading' ? (
        <p className={QUIET_CLASS}>Loading this week…</p>
      ) : section.status === 'not_served' ? (
        <p className={QUIET_CLASS}>{ATHLETE_PANEL_STRINGS.NOT_SERVED}</p>
      ) : section.status === 'error' ? (
        <div>
          <p role="alert" className={ERROR_CLASS}>
            Could not load this week's training. Try again in a moment.
          </p>
          <button
            type="button"
            onClick={section.retry}
            className={RETRY_BUTTON_CLASS}
          >
            Retry this week
          </button>
        </div>
      ) : (
        <WeekBody data={section.data} />
      )}
      {section.status === 'ready' && loadCheck && (
        <LoadCheckPanel section={loadCheck} />
      )}
    </section>
  );
}
