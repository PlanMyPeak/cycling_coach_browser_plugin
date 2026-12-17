import {
  useId,
  useMemo,
  useState,
  type PointerEvent,
  type ReactElement,
} from 'react';

import { formatWhole } from '@/sidepanel/format';
import { SegmentLanes } from '@/sidepanel/SegmentLanes';
import {
  DETECTED_SEGMENT_LABEL,
  UNMATCHED_SEGMENT_LABEL,
  HR_AXIS_FLOOR_BPM,
  PROFILE_CHANNELS,
  PROFILE_SMOOTHING_INITIAL_SECONDS,
  PROFILE_SMOOTHING_MAX_SECONDS,
  averagePowerBetween,
  bpmLabels,
  cadenceRange,
  formatElapsed,
  heartRateAxisMax,
  paddedRange,
  plannedBarEdges,
  powerAxisMax,
  profileSpanSeconds,
  profileTimeTicks,
  smoothProfileSeries,
  stepIdsText,
  wattGridlines,
  zoneFill,
  type ActivityProfile,
  type DetectedSegment,
  type ProfileChannel,
  type ProfileSeries,
  type ValueRange,
} from '@/utils/activityProfileModel';
import { buildLaneModel, stepSharesOnRide } from '@/utils/segmentLanesModel';

/**
 * The ride over time, as PlanMyPeak's "Activity Profile" draws it on a
 * narrow screen: the planned workout as zone bars, power against watts on
 * the left, heart rate against bpm on the right, cadence, elevation and
 * temperature on their own scales, the FTP as a dashed line, each stream
 * switched on and off from the legend, the detected segments on request,
 * and the smoothing window under the plot.
 */

// PlanMyPeak's stream colours.
const LINE_COLOR: Record<ProfileChannel, string> = {
  power: '#1b2540',
  heartRate: '#dc2626',
  cadence: '#7c3aed',
  elevation: '#b08968',
  temperature: '#ea580c',
};
const FTP_COLOR = '#0566d9';
const PLANNED_SWATCH = '#38bdf8';
const CHANNEL_LABEL: Record<ProfileChannel, string> = {
  power: 'Power',
  heartRate: 'Heart Rate',
  cadence: 'Cadence',
  elevation: 'Elevation',
  temperature: 'Temperature',
};
const READOUT_LABEL: Record<ProfileChannel, string> = {
  power: 'Power',
  heartRate: 'HR',
  cadence: 'Cadence',
  elevation: 'Elevation',
  temperature: 'Temp',
};
const UNIT: Record<ProfileChannel, string> = {
  power: 'W',
  heartRate: 'bpm',
  cadence: 'rpm',
  elevation: 'm',
  temperature: '°C',
};
const INITIALLY_SHOWN: Record<ProfileChannel, boolean> = {
  power: true,
  heartRate: true,
  cadence: true,
  elevation: false,
  temperature: false,
};

// The plot's own coordinates; it stretches to the card's width.
const VIEW_W = 600;
const VIEW_H = 160;
const PLOT_TOP = 20;
const PLOT_BASE = 160;
const PLOT_SPAN = PLOT_BASE - PLOT_TOP;

function scaledY(value: number, range: ValueRange): number {
  const share =
    range.high === range.low
      ? 0.5
      : (value - range.low) / (range.high - range.low);
  return PLOT_BASE - Math.min(1, Math.max(0, share)) * PLOT_SPAN;
}

/** The series as polyline point lists; a gap in the recording breaks the line. */
function lineRuns(
  series: ProfileSeries,
  xOf: (index: number) => number,
  toY: (value: number) => number
): string[] {
  const runs: string[] = [];
  let run: string[] = [];
  series.forEach((value, index) => {
    if (value === null) {
      if (run.length > 1) runs.push(run.join(' '));
      run = [];
      return;
    }
    run.push(`${xOf(index).toFixed(1)},${toY(value).toFixed(1)}`);
  });
  if (run.length > 1) runs.push(run.join(' '));
  return runs;
}

function readoutText(channel: ProfileChannel, value: number | null): string {
  if (value === null) return '—';
  return channel === 'temperature'
    ? `${value.toFixed(1)} ${UNIT[channel]}`
    : `${formatWhole(value)} ${UNIT[channel]}`;
}

