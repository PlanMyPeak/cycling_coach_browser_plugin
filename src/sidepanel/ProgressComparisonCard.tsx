import { useState, type ReactElement } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type {
  ComparedRide,
  PlanMyPeakActivityComparison,
} from '@/schemas/planMyPeakActivity.schema';
import { Card, SectionBody } from '@/sidepanel/activityCardParts';
import { ActivityIcon, type ActivityIconName } from '@/sidepanel/activityIcons';
import {
  formatBpm,
  formatDay,
  formatDuration,
  formatUpTo,
  formatWatts,
  formatWhole,
  formatWeekday,
} from '@/sidepanel/format';
import {
  COMPARISON_VERDICT_LABEL,
  comparisonDescription,
  comparisonKpis,
  decouplingCellTone,
  type ComparisonKpi,
  type ComparisonTone,
} from '@/utils/activityPanelModel';

/**
 * Progress comparison, laid out and worded as on PlanMyPeak's activity
 * review: the verdict beside the headline numbers, the trend across the
 * rides, the written read-out, then each ride. Read-only: no regenerate.
 */

const TONE_TEXT: Record<ComparisonTone, string> = {
  better: 'text-[#22c55e]',
  worse: 'text-[#fbbf24]',
  neutral: 'text-[#4b5563]',
};
const TONE_FILL: Record<ComparisonTone, string> = {
  better: '#22c55e',
  worse: '#fbbf24',
  neutral: '#4b5563',
};
const EYEBROW =
  'font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4b5563]';
const DIVIDED = 'border-t border-[#d6dbe4] pt-6';

// ── Verdict ─────────────────────────────────────────────────────────────────

const VERDICT_LOOK: Record<
  'improved' | 'flat' | 'regressed',
  { icon: ActivityIconName; accent: string; tile: string }
> = {
  improved: {
    icon: 'trendUp',
    accent: 'text-[#22c55e]',
    tile: 'bg-[#22c55e26]',
  },
  flat: { icon: 'trendFlat', accent: 'text-[#4b5563]', tile: 'bg-[#dfe4ed]' },
  regressed: {
    icon: 'trendDown',
    accent: 'text-[#fbbf24]',
    tile: 'bg-[#f5a52426]',
  },
};

