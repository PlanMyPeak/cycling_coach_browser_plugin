import { useState, type ReactElement, type ReactNode } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type {
  PlanMyPeakAthleteFatigueResistance,
  PlanMyPeakAthletePeakPower,
  PlanMyPeakAthletePowerModel,
  PlanMyPeakDateRange,
  PlanMyPeakFatigueAfterWork,
  PlanMyPeakFatigueRating,
} from '@/schemas/planMyPeakAthlete.schema';
import {
  CAPTION_CLASS,
  CARD_CLASS,
  ERROR_CLASS,
  MONO_LABEL_CLASS,
  QUIET_CLASS,
  RETRY_BUTTON_CLASS,
  SERIES_STROKES,
} from '@/sidepanel/cardStyles';
import {
  formatDay,
  formatEffortDuration,
  formatShare,
  formatShareOneDecimal,
  formatWatts,
  formatWeekday,
  formatWhole,
} from '@/sidepanel/format';
import { DailyPeaksChart, PowerCurveChart } from '@/sidepanel/PowerCharts';
import {
  DAILY_PEAK_GROUP_KEYS,
  DAILY_PEAK_GROUP_LABEL,
  DEFAULT_DAILY_PEAK_GROUP,
  FATIGUE_PEAK_DURATIONS,
  POWER_LEVEL_LABEL,
  chartDates,
  dailyPeakSeries,
  daysBetween,
  freshPeak,
  powerLevelRows,
  rangePeakTiles,
  thresholdPeakView,
  weeklyChange,
  type DailyPeakGroup,
  type LevelRange,
  type PeakSeries,
  type RangePeakTile,
} from '@/utils/athletePowerModel';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

const ITEM_CLASS = 'rounded-xl bg-white p-3';
const NOTE_CLASS = 'text-[13px] leading-5 text-[#4b5563]';
const NO_POWER = 'No workouts with power in this range.';

function workouts(count: number): string {
  return `${formatWhole(count)} ${count === 1 ? 'workout' : 'workouts'}`;
}

function rangeDates(range: PlanMyPeakDateRange): string {
  return `${formatDay(range.start)} to ${formatDay(range.end)}`;
}

