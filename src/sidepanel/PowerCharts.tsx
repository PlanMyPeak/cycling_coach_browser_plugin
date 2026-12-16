import type { ReactElement } from 'react';

import { SERIES_STROKES } from '@/sidepanel/cardStyles';
import { formatEffortDuration, formatWhole } from '@/sidepanel/format';
import {
  durationAxis,
  powerAxis,
  type ChartAxis,
  type DailyPeakSeriesView,
} from '@/utils/athletePowerModel';

const GRID_STROKE = '#e8ecf3';
const AXIS_TEXT_CLASS = 'fill-[#4b5563] font-mono text-[10px]';
const FRAME_CLASS = 'rounded-xl border border-[#d6dbe4] bg-white p-2';

const percent = (share: number): string =>
  `${Math.round(share * 10000) / 100}%`;

/** How far down the plot a value sits, 0 (top) to 1 (bottom). */
function fromTop(axis: ChartAxis, watts: number): number {
  return 1 - (watts - axis.min) / (axis.max - axis.min);
}

/** The watts labels beside a plot, drawn at fixed size whatever its width. */
function WattsAxis({ axis }: { axis: ChartAxis }): ReactElement {
  return (
    <svg aria-hidden="true" className="h-full w-10 flex-none overflow-visible">
      {axis.ticks.map((tick) => (
        <text
          key={tick}
          x="100%"
          dx={-6}
          y={percent(fromTop(axis, tick))}
          textAnchor="end"
          dominantBaseline="middle"
          className={AXIS_TEXT_CLASS}
        >
          {formatWhole(tick)} W
        </text>
      ))}
    </svg>
  );
}

function GridLines({ axis }: { axis: ChartAxis }): ReactElement {
  return (
    <>
      {axis.ticks.map((tick) => (
        <line
          key={tick}
          x1="0%"
          x2="100%"
          y1={percent(fromTop(axis, tick))}
          y2={percent(fromTop(axis, tick))}
          stroke={GRID_STROKE}
          strokeWidth={1}
        />
      ))}
    </>
  );
}

/**
 * Each day's best as a dot, with a dashed straight-line trend per series.
 * Positions are shares of the plot, so the chart follows the panel's width
 * with its text and dots at a fixed size.
 */
