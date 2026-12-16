import type { ReactElement } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type { PlanMyPeakAthleteWeeks } from '@/schemas/planMyPeakAthlete.schema';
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

/** Two lines in the narrow panel: label and values, then bar and percent. */
function ProgressRowView({ row }: { row: ProgressRow }): ReactElement {
  const format = ROW_FORMAT[row.key];
  return (
    <div
      data-testid={`progress-${row.key}`}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5"
    >
      <span className={MONO_LABEL_CLASS}>{ROW_LABEL[row.key]}</span>
      <span className="whitespace-nowrap text-right">
        <b className="text-xl font-bold text-[#1b2540]">{format(row.actual)}</b>
        <span className="ml-1 text-[13px] text-[#4b5563]">
          / {format(row.planned)}
        </span>
      </span>
      <ProgressBar percent={row.percent} />
      <span className="w-[52px] text-right font-mono text-xs font-medium text-[#1b2540]">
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
      <dl className="mt-5 grid grid-cols-2 gap-x-3 gap-y-3.5 border-t border-[#d6dbe4] pt-4">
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

/** The current week against its plan, with recent load figures. */
export function ThisWeekCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakAthleteWeeks>;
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
      className={`${CARD_CLASS} mt-3`}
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
    </section>
  );
}
