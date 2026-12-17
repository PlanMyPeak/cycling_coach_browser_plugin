import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';

import {
  DETECTED_SEGMENT_LABEL,
  UNMATCHED_SEGMENT_LABEL,
  formatElapsed,
  stepIdsText,
  zoneFill,
} from '@/utils/activityProfileModel';
import { denseSets, rideBars, type LaneModel } from '@/utils/segmentLanesModel';

/**
 * The PLAN and RIDE lanes PlanMyPeak draws above the activity profile when
 * the detected segments are on: the planned steps, what was detected, and
 * a ribbon from each step to where it was ridden. Hovering a bar lights up
 * its match; a repeated block too dense to draw rep by rep is one bar.
 */

const LANE_FONT = 'font-mono';
const STEP_TEXT = '#1b2540';
const SELECTED_FILL = '#1e293b';

function useRenderedWidth(fallback: number): {
  ref: RefObject<SVGSVGElement | null>;
  width: number;
} {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = (): void => {
      const measured = node.getBoundingClientRect().width;
      if (measured > 0) setWidth(measured);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function timing(startSeconds: number, endSeconds: number): string {
  return `${formatElapsed(startSeconds)} · ${formatElapsed(endSeconds - startSeconds)}`;
}

export function SegmentLanes({
  model,
  spanSeconds,
  rideStartSeconds,
  planned,
  active,
  onActive,
}: {
  model: LaneModel;
  /** The time the chart spans, so the lanes line up with the plot. */
  spanSeconds: number;
  /** Where the drawn ride starts in the recording. */
  rideStartSeconds: number;
  /** False for a performance report: nothing maps to a plan. */
  planned: boolean;
  active: string | null;
  onActive: (key: string | null) => void;
}): ReactElement {
  const { ref, width } = useRenderedWidth(600);
  const hatchId = useId();
  const clipId = useId();
  const withPlan = model.planAvailable;
  const px = (seconds: number): number => (seconds / spanSeconds) * width;
  const rx = (seconds: number): number => px(seconds - rideStartSeconds);

  // Lane rows, in pixels.
  const planTop = 12;
  const planBottom = 28;
  const rideTop = withPlan ? 50 : 12;
  const rideBottom = rideTop + 22;
  const height = rideBottom + 2;

  const dense = denseSets(model, (start, end) => rx(end) - rx(start));
  const denseIds = new Set(dense.map((set) => set.id));
  const bars = rideBars(model, dense);
  const lit = (key: string, setId?: string | null): boolean =>
    active === key || (setId != null && active === setId);

  const label = (
    text: string,
    x: number,
    barWidth: number,
    selected: boolean,
    shorter?: string
  ): ReactNode => {
    const shown =
      barWidth >= text.length * 7 + 6
        ? text
        : shorter && barWidth >= shorter.length * 7 + 6
          ? shorter
          : null;
    return shown ? (
      <text
        x={x + barWidth / 2}
        y={rideTop + 15}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fill={selected ? '#ffffff' : STEP_TEXT}
      >
        {shown}
      </text>
    ) : null;
  };

  const ribbon = (
    key: string,
    planStart: number,
    planEnd: number,
    rideStart: number,
    rideEnd: number,
    zone: number,
    selected: boolean
  ): ReactElement => (
    <path
      key={key}
      data-testid="lane-ribbon"
      d={`M ${px(planStart)} ${planBottom} H ${px(planEnd)} L ${rx(rideEnd)} ${rideTop} H ${rx(rideStart)} Z`}
      fill={zoneFill(zone)}
      fillOpacity={selected ? 0.45 : 0.16}
      pointerEvents="none"
    />
  );

  return (
    <svg
      ref={ref}
      data-testid="segment-lanes"
      viewBox={`0 0 ${width} ${height}`}
      height={height}
      className={`mb-2 block w-full ${LANE_FONT}`}
      aria-label={
        withPlan
          ? 'Planned and detected segment lanes'
          : 'Detected segment lane'
      }
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={width} height={height} />
        </clipPath>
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
      <g clipPath={`url(#${clipId})`}>
        {withPlan &&
          model.groups
            .filter((group) => !group.setId || !denseIds.has(group.setId))
            .map((group) =>
              group.steps.length > 0
                ? ribbon(
                    group.key,
                    group.steps[0].startSeconds,
                    group.steps[group.steps.length - 1].endSeconds,
                    group.startSeconds,
                    group.endSeconds,
                    group.steps[0].zone,
                    lit(group.key, group.setId)
                  )
                : null
            )}
        {withPlan &&
          dense.map((set) =>
            ribbon(
              set.id,
              set.steps[0].startSeconds,
              set.steps[set.steps.length - 1].endSeconds,
              set.startSeconds ?? 0,
              set.endSeconds ?? 0,
              set.steps[0].zone,
              active === set.id ||
                set.groups.some((group) => group.key === active)
            )
          )}
        {withPlan &&
          bars.map((bar) =>
            bar.outside
              ? ribbon(
                  `outside-${bar.part.id}-${bar.ids[0]}`,
                  bar.outside[0].startSeconds,
                  bar.outside[bar.outside.length - 1].endSeconds,
                  bar.startSeconds,
                  bar.endSeconds,
                  bar.outside[0].zone,
                  lit(bar.group.key)
                )
              : null
          )}

        {withPlan && (
          <text x={2} y={9} fontSize={9} letterSpacing=".1em" fill="#4b5563">
            PLAN
          </text>
        )}
        <text
          x={2}
          y={rideTop - 3}
          fontSize={9}
          letterSpacing=".1em"
          fill="#4b5563"
        >
          RIDE
        </text>

        {withPlan &&
          model.steps.map((step) => {
            const group = model.groups.find((candidate) =>
              candidate.ids.includes(step.number)
            );
            const x = px(step.startSeconds);
            const barWidth = Math.max(0.6, px(step.endSeconds) - x);
            const selected = group ? lit(group.key, group.setId) : false;
            return (
              <g
                key={step.number}
                data-testid={`plan-step-${step.number}`}
                onMouseEnter={() => onActive(group?.key ?? null)}
                onMouseLeave={() => onActive(null)}
              >
                <title>
                  {`Planned step ${step.number}${step.name ? ` · ${step.name}` : ''} · ${timing(step.startSeconds, step.endSeconds)}`}
                </title>
                <rect
                  x={x}
                  y={planTop}
                  width={barWidth}
                  height={planBottom - planTop}
                  rx={barWidth < 6 ? 0 : 3}
                  fill={zoneFill(step.zone)}
                  fillOpacity={selected ? 1 : 0.45}
                />
                {barWidth >= String(step.number).length * 7 + 4 && (
                  <text
                    x={x + barWidth / 2}
                    y={planBottom - 4}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={600}
                    fill={STEP_TEXT}
                  >
                    {step.number}
                  </text>
                )}
              </g>
            );
          })}

        {dense.map((set) => {
          const x = rx(set.startSeconds ?? 0);
          const barWidth = rx(set.endSeconds ?? 0) - x;
          const selected =
            active === set.id ||
            set.groups.some((group) => group.key === active);
          const steps = stepIdsText(set.steps.map((step) => step.number));
          return (
            <g
              key={set.id}
              data-testid={`lane-set-${set.id}`}
              onMouseEnter={() => onActive(set.id)}
              onMouseLeave={() => onActive(null)}
            >
              <title>
                {`Set · ${set.reps} ${set.reps === 1 ? 'repeat' : 'repeats'} · steps ${steps}`}
              </title>
              <rect
                x={x}
                y={rideTop}
                width={Math.max(0.6, barWidth)}
                height={rideBottom - rideTop}
                rx={3}
                fill={selected ? SELECTED_FILL : '#d6dbe4'}
              />
              {set.groups
                .filter((group) =>
                  group.steps.some(
                    (step) => step.targetWatts === set.effortTarget
                  )
                )
                .flatMap((group) =>
                  group.parts.map((part) => (
                    <line
                      key={part.id}
                      x1={rx(part.startSeconds)}
                      x2={rx(part.startSeconds)}
                      y1={rideTop + 4}
                      y2={rideBottom - 4}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                  ))
                )}
              {set.stops.map((stop) => (
                <rect
                  key={stop.id}
                  x={rx(stop.startSeconds)}
                  y={rideTop}
                  width={Math.max(
                    0.6,
                    rx(stop.endSeconds) - rx(stop.startSeconds)
                  )}
                  height={rideBottom - rideTop}
                  fill={`url(#${hatchId})`}
                />
              ))}
              {label(
                `${steps} · ${set.reps}×`,
                x,
                barWidth,
                selected,
                `${set.reps}×`
              )}
            </g>
          );
        })}

        {bars.map(({ group, part, startSeconds, endSeconds, ids, outside }) => {
          const x = rx(startSeconds);
          const barWidth = rx(endSeconds) - x;
          // What is left beside a dense set is not part of it.
          const selected = lit(group.key, outside ? null : group.setId);
          return (
            <g
              key={`${part.id}-${ids[0]}`}
              data-testid={`ride-part-${part.id}`}
              onMouseEnter={() => onActive(group.key)}
              onMouseLeave={() => onActive(null)}
            >
              <title>
                {`Step ${stepIdsText(group.ids)} · ${group.steps[0]?.name || 'Planned step'} · ${timing(part.startSeconds, part.endSeconds)} · ${part.confidence} confidence`}
              </title>
              <rect
                x={x}
                y={rideTop}
                width={Math.max(0.6, barWidth)}
                height={rideBottom - rideTop}
                rx={3}
                fill={selected ? SELECTED_FILL : '#dfe4ed'}
              />
              {label(
                stepIdsText(ids),
                x,
                barWidth,
                selected,
                ids.length > 1 ? `${ids[0]}+` : undefined
              )}
            </g>
          );
        })}

        {[...model.stops, ...model.unmatched]
          .filter((part) => !dense.some((set) => set.stops.includes(part)))
          .map((part) => {
            const kind = planned
              ? UNMATCHED_SEGMENT_LABEL[part.type]
              : DETECTED_SEGMENT_LABEL[part.type];
            return (
              <g
                key={part.id}
                data-testid={`ride-segment-${part.id}`}
                onMouseEnter={() => onActive(`stop-${part.id}`)}
                onMouseLeave={() => onActive(null)}
              >
                <title>
                  {planned && part.type !== 'interruption'
                    ? `${kind} · unmatched · ${timing(part.startSeconds, part.endSeconds)}`
                    : `${kind} · ${timing(part.startSeconds, part.endSeconds)}`}
                </title>
                <rect
                  x={rx(part.startSeconds)}
                  y={rideTop}
                  width={Math.max(
                    0.6,
                    rx(part.endSeconds) - rx(part.startSeconds)
                  )}
                  height={rideBottom - rideTop}
                  fill={
                    part.type === 'interruption'
                      ? `url(#${hatchId})`
                      : '#2563eb'
                  }
                  fillOpacity={part.type === 'interruption' ? 1 : 0.3}
                />
              </g>
            );
          })}
      </g>
    </svg>
  );
}