function VerdictPanel({
  comparison,
  earlierCount,
}: {
  comparison: PlanMyPeakActivityComparison;
  earlierCount: number;
}): ReactElement {
  const { verdict } = comparison;
  if (verdict === null) {
    return (
      <div
        data-testid="comparison-verdict-pending"
        className="flex flex-col gap-2 rounded-lg bg-[#e8ecf3] p-5"
      >
        <p className={EYEBROW}>Verdict</p>
        <p className="text-sm text-[#4b5563]">
          The written read isn&apos;t available for this ride yet. The numbers
          below are measured from the rides themselves.
        </p>
      </div>
    );
  }
  const look = VERDICT_LOOK[verdict.direction];
  return (
    <div
      data-testid="comparison-verdict"
      className="flex flex-col gap-3 rounded-lg bg-[#e8ecf3] p-5"
    >
      <p className={EYEBROW}>Verdict</p>
      <div className="flex items-center gap-3">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${look.tile}`}
        >
          <ActivityIcon name={look.icon} className={`h-6 w-6 ${look.accent}`} />
        </span>
        <span className={`text-xl font-bold leading-tight ${look.accent}`}>
          {COMPARISON_VERDICT_LABEL[verdict.direction]}
        </span>
      </div>
      <p className="break-words text-sm text-[#4b5563]">
        {verdict.trainingPeaksNote
          ? `Sent to TrainingPeaks: “${verdict.trainingPeaksNote}”`
          : `Measured against ${earlierCount} earlier ${earlierCount === 1 ? 'repeat' : 'repeats'} of this session.`}
      </p>
    </div>
  );
}

// ── Headline numbers ────────────────────────────────────────────────────────

/** Decoupling as PlanMyPeak writes it here: at most one decimal, `6%`, `3.2%`. */
function decouplingText(value: number | null): string {
  return value === null ? '—' : `${formatUpTo(value, 1)}%`;
}

/**
 * The change against the baseline: a true minus, no sign when it rounds
 * away, and decoupling in percentage points.
 */
function kpiDeltaText(kpi: ComparisonKpi, delta: number): string {
  const decoupling = kpi.key === 'decoupling';
  const magnitude = decoupling
    ? formatUpTo(Math.abs(delta), 1)
    : formatWhole(Math.abs(delta));
  const unit = decoupling ? 'pt' : '';
  if (Number(magnitude.replace(/,/g, '')) === 0) {
    return `${magnitude}${unit}`;
  }
  return `${delta > 0 ? '+' : '−'}${magnitude}${unit}`;
}

function kpiText(kpi: ComparisonKpi, value: number | null): string {
  return kpi.key === 'decoupling'
    ? decouplingText(value)
    : kpi.key === 'avgHr'
      ? formatBpm(value)
      : formatWatts(value);
}

function KpiTile({ kpi }: { kpi: ComparisonKpi }): ReactElement {
  const delta = kpi.delta === null ? null : kpiDeltaText(kpi, kpi.delta);
  return (
    <div data-testid={`comparison-kpi-${kpi.key}`}>
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#4b5563]">
        {kpi.label}
      </p>
      <p className="mt-2.5 flex items-baseline gap-2 whitespace-nowrap">
        <span className="text-2xl font-bold leading-none tabular-nums text-[#1b2540]">
          {kpiText(kpi, kpi.value)}
        </span>
        {delta !== null && (
          <span className={`text-sm font-semibold ${TONE_TEXT[kpi.tone]}`}>
            {delta}
          </span>
        )}
      </p>
      <p className="mt-1.5 text-xs text-[#4b5563]">
        {kpi.baseline === null
          ? 'No earlier ride recorded it'
          : `vs ${kpiText(kpi, kpi.baseline)} avg`}
      </p>
      {kpi.delta !== null && (
        <svg
          aria-hidden="true"
          className="mt-3 h-1 w-full"
          viewBox="0 0 100 4"
          preserveAspectRatio="none"
        >
          <rect x={0} y={0} width={100} height={4} rx={2} fill="#e8ecf3" />
          <rect
            x={0}
            y={0}
            width={kpi.barPct}
            height={4}
            rx={2}
            fill={TONE_FILL[kpi.tone]}
          />
        </svg>
      )}
    </div>
  );
}

// ── Trend across the rides ──────────────────────────────────────────────────

interface TrendSeries {
  key: string;
  label: string;
  color: string;
  read: (ride: ComparedRide) => number | null;
  text: (value: number | null) => string;
}

const TREND_SERIES: readonly TrendSeries[] = [
  {
    key: 'avgPower',
    label: 'Avg power',
    color: '#38bdf8',
    read: (ride) => ride.avgPowerWatts,
    text: formatWatts,
  },
  {
    key: 'normalizedPower',
    label: 'Normalised power',
    color: '#ec4899',
    read: (ride) => ride.normalizedPowerWatts,
    text: formatWatts,
  },
  {
    key: 'avgHr',
    label: 'Avg HR',
    color: '#f59e0b',
    read: (ride) => ride.avgHeartRateBpm,
    text: formatBpm,
  },
  {
    key: 'decoupling',
    label: 'Decoupling',
    color: '#22c55e',
    read: (ride) => ride.aerobicDecouplingPct,
    text: decouplingText,
  },
  {
    key: 'tss',
    label: 'TSS',
    color: '#a78bfa',
    read: (ride) => ride.tss,
    text: formatWhole,
  },
];
const TREND_DEFAULT_KEYS = ['normalizedPower', 'avgHr'];

// The plot's own coordinates; it stretches to the card's width.
const TREND_W = 100;
const TREND_H = 60;
const TREND_TOP = 6;
const TREND_BOTTOM = 54;
const TREND_GAP = 4;

function trendX(index: number, count: number): number {
  return count < 2
    ? TREND_W / 2
    : TREND_GAP + (index / (count - 1)) * (TREND_W - 2 * TREND_GAP);
}

function TrendChart({
  rides,
}: {
  rides: readonly ComparedRide[];
}): ReactElement {
  const offered = TREND_SERIES.filter((series) =>
    rides.some((ride) => series.read(ride) !== null)
  );
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const keys =
    chosen ??
    TREND_DEFAULT_KEYS.filter((key) =>
      offered.some((entry) => entry.key === key)
    );
  const shown = offered.filter((series) => keys.includes(series.key));
  const count = rides.length;
  const earlier = count - 1;

  const toggle = (key: string): void => {
    const isOn = keys.includes(key);
    if (isOn && keys.length === 1) {
      return;
    }
    setChosen(isOn ? keys.filter((entry) => entry !== key) : [...keys, key]);
  };

  return (
    <div data-testid="comparison-trend">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[#1b2540]">
          Across the last {count} {count === 1 ? 'repeat' : 'repeats'}
        </h3>
        <button
          type="button"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((open) => !open)}
          className="rounded-md border border-[#d6dbe4] bg-white px-2 py-1 text-xs font-medium text-[#1b2540] hover:bg-[#eef1f7]"
        >
          Metrics ({shown.length} of {offered.length})
        </button>
      </div>
      {shown.length > 1 && (
        <p className="mt-1 text-xs text-[#4b5563]">
          Ranges differ — each line is scaled to its own range.
        </p>
      )}

      {pickerOpen && (
        <fieldset className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
          <legend className="sr-only">Metrics to chart</legend>
          {offered.map((series) => (
            <label
              key={series.key}
              className="flex items-center gap-1.5 text-xs text-[#1b2540]"
            >
              <input
                type="checkbox"
                checked={keys.includes(series.key)}
                disabled={keys.includes(series.key) && keys.length === 1}
                onChange={() => toggle(series.key)}
              />
              <span
                aria-hidden="true"
                className="h-2.5 w-1 rounded-full"
                style={{ backgroundColor: series.color }}
              />
              {series.label}
            </label>
          ))}
        </fieldset>
      )}

      <svg
        role="img"
        aria-label={`Trend across ${count} ${count === 1 ? 'repeat' : 'repeats'} of this session`}
        viewBox={`0 0 ${TREND_W} ${TREND_H}`}
        preserveAspectRatio="none"
        className="mt-3 h-36 w-full overflow-visible"
      >
        {shown.map((series) => {
          const values = rides.map(series.read);
          const present = values.filter(
            (value): value is number => value !== null
          );
          const low = Math.min(...present);
          const high = Math.max(...present);
          const y = (value: number): number =>
            high === low
              ? (TREND_TOP + TREND_BOTTOM) / 2
              : TREND_BOTTOM -
                ((value - low) / (high - low)) * (TREND_BOTTOM - TREND_TOP);
          const points = values.flatMap((value, index) =>
            value === null
              ? []
              : [{ x: trendX(index, count), y: y(value), index }]
          );
          const earlierValues = values
            .slice(0, -1)
            .filter((value): value is number => value !== null);
          const average =
            earlierValues.length > 0
              ? earlierValues.reduce((sum, value) => sum + value, 0) /
                earlierValues.length
              : null;
          return (
            <g key={series.key} data-testid={`comparison-trend-${series.key}`}>
              {shown.length === 1 && average !== null && (
                <line
                  x1={0}
                  x2={TREND_W}
                  y1={y(average)}
                  y2={y(average)}
                  stroke={series.color}
                  strokeOpacity={0.6}
                  strokeDasharray="4 3"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {points.length > 1 && (
                <polyline
                  points={points
                    .map(
                      (point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`
                    )
                    .join(' ')}
                  fill="none"
                  stroke={series.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {points.map((point) => (
                <line
                  key={point.index}
                  x1={point.x}
                  x2={point.x}
                  y1={point.y}
                  y2={point.y}
                  stroke={series.color}
                  strokeWidth={point.index === count - 1 ? 9 : 5}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          );
        })}
      </svg>
      <div className="relative mt-1 h-4 text-[10px] tabular-nums text-[#4b5563]">
        {rides.map((ride, index) =>
          index === 0 || index === count - 1 || count <= 5 ? (
            <span
              key={ride.activityId}
              className={`absolute whitespace-nowrap ${
                index === 0
                  ? ''
                  : index === count - 1
                    ? '-translate-x-full'
                    : '-translate-x-1/2'
              } ${index === count - 1 ? 'font-semibold text-[#1b2540]' : ''}`}
              style={{ left: `${(trendX(index, count) / TREND_W) * 100}%` }}
            >
              {formatWeekday(ride.workoutDate).replace(/^\S+ /, '')}
            </span>
          ) : null
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#4b5563]">
        {shown.map((series) => (
          <span key={series.key} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-1 rounded-full"
              style={{ backgroundColor: series.color }}
            />
            {series.label}
            <span className="font-semibold tabular-nums text-[#1b2540]">
              {series.text(series.read(rides[count - 1]))}
            </span>
          </span>
        ))}
        {shown.length === 1 && earlier > 0 && (
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-3 border-t border-dashed border-[#4b5563]"
            />
            {earlier}-ride avg
          </span>
        )}
      </div>
    </div>
  );
}

// ── Written read-out ────────────────────────────────────────────────────────

function ReadoutBox({
  title,
  items,
  shell,
  label,
  body,
}: {
  title: string;
  items: readonly string[];
  shell: string;
  label: string;
  body: string;
}): ReactElement | null {
  if (items.length === 0) {
    return null;
  }
  return (
    <section className={`rounded-lg p-5 ${shell}`}>
      <h4
        className={`font-mono text-[11px] font-semibold uppercase tracking-[0.12em] ${label}`}
      >
        {title}
      </h4>
      <ul className="mt-3.5 flex flex-col gap-3">
        {items.map((item, index) => (
          <li
            key={`${index}-${item}`}
            className={`break-words text-sm leading-relaxed ${body}`}
          >
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Each ride ───────────────────────────────────────────────────────────────

const HEAD_CELL =
  'px-3 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#4b5563]';
const NUMBER_CELL = 'px-3 py-3 text-right text-sm tabular-nums text-[#4b5563]';

function SessionTable({
  rides,
}: {
  rides: readonly ComparedRide[];
}): ReactElement {
  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-[#1b2540]">
        Session detail
      </h3>
      <div className="overflow-x-auto rounded-lg border border-[#d6dbe4] bg-white">
        <table className="w-full min-w-[32rem] border-collapse text-left">
          <caption className="sr-only">
            Metrics for each time this session was completed, most recent first
          </caption>
          <thead className="bg-[#e8ecf3]">
            <tr>
              <th scope="col" className={HEAD_CELL}>
                Date
              </th>
              <th scope="col" className={`${HEAD_CELL} text-right`}>
                Duration
              </th>
              <th scope="col" className={`${HEAD_CELL} text-right`}>
                Avg power
              </th>
              <th scope="col" className={`${HEAD_CELL} text-right`}>
                TSS
              </th>
              <th scope="col" className={`${HEAD_CELL} text-right`}>
                Avg HR
              </th>
              <th scope="col" className={`${HEAD_CELL} text-right`}>
                Decoupling
              </th>
            </tr>
          </thead>
          <tbody>
            {/* Most recent first, this ride on top. */}
            {[...rides].reverse().map((ride) => (
              <tr
                key={ride.activityId}
                data-testid={
                  ride.isAnchor
                    ? 'comparison-anchor-row'
                    : 'comparison-session-row'
                }
                className={`border-t border-[#d6dbe4]/60 ${ride.isAnchor ? 'bg-[#dfe4ed]' : ''}`}
              >
                <th scope="row" className="px-3 py-3 text-left font-normal">
                  <span className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`h-6 w-[3px] shrink-0 rounded-sm ${
                        ride.isAnchor ? 'bg-[#fbbf24]' : 'bg-[#d6dbe4]'
                      }`}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold tabular-nums text-[#1b2540]">
                        {formatDay(ride.workoutDate)}
                      </span>
                      {ride.label && (
                        <span className="block break-words text-xs text-[#4b5563]">
                          {ride.label}
                        </span>
                      )}
                      {ride.isAnchor && (
                        <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#fbbf24]">
                          This ride
                        </span>
                      )}
                    </span>
                  </span>
                </th>
                <td className={NUMBER_CELL}>
                  {formatDuration(ride.durationSeconds)}
                </td>
                <td className={NUMBER_CELL}>
                  {formatWatts(ride.avgPowerWatts)}
                </td>
                <td className={NUMBER_CELL}>{formatWhole(ride.tss)}</td>
                <td className={NUMBER_CELL}>
                  {formatBpm(ride.avgHeartRateBpm)}
                </td>
                <td
                  className={`${NUMBER_CELL} ${TONE_TEXT[decouplingCellTone(ride.aerobicDecouplingPct)]}`}
                >
                  {decouplingText(ride.aerobicDecouplingPct)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── The card ────────────────────────────────────────────────────────────────

const INELIGIBLE_TEXT =
  'This ride has no comparable earlier session yet — a comparison needs a structurally-identical ride from the previous 12 months with recorded power or heart rate.';

function ComparisonBody({
  comparison,
}: {
  comparison: PlanMyPeakActivityComparison;
}): ReactElement {
  const { sessions } = comparison;
  if (sessions.length === 0) {
    return (
      <p className="mt-4 text-sm text-[#4b5563]">
        {comparison.eligible
          ? 'No comparison has been generated for this ride yet. It is normally produced with the analysis.'
          : INELIGIBLE_TEXT}
      </p>
    );
  }
  const earlierCount = sessions.filter((session) => !session.isAnchor).length;
  const hasReadout =
    comparison.verdict !== null &&
    (comparison.narrative !== null ||
      comparison.strengths.length > 0 ||
      comparison.actionItems.length > 0);

  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-5 @2xl:grid-cols-[minmax(0,17rem)_1fr] @2xl:items-start @2xl:gap-8">
        <VerdictPanel comparison={comparison} earlierCount={earlierCount} />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-x-7 gap-y-6">
          {comparisonKpis(sessions).map((kpi) => (
            <KpiTile key={kpi.key} kpi={kpi} />
          ))}
        </div>
      </div>

      <div className={DIVIDED}>
        <div className="rounded-[10px] border border-[#d6dbe4] bg-white p-4">
          <TrendChart rides={sessions} />
        </div>
      </div>

      {hasReadout && (
        <div className={`${DIVIDED} space-y-5`}>
          {comparison.narrative && (
            <p
              data-testid="comparison-narrative"
              className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[#1b2540]"
            >
              {comparison.narrative}
            </p>
          )}
          <div className="grid gap-4 @2xl:grid-cols-2">
            <ReadoutBox
              title="What improved"
              items={comparison.strengths}
              shell="border border-[#d6dbe4] border-t-[3px] border-t-[#22c55e] bg-[#eef1f7]"
              label="text-[#22c55e]"
              body="text-[#1b2540]"
            />
            <ReadoutBox
              title="Next time"
              items={comparison.actionItems}
              shell="bg-[#1d4ed8]"
              label="text-[#eff6ff]/80"
              body="text-[#eff6ff]"
            />
          </div>
        </div>
      )}

      <div className={DIVIDED}>
        <SessionTable rides={sessions} />
        {comparison.droppedCount > 0 && (
          <p className="mt-2.5 text-xs text-[#4b5563]">
            {comparison.droppedCount} matching{' '}
            {comparison.droppedCount === 1 ? 'ride' : 'rides'} left out —
            outside the 12-month window, missing metrics, or beyond the session
            cap.
          </p>
        )}
      </div>
    </div>
  );
}

export function ProgressComparisonCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakActivityComparison> | null;
}): ReactElement {
  const sessions =
    section !== null && section.status === 'ready' ? section.data.sessions : [];
  return (
    <Card
      testId="card-activity-comparison"
      title="Progress comparison"
      icon="timeline"
    >
      <p className="mt-1 text-xs text-[#4b5563]">
        {comparisonDescription(sessions)}
      </p>
      {section === null ? (
        <p className="mt-4 text-sm text-[#4b5563]">{INELIGIBLE_TEXT}</p>
      ) : (
        <SectionBody section={section} what="The comparison">
          {(comparison) => <ComparisonBody comparison={comparison} />}
        </SectionBody>
      )}
    </Card>
  );
}
