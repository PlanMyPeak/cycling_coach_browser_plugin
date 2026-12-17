import { useState, type PointerEvent, type ReactElement } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type { PlanMyPeakActivityEfforts } from '@/schemas/planMyPeakActivity.schema';
import { Card, SectionBody } from '@/sidepanel/activityCardParts';
import { CAPTION_CLASS } from '@/sidepanel/cardStyles';
import {
  formatEffortDuration,
  formatSignedPercent,
  formatSignedWhole,
  formatUnsignedPercent,
  formatUpTo,
  formatWhole,
} from '@/sidepanel/format';
import {
  REPEAT_METRICS_MAX_SHOWN,
  availableRepeatMetrics,
  defaultRepeatMetricKeys,
  groupRepeatsInRide,
  repeatAxisTicks,
  repeatMetricRow,
  repeatTakeaway,
  type RepeatGroup,
  type RepeatMetric,
  type RepeatMetricKey,
  type RepeatMetricRow,
  type RepeatTone,
} from '@/utils/activityPanelModel';

/**
 * The repeats of one effort within the ride, drawn as PlanMyPeak draws them:
 * one row per metric, each line scaled to its own range, with the first and
 * last repeat and the change between them written out.
 */

const TONE_CLASS: Record<RepeatTone, string> = {
  good: 'text-[#22c55e]',
  watch: 'text-[#fbbf24]',
  bad: 'text-[#b91c1c]',
  muted: 'text-[#4b5563]',
};

// Each line is drawn on a fixed plot and stretched to its column.
const PLOT_W = 100;
const PLOT_H = 28;
const END_GAP = 4;
const PLOT_TOP = 4;
const PLOT_BOTTOM = 24;

// The header and every metric share these columns. A narrow panel puts the
// line under its row; from 560px the four columns sit side by side.
const METRIC_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 @min-[560px]:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_5.5rem_5.5rem]';
const HEAD_CELL =
  'font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#4b5563]';

function groupLabel(group: RepeatGroup): string {
  return `${group.efforts.length} × ${formatEffortDuration(group.durationSeconds)} · Zone ${formatWhole(group.zonePosition)}`;
}

function bare(metric: RepeatMetric, value: number | null): string {
  return metric.format === 'whole'
    ? formatWhole(value)
    : formatUpTo(value, metric.format === 'upToTwo' ? 2 : 1);
}

function changeText(row: RepeatMetricRow): string {
  if (row.changePct === null) {
    return '—';
  }
  return row.metric.showsDelta
    ? `${formatSignedWhole(row.delta)} · ${formatUnsignedPercent(row.changePct)}`
    : formatSignedPercent(row.changePct);
}

function repX(index: number, count: number): number {
  return count < 2
    ? PLOT_W / 2
    : END_GAP + (index / (count - 1)) * (PLOT_W - 2 * END_GAP);
}

function valueY(value: number, low: number, high: number): number {
  return high === low
    ? (PLOT_TOP + PLOT_BOTTOM) / 2
    : PLOT_BOTTOM - ((value - low) / (high - low)) * (PLOT_BOTTOM - PLOT_TOP);
}

/**
 * A dot that stays round however the sparkline is stretched: a line of no
 * length with a round cap, its width counted in screen pixels.
 */
function Dot({
  x,
  y,
  size,
  color,
  testId,
}: {
  x: number;
  y: number;
  size: number;
  color: string;
  testId?: string;
}): ReactElement {
  return (
    <line
      data-testid={testId}
      x1={x}
      x2={x}
      y1={y}
      y2={y}
      stroke={color}
      strokeWidth={size}
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
  );
}