export function DailyPeaksChart({
  series,
  dayCount,
  label,
  dateLabels,
}: {
  series: readonly DailyPeakSeriesView[];
  /** Days in the range. */
  dayCount: number;
  /** What the chart shows, for a screen reader. */
  label: string;
  /** Evenly spaced dates from the range's first day to its last. */
  dateLabels: readonly string[];
}): ReactElement {
  const axis = powerAxis(
    series.flatMap((entry) => [
      ...entry.points.map((point) => point.watts),
      ...(entry.trend ? [entry.trend.startWatts, entry.trend.endWatts] : []),
    ])
  );
  const lastIndex = Math.max(1, dayCount - 1);
  return (
    <figure className={FRAME_CLASS}>
      <div className="flex h-[200px] pb-1 pt-2">
        <WattsAxis axis={axis} />
        <svg
          role="img"
          aria-label={label}
          data-testid="daily-peaks-chart"
          className="h-full min-w-0 flex-1 overflow-visible"
        >
          <GridLines axis={axis} />
          {series.map((entry, index) => {
            const stroke = SERIES_STROKES[index % SERIES_STROKES.length];
            return (
              <g key={entry.series.key}>
                {entry.trend && (
                  <line
                    data-testid="daily-trend-line"
                    x1="0%"
                    x2="100%"
                    y1={percent(fromTop(axis, entry.trend.startWatts))}
                    y2={percent(fromTop(axis, entry.trend.endWatts))}
                    stroke={stroke}
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                  />
                )}
                {entry.points.map((point) => (
                  <circle
                    key={point.date}
                    data-testid="daily-dot"
                    cx={percent(point.dayIndex / lastIndex)}
                    cy={percent(fromTop(axis, point.watts))}
                    r={2.5}
                    fill={stroke}
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="ml-10 flex justify-between font-mono text-[10px] text-[#4b5563]">
        {dateLabels.map((text, index) => (
          <span
            key={text}
            className={
              index === 0 || index === dateLabels.length - 1
                ? ''
                : 'hidden @lg:inline'
            }
          >
            {text}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/** Durations a curve labels when its axis reaches them, s. */
const CURVE_LABEL_SECONDS = [5, 60, 300, 1200, 3600, 14400];

/** Labels a narrow card leaves out, so its neighbours stay readable. */
const WIDE_ONLY_LABEL_SECONDS = [300, 3600];

/** The paths are drawn in this box and stretched to the plot. */
const BOX = 1000;

function curvePath(
  points: readonly { durationSeconds: number; watts: number }[],
  position: (durationSeconds: number) => number,
  axis: ChartAxis
): string {
  return points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${(position(point.durationSeconds) * BOX).toFixed(1)} ${(fromTop(axis, point.watts) * BOX).toFixed(1)}`
    )
    .join(' ');
}

/**
 * Best power for each duration on a logarithmic time axis, with the fitted
 * model over it and modeled FTP as a dashed line.
 */
export function PowerCurveChart({
  measured,
  model,
  ftp,
  label,
}: {
  measured: readonly { durationSeconds: number; watts: number }[];
  model: readonly { durationSeconds: number; watts: number }[];
  ftp: number | null;
  label: string;
}): ReactElement {
  const time = durationAxis(
    [...measured, ...model].map((point) => point.durationSeconds)
  );
  const axis = powerAxis(
    [...measured, ...model].map((point) => point.watts),
    { fromZero: true }
  );
  const labels = CURVE_LABEL_SECONDS.filter((tick) =>
    time.ticks.includes(tick)
  );
  const measuredPath = curvePath(measured, time.position, axis);
  const first = measured[0];
  const last = measured[measured.length - 1];
  return (
    <figure className={FRAME_CLASS}>
      <div className="flex h-[200px] pb-1 pt-2">
        <WattsAxis axis={axis} />
        <svg
          role="img"
          aria-label={label}
          data-testid="power-curve-chart"
          className="h-full min-w-0 flex-1 overflow-visible"
        >
          <GridLines axis={axis} />
          {labels.map((tick) => (
            <line
              key={tick}
              x1={percent(time.position(tick))}
              x2={percent(time.position(tick))}
              y1="0%"
              y2="100%"
              stroke={GRID_STROKE}
              strokeWidth={1}
            />
          ))}
          <svg
            viewBox={`0 0 ${BOX} ${BOX}`}
            preserveAspectRatio="none"
            width="100%"
            height="100%"
            className="overflow-visible"
          >
            {first && last && (
              <path
                d={`${measuredPath} L${(time.position(last.durationSeconds) * BOX).toFixed(1)} ${BOX} L${(time.position(first.durationSeconds) * BOX).toFixed(1)} ${BOX} Z`}
                fill={SERIES_STROKES[0]}
                fillOpacity={0.1}
              />
            )}
            {measured.length > 0 && (
              <path
                data-testid="curve-measured"
                d={measuredPath}
                fill="none"
                stroke={SERIES_STROKES[0]}
                strokeWidth={1.75}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {model.length > 0 && (
              <path
                data-testid="curve-model"
                d={curvePath(model, time.position, axis)}
                fill="none"
                stroke={SERIES_STROKES[2]}
                strokeWidth={1.75}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {ftp !== null && ftp >= axis.min && ftp <= axis.max && (
            <line
              data-testid="curve-ftp"
              x1="0%"
              x2="100%"
              y1={percent(fromTop(axis, ftp))}
              y2={percent(fromTop(axis, ftp))}
              stroke="#6b7280"
              strokeWidth={1}
              strokeDasharray="4 4"
            />
          )}
        </svg>
      </div>
      <svg aria-hidden="true" className="ml-10 block h-4 w-[calc(100%-2.5rem)]">
        {labels.map((tick) => {
          const at = time.position(tick);
          return (
            <text
              key={tick}
              x={percent(at)}
              y="75%"
              textAnchor={at < 0.05 ? 'start' : at > 0.95 ? 'end' : 'middle'}
              className={`${AXIS_TEXT_CLASS} ${
                WIDE_ONLY_LABEL_SECONDS.includes(tick)
                  ? 'hidden @md:inline'
                  : ''
              }`}
            >
              {formatEffortDuration(tick)}
            </text>
          );
        })}
      </svg>
    </figure>
  );
}