function DetectedSegmentsDetails({
  profile,
  segments,
  planned,
}: {
  profile: ActivityProfile;
  segments: DetectedSegment[];
  planned: boolean;
}): ReactElement {
  const stops = segments.filter((segment) => segment.type === 'interruption');
  const counted = segments.length - stops.length;
  return (
    <div data-testid="detected-segments" className="mt-4 text-xs">
      <h4 className="text-sm font-semibold text-[#1b2540]">
        Detected segments
      </h4>
      <p className="mt-1 text-[#4b5563]">
        {planned
          ? 'AI-estimated boundaries, matched to the planned workout.'
          : 'AI-estimated boundaries of the clear blocks in this ride. Stretches without a clear block are not listed.'}
      </p>
      <p className="mt-1 font-semibold text-[#1b2540]">
        {counted} {counted === 1 ? 'segment' : 'segments'}
        {stops.length > 0
          ? ` · ${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}`
          : ''}
      </p>
      {segments.length === 0 ? (
        <p className="mt-2 text-[#4b5563]">
          No detected segments in this report.
        </p>
      ) : (
        <div className="mt-2 overflow-x-auto rounded-[10px] border border-[#d6dbe4] bg-white">
          <table className="w-full text-left tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-[#4b5563]">
              <tr>
                <th className="px-2 py-1.5 font-semibold">
                  {planned ? 'Step' : 'Segment'}
                </th>
                <th className="px-2 py-1.5 font-semibold">Detected at</th>
                <th className="px-2 py-1.5 font-semibold">Duration</th>
                <th className="px-2 py-1.5 font-semibold">Avg power</th>
                {planned && (
                  <th className="px-2 py-1.5 font-semibold">Confidence</th>
                )}
              </tr>
            </thead>
            <tbody>
              {segments.map((segment) => {
                const power =
                  segment.type === 'interruption'
                    ? null
                    : averagePowerBetween(
                        profile,
                        segment.startSeconds,
                        segment.endSeconds
                      );
                const name =
                  segment.type === 'interruption'
                    ? 'Stop'
                    : !planned
                      ? DETECTED_SEGMENT_LABEL[segment.type]
                      : segment.plannedStepIds.length === 0
                        ? `${UNMATCHED_SEGMENT_LABEL[segment.type]} · unmatched`
                        : stepIdsText(segment.plannedStepIds);
                return (
                  <tr
                    key={segment.id}
                    data-testid={`detected-row-${segment.id}`}
                    className="border-t border-[#e8ecf3] text-[#1b2540]"
                  >
                    <td className="px-2 py-1.5 font-semibold">{name}</td>
                    <td className="px-2 py-1.5">
                      {formatElapsed(segment.startSeconds)}
                    </td>
                    <td className="px-2 py-1.5">
                      {formatElapsed(segment.endSeconds - segment.startSeconds)}
                    </td>
                    <td className="px-2 py-1.5">
                      {power === null ? '—' : `${power} W`}
                    </td>
                    {planned && (
                      <td className="px-2 py-1.5">{segment.confidence}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[10px] text-[#4b5563]">
        {planned
          ? 'Times are elapsed from activity start. Stops are detected interruptions. Unmatched riding has no supported planned-step match. Average power uses available recorded samples.'
          : 'Times are elapsed from activity start and are estimates. Stops are detected interruptions. Average power uses available recorded samples.'}
      </p>
    </div>
  );
}

export function ActivityProfileChart({
  profile,
}: {
  profile: ActivityProfile;
}): ReactElement {
  const hatchId = useId();
  const available = PROFILE_CHANNELS.filter(
    (channel) => profile[channel] !== null
  );
  const [shown, setShown] = useState(INITIALLY_SHOWN);
  const [showDetected, setShowDetected] = useState(false);
  const [barTiming, setBarTiming] = useState<'plan' | 'ride'>('plan');
  const [activeSegment, setActiveSegment] = useState<string | null>(null);
  const laneModel = useMemo(() => buildLaneModel(profile), [profile]);
  const [smoothing, setSmoothing] = useState(PROFILE_SMOOTHING_INITIAL_SECONDS);
  const [hovered, setHovered] = useState<number | null>(null);

  const smoothed = useMemo(() => {
    const out: Partial<Record<ProfileChannel, ProfileSeries>> = {};
    for (const channel of PROFILE_CHANNELS) {
      const series = profile[channel];
      if (series !== null) {
        out[channel] = smoothProfileSeries(
          series,
          profile.bucketSeconds,
          smoothing
        );
      }
    }
    return out;
  }, [profile, smoothing]);

  const visible = (channel: ProfileChannel): ProfileSeries | undefined =>
    shown[channel] ? smoothed[channel] : undefined;
  const power = visible('power');
  const heartRate = visible('heartRate');
  const cadence = visible('cadence');
  const elevation = visible('elevation');
  const temperature = visible('temperature');

  const steps = profile.plannedSteps;
  const hasBars = steps.length > 0 && profile.ftpWatts !== null;
  const span = profileSpanSeconds(profile);
  const count = profile.durationSeconds / profile.bucketSeconds;
  const xOfBucket = (index: number): number =>
    ((index * profile.bucketSeconds) / span) * VIEW_W;
  const xOfSecond = (second: number): number => (second / span) * VIEW_W;

  const wattsTop = powerAxisMax(
    power ?? null,
    hasBars ? steps.map((step) => step.ceilingWatts) : [],
    profile.ftpWatts
  );
  const wattRange = { low: 0, high: wattsTop };
  const wattY = (watts: number): number => scaledY(watts, wattRange);
  const bpmTop = heartRateAxisMax(smoothed.heartRate ?? null);
  const bpmRange = { low: HR_AXIS_FLOOR_BPM, high: bpmTop };
  const bpmY = (bpm: number): number => scaledY(bpm, bpmRange);
  const rpmRange = cadenceRange(smoothed.cadence ?? null, steps);
  const metreRange = paddedRange(smoothed.elevation ?? null, 5);
  const degreeRange = paddedRange(smoothed.temperature ?? null, 1);
  const wattsShown = hasBars || power !== undefined;
  const gridlines = wattsShown ? wattGridlines(wattsTop) : [];
  const barEdges = plannedBarEdges(steps, span, VIEW_W);
  const detected = profile.detectedSegments;
  // "Matched to ride": each planned step moved to where it was ridden.
  const barsOnRide =
    showDetected && laneModel.planAvailable && barTiming === 'ride';
  const rideShares = barsOnRide ? stepSharesOnRide(laneModel.groups) : [];
  const segmentLit = (segment: DetectedSegment): boolean => {
    if (activeSegment === null) return false;
    if (activeSegment === `stop-${segment.id}`) return true;
    const key = [...new Set(segment.plannedStepIds)]
      .sort((a, b) => a - b)
      .join(',');
    const group = laneModel.groups.find((candidate) => candidate.key === key);
    return (
      activeSegment === key || (!!group?.setId && activeSegment === group.setId)
    );
  };

  const onMove = (event: PointerEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0 || count < 1) return;
    const second = ((event.clientX - box.left) / box.width) * span;
    setHovered(
      Math.min(
        count - 1,
        Math.max(0, Math.round(second / profile.bucketSeconds))
      )
    );
  };

  const readout =
    hovered === null
      ? []
      : available
          .filter((channel) => shown[channel])
          .map((channel) => ({
            channel,
            text: readoutText(channel, smoothed[channel]?.[hovered] ?? null),
          }));

  const elevationAreas = elevation
    ? lineRuns(elevation, xOfBucket, (metres) =>
        scaledY(metres, metreRange)
      ).map((points) => {
        const coords = points.split(' ');
        const firstX = coords[0].split(',')[0];
        const lastX = coords[coords.length - 1].split(',')[0];
        return `${firstX},${PLOT_BASE} ${points} ${lastX},${PLOT_BASE}`;
      })
    : [];

  const line = (
    channel: ProfileChannel,
    series: ProfileSeries | undefined,
    toY: (value: number) => number
  ): ReactElement | null =>
    series ? (
      <g data-testid={`profile-line-${channel}`}>
        {lineRuns(series, xOfBucket, toY).map((points, index) => (
          <polyline
            key={index}
            points={points}
            fill="none"
            stroke={LINE_COLOR[channel]}
            strokeOpacity={0.6}
            strokeWidth={0.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </g>
    ) : null;

  return (
    <section
      data-testid="card-activity-profile"
      className="mt-3 rounded-2xl border border-[#e8ecf3] bg-[#eef1f7] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-[#1b2540]">
          Activity Profile
        </h3>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {hasBars && (
            <span className="inline-flex items-center gap-1.5 px-1 text-[#4b5563]">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-sm opacity-70"
                style={{ backgroundColor: PLANNED_SWATCH }}
              />
              Planned
            </span>
          )}
          {detected !== null && (
            <button
              type="button"
              aria-pressed={showDetected}
              onClick={() => setShowDetected((current) => !current)}
              className={`rounded-full border px-2.5 py-1 ${
                showDetected
                  ? 'border-[#2563eb] bg-[#dbeafe] font-semibold text-[#1b2540]'
                  : 'border-[#d6dbe4] text-[#4b5563]'
              }`}
            >
              Detected segments
            </button>
          )}
          {available.map((channel) => (
            <button
              key={channel}
              type="button"
              aria-pressed={shown[channel]}
              onClick={() =>
                setShown((current) => ({
                  ...current,
                  [channel]: !current[channel],
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
                shown[channel]
                  ? 'border-[#d6dbe4] font-semibold text-[#1b2540]'
                  : 'border-transparent text-[#4b5563] opacity-70'
              }`}
            >
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: LINE_COLOR[channel] }}
              />
              {CHANNEL_LABEL[channel]}
            </button>
          ))}
        </div>
      </div>

      {showDetected && detected !== null && (
        <>
          {laneModel.planAvailable && (
            <div className="mb-2 flex justify-end text-xs text-[#4b5563]">
              <div
                role="group"
                aria-label="Planned bar timing"
                className="inline-flex gap-0.5 rounded-lg border border-[#d6dbe4] bg-[#eef1f7] p-0.5"
              >
                {(['plan', 'ride'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={barTiming === mode}
                    onClick={() => setBarTiming(mode)}
                    className={`rounded-md px-3 py-1.5 ${
                      barTiming === mode
                        ? 'bg-white text-[#1b2540] shadow-sm'
                        : ''
                    }`}
                  >
                    {mode === 'plan' ? 'On plan time' : 'Matched to ride'}
                  </button>
                ))}
              </div>
            </div>
          )}
          <SegmentLanes
            model={laneModel}
            spanSeconds={span}
            rideStartSeconds={profile.startSeconds}
            planned={profile.detectedSegmentsPlanned}
            active={activeSegment}
            onActive={setActiveSegment}
          />
        </>
      )}

      <div className="relative rounded-[10px] border border-[#d6dbe4] bg-white py-1">
        <svg
          role="img"
          aria-label={
            hasBars
              ? 'Activity profile chart with planned zone bars and toggleable power and heart-rate streams'
              : 'Activity profile chart with toggleable power and heart-rate streams'
          }
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          onPointerMove={onMove}
          onPointerLeave={() => setHovered(null)}
          className="h-60 w-full cursor-crosshair [&_*]:[vector-effect:non-scaling-stroke]"
        >
          <defs>
            <pattern
              id={hatchId}
              width={5}
              height={5}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={5} height={5} fill="#fbeaea" />
              <rect width={2} height={5} fill="#e5a3a3" />
            </pattern>
          </defs>
          {gridlines.map((watts) => (
            <line
              key={watts}
              x1={0}
              x2={VIEW_W}
              y1={wattY(watts)}
              y2={wattY(watts)}
              stroke="#e8ecf3"
              strokeWidth={1}
            />
          ))}
          {hasBars && barsOnRide && (
            <g data-testid="profile-planned-bars-on-ride">
              {rideShares.map((share, index) => {
                const x = xOfSecond(share.startSeconds - profile.startSeconds);
                const width =
                  xOfSecond(share.endSeconds - profile.startSeconds) - x;
                const top = wattY(share.step.targetWatts);
                return width > 0 ? (
                  <rect
                    key={index}
                    data-testid="profile-planned-bar"
                    data-zone={share.step.zone}
                    x={x}
                    y={top}
                    width={width}
                    height={Math.max(0, PLOT_BASE - top)}
                    fill={zoneFill(share.step.zone)}
                    stroke={width < 2 ? undefined : '#eef1f7'}
                    strokeWidth={width < 2 ? undefined : 1}
                  />
                ) : null;
              })}
            </g>
          )}
          {hasBars && !barsOnRide && (
            <g data-testid="profile-planned-bars">
              {steps.map((step, index) => {
                const { start, end } = barEdges[index];
                const top = wattY(step.ceilingWatts ?? 0);
                const thin = end - start < 2;
                return (
                  <rect
                    key={index}
                    data-testid="profile-planned-bar"
                    data-zone={step.zone}
                    x={start}
                    y={top}
                    width={end - start}
                    height={Math.max(0, PLOT_BASE - top)}
                    fill={zoneFill(step.zone)}
                    stroke={thin ? undefined : '#eef1f7'}
                    strokeWidth={thin ? undefined : 1}
                  />
                );
              })}
            </g>
          )}
          {cadence &&
            steps.map((step, index) =>
              step.cadenceLow !== null && step.cadenceHigh !== null ? (
                <rect
                  key={`cadence-${index}`}
                  data-testid="profile-cadence-band"
                  x={barEdges[index].start}
                  y={scaledY(step.cadenceHigh, rpmRange)}
                  width={barEdges[index].end - barEdges[index].start}
                  height={Math.max(
                    0,
                    scaledY(step.cadenceLow, rpmRange) -
                      scaledY(step.cadenceHigh, rpmRange)
                  )}
                  fill={LINE_COLOR.cadence}
                  opacity={0.15}
                />
              ) : null
            )}
          {elevationAreas.length > 0 && (
            <g data-testid="profile-line-elevation">
              {elevationAreas.map((points, index) => (
                <polygon
                  key={index}
                  points={points}
                  fill={LINE_COLOR.elevation}
                  fillOpacity={0.18}
                  stroke="none"
                />
              ))}
            </g>
          )}
          {line('power', power, wattY)}
          {line('heartRate', heartRate, bpmY)}
          {line('cadence', cadence, (rpm) => scaledY(rpm, rpmRange))}
          {line('temperature', temperature, (degrees) =>
            scaledY(degrees, degreeRange)
          )}
          {showDetected && detected !== null && (
            <g
              aria-label="Estimated detected segment boundaries"
              pointerEvents="none"
            >
              {detected.map((segment) => {
                const x = xOfSecond(
                  segment.startSeconds - profile.startSeconds
                );
                const width =
                  xOfSecond(segment.endSeconds - profile.startSeconds) - x;
                if (x + width <= 0 || x >= VIEW_W) return null;
                return (
                  <g
                    key={segment.id}
                    data-testid={`detected-segment-${segment.id}`}
                  >
                    <rect
                      x={x}
                      y={PLOT_TOP}
                      width={width}
                      height={PLOT_SPAN}
                      fill={
                        segment.type === 'interruption'
                          ? `url(#${hatchId})`
                          : '#2563eb'
                      }
                      fillOpacity={
                        segment.type === 'interruption'
                          ? 0.8
                          : segmentLit(segment)
                            ? 0.08
                            : 0
                      }
                    />
                    <line
                      x1={x}
                      x2={x}
                      y1={PLOT_TOP}
                      y2={PLOT_BASE}
                      stroke="#1b2540"
                      strokeOpacity={0.18}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                  </g>
                );
              })}
            </g>
          )}
          {wattsShown && profile.ftpWatts !== null && (
            <line
              data-testid="profile-ftp-line"
              x1={0}
              x2={VIEW_W}
              y1={wattY(profile.ftpWatts)}
              y2={wattY(profile.ftpWatts)}
              stroke={FTP_COLOR}
              strokeWidth={1.25}
              strokeDasharray="5 4"
            />
          )}
          {hovered !== null && (
            <line
              x1={xOfBucket(hovered)}
              x2={xOfBucket(hovered)}
              y1={0}
              y2={VIEW_H}
              stroke="#9ca3af"
              strokeWidth={1}
            />
          )}
        </svg>

        {/* Axis labels over the plot, as PlanMyPeak does on a narrow screen. */}
        {wattsShown && (
          <div className="pointer-events-none absolute inset-y-1 left-1 text-[10px] text-[#4b5563]">
            <span className="absolute top-0 font-bold tracking-[0.06em] opacity-70">
              WATTS
            </span>
            {gridlines.map((watts) => (
              <span
                key={watts}
                className="absolute -translate-y-1/2 opacity-70"
                style={{ top: `${(wattY(watts) / VIEW_H) * 100}%` }}
              >
                {watts}
              </span>
            ))}
          </div>
        )}
        {heartRate && (
          <div className="pointer-events-none absolute inset-y-1 right-1 text-right text-[10px] text-[#dc2626]">
            <span className="absolute right-0 top-0 font-bold tracking-[0.06em] opacity-70">
              BPM
            </span>
            {bpmLabels(bpmTop)
              .filter((bpm) => bpm < bpmTop)
              .map((bpm) => (
                <span
                  key={bpm}
                  className="absolute right-0 -translate-y-1/2 opacity-70"
                  style={{ top: `${(bpmY(bpm) / VIEW_H) * 100}%` }}
                >
                  {bpm}
                </span>
              ))}
          </div>
        )}
        {wattsShown && profile.ftpWatts !== null && (
          <span
            data-testid="profile-ftp-label"
            className="pointer-events-none absolute right-8 -translate-y-full text-[10px] font-semibold text-[#0566d9]"
            style={{ top: `${(wattY(profile.ftpWatts) / VIEW_H) * 100}%` }}
          >
            FTP {profile.ftpWatts} W
          </span>
        )}

        {hovered !== null && readout.length > 0 && (
          <div
            role="status"
            data-testid="profile-readout"
            className={`pointer-events-none absolute top-2 z-10 min-w-36 rounded-lg border border-[#d6dbe4] bg-white p-2 text-xs shadow-lg ${
              xOfBucket(hovered) < VIEW_W / 2 ? 'right-2' : 'left-2'
            }`}
          >
            <p className="font-semibold tabular-nums text-[#1b2540]">
              {formatElapsed(hovered * profile.bucketSeconds)}
            </p>
            {readout.map((row) => (
              <p
                key={row.channel}
                className="flex justify-between gap-3 tabular-nums"
              >
                <span className="text-[#4b5563]">
                  {READOUT_LABEL[row.channel]}
                </span>
                <span className="text-[#1b2540]">{row.text}</span>
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="relative mt-1 h-4 text-[10px] tabular-nums text-[#4b5563]">
        {profileTimeTicks(span).map((second, index) => {
          const share = second / span;
          return (
            <span
              key={second}
              className={`absolute whitespace-nowrap ${
                index === 0
                  ? ''
                  : share > 0.95
                    ? '-translate-x-full'
                    : '-translate-x-1/2'
              }`}
              style={{ left: `${share * 100}%` }}
            >
              {formatElapsed(second)}
            </span>
          );
        })}
      </div>

      {hasBars && (
        <div data-testid="profile-zone-legend" className="mt-3">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#4b5563]">
            Planned zones
          </span>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {profile.zoneLegend.map(({ zone, name }) => (
              <span
                key={zone}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d6dbe4] bg-[#eef1f7] px-2 py-0.5 text-xs text-[#4b5563]"
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: zoneFill(zone) }}
                />
                {name === null ? (
                  <span className="font-semibold text-[#1b2540]">Z{zone}</span>
                ) : (
                  name
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      <label className="mt-3 flex items-center gap-3 text-xs text-[#4b5563]">
        <span>Smoothing</span>
        <input
          type="range"
          aria-label="Smoothing window in seconds"
          min={0}
          max={PROFILE_SMOOTHING_MAX_SECONDS}
          step={5}
          value={smoothing}
          onChange={(event) => setSmoothing(Number(event.target.value))}
          className="flex-1 accent-[#2563eb]"
        />
        <span className="w-20 text-right tabular-nums text-[#1b2540]">
          {smoothing === 0 ? 'Off' : `${smoothing} seconds`}
        </span>
      </label>

      {showDetected && detected !== null && (
        <DetectedSegmentsDetails
          profile={profile}
          segments={detected}
          planned={profile.detectedSegmentsPlanned}
        />
      )}
    </section>
  );
}