function Sparkline({
  row,
  ticks,
  hovered,
  onHover,
}: {
  row: RepeatMetricRow;
  ticks: readonly number[];
  hovered: number | null;
  onHover: (index: number | null) => void;
}): ReactElement {
  const { metric, values, low, high } = row;
  const key = metric.key;
  const count = values.length;
  const placed = values.flatMap((value, index) =>
    value === null || low === null || high === null
      ? []
      : [{ index, x: repX(index, count), y: valueY(value, low, high) }]
  );
  const at = (index: number): (typeof placed)[number] | undefined =>
    placed.find((point) => point.index === index);
  const first = at(0);
  const last = at(count - 1);
  const lowest = placed.find((point) => values[point.index] === low);
  const highest = placed.find((point) => values[point.index] === high);
  const hoveredPoint = hovered === null ? undefined : at(hovered);

  const onMove = (event: PointerEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0 || count < 2) {
      return;
    }
    const share = (event.clientX - box.left) / box.width;
    const inPlot = (share * PLOT_W - END_GAP) / (PLOT_W - 2 * END_GAP);
    onHover(Math.min(count - 1, Math.max(0, Math.round(inPlot * (count - 1)))));
  };

  return (
    <svg
      aria-hidden="true"
      data-testid={`effort-metric-${key}-sparkline`}
      viewBox={`0 0 ${PLOT_W} ${PLOT_H}`}
      preserveAspectRatio="none"
      onPointerMove={onMove}
      onPointerLeave={() => onHover(null)}
      className="col-span-3 row-start-2 mt-1 h-7 w-full overflow-visible @min-[560px]:col-span-1 @min-[560px]:row-start-auto @min-[560px]:mt-0"
    >
      {ticks.map((tick) => (
        <line
          key={tick}
          x1={repX(tick - 1, count)}
          x2={repX(tick - 1, count)}
          y1={0}
          y2={PLOT_H}
          stroke="#dfe4ed"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {hovered !== null && (
        <line
          x1={repX(hovered, count)}
          x2={repX(hovered, count)}
          y1={0}
          y2={PLOT_H}
          stroke="#9ca3af"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {placed.length > 1 && (
        <polyline
          data-testid={`effort-metric-${key}-line`}
          points={placed
            .map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`)
            .join(' ')}
          fill="none"
          stroke={metric.color}
          strokeWidth={1.75}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {lowest && (
        <Dot
          {...lowest}
          size={5}
          color={metric.color}
          testId={`effort-metric-${key}-low`}
        />
      )}
      {highest && (
        <Dot
          {...highest}
          size={5}
          color={metric.color}
          testId={`effort-metric-${key}-high`}
        />
      )}
      {/* A ring for rep 1 (white inside the coloured dot), a solid dot for the last rep. */}
      {first && (
        <>
          <Dot
            {...first}
            size={8}
            color={metric.color}
            testId={`effort-metric-${key}-first`}
          />
          <Dot {...first} size={4} color="#ffffff" />
        </>
      )}
      {last && (
        <Dot
          {...last}
          size={8}
          color={metric.color}
          testId={`effort-metric-${key}-last`}
        />
      )}
      {hoveredPoint && <Dot {...hoveredPoint} size={9} color={metric.color} />}
    </svg>
  );
}

function MetricRow({
  row,
  ticks,
  hovered,
  onHover,
}: {
  row: RepeatMetricRow;
  ticks: readonly number[];
  hovered: number | null;
  onHover: (index: number | null) => void;
}): ReactElement {
  const { metric } = row;
  const key = metric.key;
  return (
    <div
      role="group"
      aria-label={metric.label}
      data-testid={`effort-metric-${key}`}
      className={`${METRIC_GRID} items-center border-t border-[#e8ecf3] py-2 first:border-t-0`}
    >
      <div className="flex min-w-0 items-start gap-2">
        <span
          aria-hidden="true"
          className="mt-1 h-3 w-1 shrink-0 rounded-full"
          style={{ backgroundColor: metric.color }}
        />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-[#1b2540]">
            {metric.label}
            <span className="ml-1 font-mono text-[11px] font-normal text-[#4b5563]">
              ({metric.unit})
            </span>
          </span>
          <span
            data-testid={`effort-metric-${key}-range`}
            className="block truncate font-mono text-[10.5px] text-[#4b5563]"
          >
            {bare(metric, row.low)}-{bare(metric, row.high)}
          </span>
        </span>
      </div>

      <Sparkline row={row} ticks={ticks} hovered={hovered} onHover={onHover} />

      <span
        data-testid={`effort-metric-${key}-values`}
        className="whitespace-nowrap text-sm tabular-nums text-[#1b2540] @min-[560px]:text-right"
      >
        <span className="text-[#4b5563]">{bare(metric, row.first)} →</span>{' '}
        {bare(metric, row.last)}
      </span>
      <span
        data-testid={`effort-metric-${key}-change`}
        data-tone={row.tone}
        className={`whitespace-nowrap text-right text-sm font-semibold tabular-nums ${TONE_CLASS[row.tone]}`}
      >
        {changeText(row)}
      </span>
    </div>
  );
}

function InfoIcon(): ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
    >
      <circle cx="10" cy="10" r="7.5" />
      <path d="M10 9v5M10 6.2v.1" strokeLinecap="round" />
    </svg>
  );
}

function Takeaway({ group }: { group: RepeatGroup }): ReactElement | null {
  const takeaway = repeatTakeaway(group);
  if (!takeaway) {
    return null;
  }
  return (
    <div
      data-testid="efforts-takeaway"
      className="mt-3 flex gap-2 rounded-lg border border-[#fcd34d] bg-[#fffbeb] p-3 text-sm text-[#1b2540]"
    >
      <InfoIcon />
      <p>
        Heart rate went from {formatWhole(takeaway.firstHrBpm)} to{' '}
        {formatWhole(takeaway.lastHrBpm)} bpm across the repeats at{' '}
        {formatWhole(takeaway.meanPowerW)} W on average
        {takeaway.efficiencyChangePct !== null &&
          `, and efficiency changed ${formatSignedPercent(takeaway.efficiencyChangePct)}`}
        .
      </p>
    </div>
  );
}

function RepeatTable({
  group,
  metrics,
}: {
  group: RepeatGroup;
  metrics: readonly RepeatMetric[];
}): ReactElement {
  return (
    <div className="mt-2 overflow-x-auto">
      <table
        data-testid="repeat-table"
        className="w-full text-left text-xs tabular-nums text-[#1b2540]"
      >
        <caption className="sr-only">
          Each repeat&apos;s measurements, in ride order
        </caption>
        <thead className={CAPTION_CLASS}>
          <tr>
            <th className="py-1 pr-2 font-medium">Rep</th>
            <th className="py-1 pr-2 font-medium">Starts at</th>
            <th className="py-1 pr-2 font-medium">Duration</th>
            {metrics.map((metric) => (
              <th key={metric.key} className="py-1 pr-2 text-right font-medium">
                {metric.label} ({metric.unit})
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {group.efforts.map((effort, index) => (
            <tr key={effort.id} className="border-t border-[#dfe4ed]">
              <td className="py-1 pr-2">{index + 1}</td>
              <td className="py-1 pr-2">
                {formatEffortDuration(effort.startSeconds)}
              </td>
              <td className="py-1 pr-2">
                {formatEffortDuration(effort.movingSeconds)}
              </td>
              {metrics.map((metric) => (
                <td key={metric.key} className="py-1 pr-2 text-right">
                  {bare(metric, effort[metric.field] as number | null)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RepeatGroupView({ group }: { group: RepeatGroup }): ReactElement {
  // Null until the coach chooses: the defaults for this group.
  const [chosen, setChosen] = useState<RepeatMetricKey[] | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);

  const offered = availableRepeatMetrics(group);
  const keys = chosen ?? defaultRepeatMetricKeys(group);
  const shown = offered.filter((metric) => keys.includes(metric.key));
  const rows = shown.map((metric) => repeatMetricRow(group, metric));
  const count = group.efforts.length;
  const ticks = repeatAxisTicks(count);
  const hoveredEffort = hovered === null ? null : group.efforts[hovered];

  const toggle = (key: RepeatMetricKey): void => {
    const isOn = keys.includes(key);
    // One metric always stays, and no more than the most that fit.
    if (isOn ? keys.length === 1 : keys.length >= REPEAT_METRICS_MAX_SHOWN) {
      return;
    }
    setChosen(isOn ? keys.filter((entry) => entry !== key) : [...keys, key]);
  };

  return (
    <div>
      <Takeaway group={group} />

      <div className="mt-3 rounded-xl border border-[#d6dbe4] bg-white px-3 py-1">
        <div
          aria-hidden="true"
          className={`${METRIC_GRID} hidden items-end border-b border-[#e8ecf3] py-2 @min-[560px]:grid`}
        >
          <span className={HEAD_CELL}>Metric · range</span>
          <span className={`relative block h-3 ${HEAD_CELL}`}>
            {ticks.map((tick, index) => (
              <span
                key={tick}
                className={`absolute ${index === 0 ? '' : '-translate-x-1/2'} whitespace-nowrap`}
                style={{
                  left: `${index === 0 ? 0 : (repX(tick - 1, count) / PLOT_W) * 100}%`,
                }}
              >
                {tick === 1 ? 'Rep 1' : tick}
              </span>
            ))}
          </span>
          <span className={`text-right ${HEAD_CELL}`}>Rep 1 → {count}</span>
          <span className={`text-right ${HEAD_CELL}`}>Change</span>
        </div>

        <div className="relative">
          <div
            role="group"
            aria-label={`Each measurement across ${count} repeats, one row per metric`}
          >
            {rows.map((row) => (
              <MetricRow
                key={row.metric.key}
                row={row}
                ticks={ticks}
                hovered={hovered}
                onHover={setHovered}
              />
            ))}
          </div>
          {hoveredEffort && hovered !== null && (
            <div
              role="status"
              data-testid="effort-readout"
              className={`pointer-events-none absolute top-full z-10 mt-1 min-w-48 rounded-lg border border-[#d6dbe4] bg-white p-3 text-sm shadow-lg ${
                hovered < count / 2 ? 'left-0' : 'right-0'
              }`}
            >
              <p className="font-semibold text-[#1b2540]">
                Rep {hovered + 1} · starts at{' '}
                {formatEffortDuration(hoveredEffort.startSeconds)} ·{' '}
                {formatEffortDuration(hoveredEffort.movingSeconds)}
              </p>
              <dl className="mt-2 space-y-1">
                {rows.map((row) => (
                  <div
                    key={row.metric.key}
                    className="flex items-center justify-between gap-4"
                  >
                    <dt className="flex items-center gap-1.5 text-[#4b5563]">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-1 rounded-full"
                        style={{ backgroundColor: row.metric.color }}
                      />
                      {row.metric.label}
                    </dt>
                    <dd className="tabular-nums text-[#1b2540]">
                      {row.values[hovered] === null
                        ? '—'
                        : `${bare(row.metric, row.values[hovered])} ${row.metric.unit}`}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8ecf3] py-2">
          <p className="text-[11px] text-[#4b5563]">
            ○ first rep · ● last rep · small dots = lowest and highest · hover
            to read a rep
          </p>
          <button
            type="button"
            aria-expanded={pickerOpen}
            onClick={() => setPickerOpen((open) => !open)}
            className="rounded-md border border-[#d6dbe4] bg-white px-2 py-1 text-xs font-medium text-[#1b2540] hover:bg-[#eef1f7]"
          >
            Metrics ({shown.length} of {offered.length})
          </button>
        </div>

        {pickerOpen && (
          <fieldset
            data-testid="repeat-metric-picker"
            className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#e8ecf3] py-2"
          >
            <legend className="sr-only">Metrics shown</legend>
            {offered.map((metric) => {
              const isOn = keys.includes(metric.key);
              const locked = isOn
                ? keys.length === 1
                : keys.length >= REPEAT_METRICS_MAX_SHOWN;
              return (
                <label
                  key={metric.key}
                  className="flex items-center gap-1.5 text-xs text-[#1b2540]"
                >
                  <input
                    type="checkbox"
                    checked={isOn}
                    disabled={locked}
                    onChange={() => toggle(metric.key)}
                  />
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-1 rounded-full"
                    style={{ backgroundColor: metric.color }}
                  />
                  {metric.label}
                </label>
              );
            })}
          </fieldset>
        )}
      </div>

      <div className="mt-2 flex justify-end">
        <button
          type="button"
          aria-expanded={tableOpen}
          onClick={() => setTableOpen((open) => !open)}
          className="text-xs font-medium text-[#1b2540] underline underline-offset-2"
        >
          {tableOpen ? 'Hide table' : 'Show table'}
        </button>
      </div>
      {tableOpen && <RepeatTable group={group} metrics={shown} />}
    </div>
  );
}

export function SimilarEffortsCard({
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
  const index = groups ? Math.min(selected, groups.length - 1) : 0;
  const group = groups?.[index];

  return (
    <Card
      testId="card-similar-efforts"
      title="Similar efforts"
      icon="compare"
      aside={
        groups && (
          <div
            role="group"
            aria-label="Repeated efforts"
            className="inline-flex flex-wrap overflow-hidden rounded-md border border-[#d6dbe4] bg-white"
          >
            {groups.map((entry, entryIndex) =>
              groups.length === 1 ? (
                <span
                  key="only"
                  className="px-2 py-1 text-xs font-medium text-[#1b2540]"
                >
                  {groupLabel(entry)}
                </span>
              ) : (
                <button
                  key={`${entry.zonePosition}-${entry.durationSeconds}`}
                  type="button"
                  aria-pressed={entryIndex === index}
                  onClick={() => setSelected(entryIndex)}
                  className={`px-2 py-1 text-xs font-medium ${
                    entryIndex === index
                      ? 'bg-[#1b2540] text-white'
                      : 'text-[#1b2540] hover:bg-[#eef1f7]'
                  }`}
                >
                  {groupLabel(entry)}
                </button>
              )
            )}
          </div>
        )
      }
    >
      <SectionBody section={section} what="The efforts of this ride">
        {() => (
          <div>
            <p className="text-sm text-[#4b5563]">
              Repeats of the same effort in this ride · same zone, duration
              within 10% · each line scaled to its own range
            </p>
            {/* Keyed by group: another group starts again from its own defaults. */}
            {group && <RepeatGroupView key={index} group={group} />}
          </div>
        )}
      </SectionBody>
    </Card>
  );
}
