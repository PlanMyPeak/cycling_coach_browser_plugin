import { useMemo, useState, type PointerEvent, type ReactElement } from 'react';

import { formatWhole } from '@/sidepanel/format';
import {
  HR_AXIS_FLOOR_BPM,
  PROFILE_CHANNELS,
  PROFILE_SMOOTHING_INITIAL_SECONDS,
  PROFILE_SMOOTHING_MAX_SECONDS,
  formatElapsed,
  heartRateAxisMax,
  powerAxisMax,
  wattGridlines,
  profileTimeTicks,
  smoothProfileSeries,
  type ActivityProfile,
  type ProfileChannel,
  type ProfileSeries,
} from '@/utils/activityProfileModel';

/**
 * The ride over time, as PlanMyPeak's "Activity Profile" draws it on a
 * narrow screen: power against watts on the left, heart rate against bpm on
 * the right, cadence and elevation on their own scales, the FTP as a dashed
 * line, each stream switched on and off from the legend, and the smoothing
 * window under the plot.
 */

// PlanMyPeak's stream colours.
const LINE_COLOR: Record<ProfileChannel, string> = {
  power: '#1b2540',
  heartRate: '#dc2626',
  cadence: '#7c3aed',
  elevation: '#b08968',
};
const FTP_COLOR = '#0566d9';
const CHANNEL_LABEL: Record<ProfileChannel, string> = {
  power: 'Power',
  heartRate: 'Heart Rate',
  cadence: 'Cadence',
  elevation: 'Elevation',
};
const READOUT_LABEL: Record<ProfileChannel, string> = {
  power: 'Power',
  heartRate: 'HR',
  cadence: 'Cadence',
  elevation: 'Elevation',
};
const UNIT: Record<ProfileChannel, string> = {
  power: 'W',
  heartRate: 'bpm',
  cadence: 'rpm',
  elevation: 'm',
};
const BPM_TICKS = [80, 120, 160, 200];

// The plot's own coordinates; it stretches to the card's width.
const VIEW_W = 600;
const VIEW_H = 160;
const PLOT_TOP = 20;
const PLOT_BASE = 160;

function scaledY(value: number, low: number, high: number): number {
  const share = high === low ? 0.5 : (value - low) / (high - low);
  return PLOT_BASE - Math.min(1, Math.max(0, share)) * (PLOT_BASE - PLOT_TOP);
}

/** The series as polyline point lists; a gap in the recording breaks the line. */
function lineRuns(
  series: ProfileSeries,
  toY: (value: number) => number
): string[] {
  const runs: string[] = [];
  let run: string[] = [];
  const count = series.length;
  series.forEach((value, index) => {
    if (value === null) {
      if (run.length > 1) runs.push(run.join(' '));
      run = [];
      return;
    }
    const x = count < 2 ? VIEW_W / 2 : (index / (count - 1)) * VIEW_W;
    run.push(`${x.toFixed(1)},${toY(value).toFixed(1)}`);
  });
  if (run.length > 1) runs.push(run.join(' '));
  return runs;
}