/** A power section's card: its title, and loading and failure in one place. */
function PowerCard<T>({
  title,
  testId,
  section,
  aside,
  children,
}: {
  title: string;
  testId: string;
  section: AthletePanelSection<T>;
  /** Shown beside the title once the data is there. */
  aside?: (data: T) => string;
  children: (data: T) => ReactNode;
}): ReactElement {
  return (
    <section
      aria-label={title}
      aria-busy={section.status === 'loading'}
      data-testid={testId}
      className={`${CARD_CLASS} @container mt-3`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#1b2540]">
          {title}
        </h2>
        {section.status === 'ready' && aside && (
          <span className="text-[12.5px] text-[#4b5563]">
            {aside(section.data)}
          </span>
        )}
      </div>
      {section.status === 'loading' ? (
        <p className={QUIET_CLASS}>Loading…</p>
      ) : section.status === 'not_served' ? (
        <p className={QUIET_CLASS}>{ATHLETE_PANEL_STRINGS.NOT_SERVED}</p>
      ) : section.status === 'error' ? (
        <div>
          <p role="alert" className={ERROR_CLASS}>
            Could not load this from PlanMyPeak. Try again in a moment.
          </p>
          <button
            type="button"
            onClick={section.retry}
            className={RETRY_BUTTON_CLASS}
          >
            Retry {title.toLowerCase()}
          </button>
        </div>
      ) : (
        children(section.data)
      )}
    </section>
  );
}

/** A bar for a 0-1 share, capped at full. */
function ShareBar({
  share,
  fill,
  label,
}: {
  share: number;
  fill: string;
  label: string;
}): ReactElement {
  const filled = Math.min(Math.max(share * 100, 0), 100);
  return (
    <svg role="img" aria-label={label} className="block h-2 w-full">
      <rect width="100%" height="8" rx="4" fill="#dfe4ed" />
      {filled > 0 && (
        <rect width={`${filled}%`} height="8" rx="4" fill={fill} />
      )}
    </svg>
  );
}

function Badge({
  children,
  toneClass,
}: {
  children: ReactNode;
  toneClass: string;
}): ReactElement {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${toneClass}`}
    >
      {children}
    </span>
  );
}

/** A share below the best ever never reads as 100%. */
function shareBelowBest(share: number): string {
  return formatShare(Math.min(share, 0.99));
}

function RangePeak({ tile }: { tile: RangePeakTile }): ReactElement {
  const duration = formatEffortDuration(tile.durationSeconds);
  const share =
    tile.share === null
      ? null
      : tile.isBest
        ? '100%'
        : shareBelowBest(tile.share);
  const caption =
    tile.watts === null
      ? 'No workout with power in this range'
      : tile.isBest
        ? 'Equals your best ever'
        : share === null
          ? 'No best ever to compare with'
          : `${share} of best ever · ${formatWatts(tile.bestWatts)}`;
  return (
    <div
      role="group"
      aria-label={`${duration} peak`}
      data-testid={`peak-${tile.durationSeconds}`}
      className={`${ITEM_CLASS} flex min-w-0 flex-[1_1_calc(50%-0.375rem)] flex-col gap-1.5 @3xl:flex-[1_1_0]`}
    >
      <div className="flex min-h-[20px] items-center justify-between gap-2">
        <span className={MONO_LABEL_CLASS}>{duration} peak</span>
        {tile.isBest && (
          <Badge toneClass="bg-[#dcfce7] text-[#166534]">Best ever</Badge>
        )}
      </div>
      <span className="text-[26px] font-bold leading-none tracking-[-0.02em] text-[#1b2540]">
        {tile.watts === null ? (
          '—'
        ) : (
          <>
            {formatWhole(tile.watts)}
            <span className="ml-1 text-sm font-semibold tracking-normal text-[#4b5563]">
              W
            </span>
          </>
        )}
      </span>
      {tile.share !== null && share !== null && (
        <ShareBar
          share={tile.share}
          fill={tile.isBest ? '#22c55e' : '#2563eb'}
          label={`${duration} peak in this range is ${share} of your best ever`}
        />
      )}
      <span className={CAPTION_CLASS}>{caption}</span>
      {tile.date && (
        <span className="font-mono text-xs font-medium text-[#1b2540]">
          Set {formatWeekday(tile.date)}
        </span>
      )}
    </div>
  );
}

/** The range's 5 s, 1, 5 and 20 min peaks against the best ever. */
export function RangePeaksCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakAthletePeakPower>;
}): ReactElement {
  return (
    <PowerCard
      title="Peaks, last 90 days"
      testId="card-range-peaks"
      section={section}
      aside={() => 'Compared with your best ever'}
    >
      {(data) => (
        <div className="flex flex-wrap gap-3">
          {rangePeakTiles(data).map((tile) => (
            <RangePeak key={tile.durationSeconds} tile={tile} />
          ))}
        </div>
      )}
    </PowerCard>
  );
}

function peakName(series: PeakSeries): string {
  const duration = formatEffortDuration(series.seconds);
  return series.normalized ? `${duration} NP` : duration;
}

function DailyPeaksBody({
  data,
}: {
  data: PlanMyPeakAthletePeakPower;
}): ReactElement {
  // Which energy system is drawn is a view choice: in memory, never stored.
  const [group, setGroup] = useState<DailyPeakGroup>(DEFAULT_DAILY_PEAK_GROUP);
  const series = dailyPeakSeries(data.days, data.range, group);
  const groupName = DAILY_PEAK_GROUP_LABEL[group];
  return (
    <div className="flex flex-col gap-3">
      <p className={NOTE_CLASS}>
        Best power of each day with a workout, with a straight-line trend
        (dashed) through each duration.
      </p>
      <div
        role="group"
        aria-label="Energy system"
        className="flex flex-wrap gap-1 self-start rounded-full bg-[#dfe4ed] p-1"
      >
        {DAILY_PEAK_GROUP_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === group}
            onClick={() => setGroup(key)}
            className={`rounded-full px-3 py-1 text-[13px] font-semibold ${
              key === group
                ? 'bg-white text-[#1b2540] shadow-sm'
                : 'text-[#4b5563] hover:text-[#1b2540]'
            }`}
          >
            {DAILY_PEAK_GROUP_LABEL[key]}
          </button>
        ))}
      </div>
      {data.days.length === 0 ? (
        <p className={NOTE_CLASS}>{NO_POWER}</p>
      ) : (
        <>
          <ul aria-label="Trend per week" className="flex flex-wrap gap-2">
            {series.map((entry, index) => {
              const change = entry.trend
                ? weeklyChange(entry.trend.wattsPerWeek)
                : null;
              return (
                <li
                  key={entry.series.key}
                  data-testid={`daily-trend-${entry.series.key}`}
                  className={`${ITEM_CLASS} flex min-w-0 flex-[1_1_calc(50%-0.25rem)] items-center gap-2.5 py-2 @3xl:flex-[1_1_0]`}
                >
                  <svg
                    aria-hidden="true"
                    className="h-2.5 w-2.5 flex-none"
                    viewBox="0 0 10 10"
                  >
                    <circle
                      cx="5"
                      cy="5"
                      r="5"
                      fill={SERIES_STROKES[index % SERIES_STROKES.length]}
                    />
                  </svg>
                  <span className="flex min-w-0 flex-col">
                    <span className={MONO_LABEL_CLASS}>
                      {peakName(entry.series)} trend
                    </span>
                    <span
                      className={`text-[15px] font-bold ${
                        change?.declining ? 'text-[#b91c1c]' : 'text-[#1b2540]'
                      }`}
                    >
                      {change?.text ?? '—'}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <DailyPeaksChart
            series={series}
            dayCount={daysBetween(data.range.start, data.range.end) + 1}
            label={`Daily peak power, ${groupName}, ${rangeDates(data.range)}`}
            dateLabels={chartDates(data.range).map(formatDay)}
          />
        </>
      )}
    </div>
  );
}

/** Each day's best power per duration, by energy system, with trends. */
export function DailyPeaksCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakAthletePeakPower>;
}): ReactElement {
  return (
    <PowerCard
      title="Daily peaks"
      testId="card-daily-peaks"
      section={section}
      aside={(data) => `${workouts(data.workoutsWithPower)} with power`}
    >
      {(data) => <DailyPeaksBody data={data} />}
    </PowerCard>
  );
}

const MODEL_UNAVAILABLE =
  'No cycling power-duration model for the last 90 days: it needs mean-maximal power up to at least 40 minutes.';

/** A level range; an open side reads "and above" / "up to". */
function levelText(
  value: LevelRange | null,
  format: (value: number) => string
): string {
  if (!value) {
    return '—';
  }
  const { from, to } = value;
  if (from !== null && to !== null) {
    return `${format(from)} to ${format(to)}`;
  }
  if (from !== null) {
    return `${format(from)} and above`;
  }
  return to === null ? '—' : `up to ${format(to)}`;
}

const TH_CLASS = 'py-1.5 pr-2 text-left font-medium text-[#4b5563]';
const TD_CLASS = 'py-1.5 pr-2 align-top';

/** The athlete's cycling power levels from the model of the last 90 days. */
export function PowerLevelsCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakAthletePowerModel>;
}): ReactElement {
  return (
    <PowerCard
      title="Power levels (cycling)"
      testId="card-power-levels"
      section={section}
      aside={(data) =>
        data.model ? `Modeled FTP ${formatWatts(data.model.ftp)}` : ''
      }
    >
      {(data) =>
        data.model === null ? (
          <p className={NOTE_CLASS}>{MODEL_UNAVAILABLE}</p>
        ) : (
          <>
            <p className={NOTE_CLASS}>
              From the cycling power-duration model of {rangeDates(data.range)}.
            </p>
            <table className="mt-2 w-full text-xs text-[#1b2540]">
              <caption className="sr-only">
                Power levels from the cycling power-duration model of the last
                90 days
              </caption>
              <thead>
                <tr>
                  <th scope="col" className={TH_CLASS}>
                    Level
                  </th>
                  <th scope="col" className={TH_CLASS}>
                    Power
                  </th>
                  <th scope="col" className={TH_CLASS}>
                    % of modeled FTP, or duration
                  </th>
                </tr>
              </thead>
              <tbody>
                {powerLevelRows(data.model.levels, data.model.ftp).map(
                  (row) => (
                    <tr
                      key={row.key}
                      data-testid={`level-${row.key}`}
                      className="border-t border-[#d6dbe4]"
                    >
                      <th scope="row" className={TH_CLASS}>
                        {POWER_LEVEL_LABEL[row.key]}
                      </th>
                      <td className={TD_CLASS}>
                        {levelText(row.power, formatWatts)}
                      </td>
                      <td className={TD_CLASS}>
                        {row.percent
                          ? levelText(row.percent, (value) => `${value}%`)
                          : levelText(row.duration, formatEffortDuration)}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </>
        )
      }
    </PowerCard>
  );
}

function Swatch({
  stroke,
  dashed = false,
  children,
}: {
  stroke: string;
  dashed?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <span className="flex items-center gap-1.5 text-xs text-[#4b5563]">
      <svg aria-hidden="true" className="h-2 w-4 flex-none" viewBox="0 0 16 8">
        <line
          x1="0"
          x2="16"
          y1="4"
          y2="4"
          stroke={stroke}
          strokeWidth="2"
          strokeDasharray={dashed ? '4 3' : undefined}
        />
      </svg>
      {children}
    </span>
  );
}

/** Best power for each duration over the last 90 days, with the fitted model. */
export function PowerCurveCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakAthletePowerModel>;
}): ReactElement {
  return (
    <PowerCard
      title="Power-duration curve"
      testId="card-power-curve"
      section={section}
      aside={(data) => `Last 90 days · ${workouts(data.workoutsWithPower)}`}
    >
      {(data) =>
        data.points.length === 0 ? (
          <p className={NOTE_CLASS}>No power data in this range.</p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className={NOTE_CLASS}>
              Best power for each duration, with the fitted model drawn over it.
            </p>
            {data.model && (
              <dl className="grid grid-cols-2 gap-3">
                <div>
                  <dt className={MONO_LABEL_CLASS}>Max power</dt>
                  <dd
                    data-testid="curve-max-power"
                    className="mt-0.5 text-[17px] font-bold text-[#1b2540]"
                  >
                    {formatWatts(data.model.maxPower)}
                  </dd>
                </div>
                <div>
                  <dt className={MONO_LABEL_CLASS}>Modeled FTP</dt>
                  <dd
                    data-testid="curve-ftp-value"
                    className="mt-0.5 text-[17px] font-bold text-[#1b2540]"
                  >
                    {formatWatts(data.model.ftp)}
                  </dd>
                </div>
              </dl>
            )}
            <PowerCurveChart
              measured={data.points}
              model={data.model?.curve ?? []}
              ftp={data.model?.ftp ?? null}
              label={
                data.model
                  ? `Best power for each duration from ${rangeDates(data.range)} across ${workouts(data.workoutsWithPower)} with power, and the fitted model: max power ${formatWatts(data.model.maxPower)}, modeled FTP ${formatWatts(data.model.ftp)}.`
                  : `Best power for each duration from ${rangeDates(data.range)} across ${workouts(data.workoutsWithPower)} with power. No model could be fitted.`
              }
            />
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <Swatch stroke={SERIES_STROKES[0]}>Mean-maximal power</Swatch>
              {data.model && (
                <>
                  <Swatch stroke={SERIES_STROKES[2]}>Modeled power</Swatch>
                  <Swatch stroke="#6b7280" dashed>
                    Modeled FTP
                  </Swatch>
                </>
              )}
            </div>
            {data.model === null && (
              <p className={NOTE_CLASS}>{MODEL_UNAVAILABLE}</p>
            )}
          </div>
        )
      }
    </PowerCard>
  );
}

const RATING_LABEL: Record<PlanMyPeakFatigueRating, string> = {
  good: 'Good',
  average: 'Average',
  poor: 'Poor',
  bad: 'Bad',
};

const RATING_TONE: Record<
  PlanMyPeakFatigueRating,
  { badge: string; bar: string }
> = {
  good: { badge: 'bg-[#dcfce7] text-[#166534]', bar: '#22c55e' },
  average: { badge: 'bg-[#dbeafe] text-[#1e40af]', bar: '#2563eb' },
  poor: { badge: 'bg-[#fef3c7] text-[#92400e]', bar: '#d97706' },
  bad: { badge: 'bg-[#fee2e2] text-[#7f1d1d]', bar: '#dc2626' },
};

function ThresholdRow({
  afterWork,
  durationSeconds,
}: {
  afterWork: PlanMyPeakFatigueAfterWork;
  durationSeconds: number;
}): ReactElement {
  const kj = formatWhole(afterWork.thresholdKj);
  const duration = formatEffortDuration(durationSeconds);
  const view = thresholdPeakView(afterWork, durationSeconds);
  const kept = view ? formatShareOneDecimal(view.kept) : '—';
  return (
    <div
      role="group"
      aria-label={`${duration} after ${kj} kJ`}
      data-testid={`fatigue-${durationSeconds}-${afterWork.thresholdKj}`}
      className="flex flex-col gap-1.5 border-t border-[#e8ecf3] pt-2.5"
    >
      <div className="flex min-h-[20px] items-center justify-between gap-2">
        <span className={MONO_LABEL_CLASS}>After {kj} kJ</span>
        {view && (
          <Badge toneClass={RATING_TONE[view.rating].badge}>
            {RATING_LABEL[view.rating]}
          </Badge>
        )}
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-lg font-bold text-[#1b2540]">
          {view ? formatWatts(view.watts) : '—'}
        </span>
        {view && (
          <span className="text-[13px] font-semibold text-[#4b5563]">
            {formatShareOneDecimal(view.decline)}
          </span>
        )}
      </div>
      {view && (
        <ShareBar
          share={view.kept}
          fill={RATING_TONE[view.rating].bar}
          label={`${duration} power after ${kj} kJ is ${kept} of fresh`}
        />
      )}
      <span className={CAPTION_CLASS}>
        {view
          ? `${kept} of fresh · ${workouts(afterWork.workoutsPastThreshold)} past ${kj} kJ`
          : afterWork.workoutsPastThreshold === 0
            ? `No ride past ${kj} kJ in this range`
            : `No effort this long after ${kj} kJ in this range`}
      </span>
    </div>
  );
}

/**
 * How much fresh 5 and 20 minute power is left once a ride has already cost
 * the athlete some work, with PlanMyPeak's rating of the loss.
 */
export function FatigueResistanceCard({
  section,
}: {
  section: AthletePanelSection<PlanMyPeakAthleteFatigueResistance>;
}): ReactElement {
  return (
    <PowerCard
      title="Fatigue resistance"
      testId="card-fatigue-resistance"
      section={section}
      aside={(data) => `Best of ${workouts(data.workoutsWithPower)}`}
    >
      {(data) =>
        data.workoutsWithPower === 0 ? (
          <p className={NOTE_CLASS}>No cycling with power in this range.</p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className={NOTE_CLASS}>
              How much fresh power is left once a ride has already cost some
              work. Each ride counts its own work from its start; cycling only.
            </p>
            <div className="flex flex-wrap gap-3">
              {FATIGUE_PEAK_DURATIONS.map((durationSeconds) => {
                const fresh = freshPeak(data, durationSeconds);
                return (
                  <div
                    key={durationSeconds}
                    role="group"
                    aria-label={`${formatEffortDuration(durationSeconds)} power`}
                    className={`${ITEM_CLASS} flex min-w-0 flex-[1_1_100%] flex-col gap-2.5 @md:flex-[1_1_calc(50%-0.375rem)]`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#1b2540]">
                        {formatEffortDuration(durationSeconds)} power
                      </span>
                      <span
                        data-testid={`fresh-peak-${durationSeconds}`}
                        className="text-[13px] text-[#4b5563]"
                      >
                        Fresh{' '}
                        <b className="text-lg font-bold text-[#1b2540]">
                          {fresh === null ? '—' : formatWatts(fresh)}
                        </b>
                      </span>
                    </div>
                    {data.afterWork.map((afterWork) => (
                      <ThresholdRow
                        key={afterWork.thresholdKj}
                        afterWork={afterWork}
                        durationSeconds={durationSeconds}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )
      }
    </PowerCard>
  );
}