function lowHigh(series: ProfileSeries): [number, number] {
  let low = Infinity;
  let high = -Infinity;
  for (const value of series) {
    if (value !== null) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  return [low, high];
}

function Lines({
  channel,
  series,
  toY,
  width = 0.75,
}: {
  channel: ProfileChannel;
  series: ProfileSeries;
  toY: (value: number) => number;
  width?: number;
}): ReactElement {
  return (
    <g data-testid={`profile-line-${channel}`}>
      {lineRuns(series, toY).map((points, index) => (
        <polyline
          key={index}
          points={points}
          fill="none"
          stroke={LINE_COLOR[channel]}
          strokeOpacity={0.6}
          strokeWidth={width}
        />
      ))}
    </g>
  );
}

export function ActivityProfileChart({
  profile,
}: {
  profile: ActivityProfile;
}): ReactElement {
  const available = PROFILE_CHANNELS.filter(
    (channel) => profile[channel] !== null
  );
  const [shown, setShown] = useState<Record<ProfileChannel, boolean>>({
    power: true,
    heartRate: true,
    cadence: false,
    elevation: false,
  });
  const [smoothing, setSmoothing] = useState(PROFILE_SMOOTHING_INITIAL_SECONDS);
  const [hovered, setHovered] = useState<number | null>(null);

  const smoothed = useMemo(() => {
    const out: Partial<Record<ProfileChannel, ProfileSeries>> = {};
    for (const channel of PROFILE_CHANNELS) {
      const series = profile[channel];
      if (series === null) continue;
      // Elevation is terrain, not effort: it is never smoothed.
      out[channel] =
        channel === 'elevation'
          ? series
          : smoothProfileSeries(series, profile.bucketSeconds, smoothing);
    }
    return out;
  }, [profile, smoothing]);

  const count = Math.round(profile.durationSeconds / profile.bucketSeconds);
  const wattsTop = powerAxisMax(smoothed.power ?? null, profile.ftpWatts);
  const bpmTop = heartRateAxisMax(smoothed.heartRate ?? null);
  const wattY = (watts: number): number => scaledY(watts, 0, wattsTop);
  const bpmY = (bpm: number): number => scaledY(bpm, HR_AXIS_FLOOR_BPM, bpmTop);
  const power = shown.power ? smoothed.power : undefined;
  const heartRate = shown.heartRate ? smoothed.heartRate : undefined;
  const cadence = shown.cadence ? smoothed.cadence : undefined;
  const elevation = shown.elevation ? smoothed.elevation : undefined;
  const wattTicks = wattGridlines(wattsTop);

  const onMove = (event: PointerEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0 || count < 2) return;
    const share = (event.clientX - box.left) / box.width;
    setHovered(
      Math.min(count - 1, Math.max(0, Math.round(share * (count - 1))))
    );
  };

  const readout =
    hovered === null
      ? []
      : available
          .filter((channel) => shown[channel])
          .map((channel) => {
            const value = smoothed[channel]?.[hovered] ?? null;
            return {
              channel,
              text:
                value === null ? '—' : `${formatWhole(value)} ${UNIT[channel]}`,
            };
          });

  const elevationY = (() => {
    if (!elevation) return null;
    const [low, high] = lowHigh(elevation);
    // The terrain sits low in the plot, behind the efforts.
    return (metres: number): number =>
      PLOT_BASE -
      (high === low ? 0.2 : ((metres - low) / (high - low)) * 0.4 + 0.02) *
        (PLOT_BASE - PLOT_TOP);
  })();
  const cadenceTop = cadence ? Math.max(120, lowHigh(cadence)[1]) : 120;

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

      <div className="relative rounded-[10px] border border-[#d6dbe4] bg-white py-1">
        <svg
          role="img"
          aria-label="Activity profile chart with toggleable power and heart-rate streams"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          onPointerMove={onMove}
          onPointerLeave={() => setHovered(null)}
          className="h-60 w-full cursor-crosshair [&_*]:[vector-effect:non-scaling-stroke]"
        >
          {power &&
            wattTicks.map((watts) => (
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
          {elevation && elevationY && (
            <Lines
              channel="elevation"
              series={elevation}
              toY={elevationY}
              width={1}
            />
          )}
          {power && <Lines channel="power" series={power} toY={wattY} />}
          {cadence && (
            <Lines
              channel="cadence"
              series={cadence}
              toY={(rpm) => scaledY(rpm, 0, cadenceTop)}
            />
          )}
          {heartRate && (
            <Lines channel="heartRate" series={heartRate} toY={bpmY} />
          )}
          {power && profile.ftpWatts !== null && (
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
          {hovered !== null && count > 1 && (
            <line
              x1={(hovered / (count - 1)) * VIEW_W}
              x2={(hovered / (count - 1)) * VIEW_W}
              y1={0}
              y2={VIEW_H}
              stroke="#9ca3af"
              strokeWidth={1}
            />
          )}
        </svg>

        {/* Axis labels over the plot, as PlanMyPeak does on a narrow screen. */}
        {power && (
          <div className="pointer-events-none absolute inset-y-1 left-1 text-[10px] text-[#4b5563]">
            <span className="absolute top-0 font-bold tracking-[0.06em] opacity-70">
              WATTS
            </span>
            {wattTicks.map((watts) => (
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
            {BPM_TICKS.filter((bpm) => bpm < bpmTop).map((bpm) => (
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
        {power && profile.ftpWatts !== null && (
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
              hovered < count / 2 ? 'right-2' : 'left-2'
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
        {profileTimeTicks(profile.durationSeconds).map((second, index) => {
          const share = second / profile.durationSeconds;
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
    </section>
  );
}
