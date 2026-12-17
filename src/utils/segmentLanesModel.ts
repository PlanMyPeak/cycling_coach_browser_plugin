/**
 * The rules behind the detected-segment lanes above the activity profile:
 * the planned workout on the PLAN lane, what PlanMyPeak detected on the RIDE
 * lane, and how one maps to the other, as PlanMyPeak's activity review
 * draws them.
 *
 * A detected segment names the planned steps it was matched to. Segments
 * naming the same steps form one group; a group's ride time is shared among
 * its steps by their planned length, which is also how the plan's bars move
 * onto the ride ("Matched to ride"). A repeated block of the plan becomes a
 * set, and a set too dense to draw rep by rep is drawn as one bar.
 */

import type {
  ActivityProfile,
  DetectedSegment,
  PlanRepeat,
  PlanStep,
} from '@/utils/activityProfileModel';

export type MatchConfidence = DetectedSegment['confidence'];

export interface LaneGroup {
  /** The matched step numbers, sorted and joined. */
  key: string;
  ids: number[];
  steps: PlanStep[];
  /** In ride order. */
  parts: DetectedSegment[];
  startSeconds: number;
  endSeconds: number;
  /** The lowest of its parts'. */
  confidence: MatchConfidence;
  /** The repeat set its first step belongs to. */
  setId: string | null;
}

export interface RepeatSet {
  id: string;
  steps: PlanStep[];
  groups: LaneGroup[];
  reps: number;
  /** The set's highest target: the steps at it are its efforts. */
  effortTarget: number;
  /** Where the set's own steps were ridden; null when none was detected. */
  startSeconds: number | null;
  endSeconds: number | null;
  stops: DetectedSegment[];
}

export interface LaneModel {
  steps: PlanStep[];
  groups: LaneGroup[];
  sets: RepeatSet[];
  stops: DetectedSegment[];
  /** Riding matched to no planned step. */
  unmatched: DetectedSegment[];
  planAvailable: boolean;
}

/** One planned step's share of a detected part, on the ride's clock. */
export interface StepShare {
  step: PlanStep;
  startSeconds: number;
  endSeconds: number;
}

function lowestConfidence(parts: readonly DetectedSegment[]): MatchConfidence {
  return parts.some((part) => part.confidence === 'low')
    ? 'low'
    : parts.some((part) => part.confidence === 'medium')
      ? 'medium'
      : 'high';
}

/**
 * Each planned step's place on the ride: every part of a group is shared
 * among the group's steps by their planned length, so a merged or split
 * detection still puts every step somewhere, and a stop is never counted
 * as a step's time.
 */
export function stepSharesOnRide(groups: readonly LaneGroup[]): StepShare[] {
  return groups.flatMap((group) => {
    const planned = group.steps.reduce(
      (sum, step) => sum + step.endSeconds - step.startSeconds,
      0
    );
    if (planned <= 0) return [];
    return group.parts.flatMap((part) => {
      let clock = part.startSeconds;
      return group.steps.map((step) => {
        const startSeconds = clock;
        clock +=
          ((part.endSeconds - part.startSeconds) *
            (step.endSeconds - step.startSeconds)) /
          planned;
        return { step, startSeconds, endSeconds: clock };
      });
    });
  });
}

function within(
  part: DetectedSegment,
  start: number | null,
  end: number | null
): boolean {
  return (
    start !== null &&
    end !== null &&
    part.startSeconds >= start &&
    part.endSeconds <= end
  );
}

export function buildLaneModel(profile: ActivityProfile): LaneModel {
  const detected = profile.detectedSegments ?? [];
  const steps = profile.plan?.steps ?? [];
  const repeats: PlanRepeat[] = profile.plan?.repeats ?? [];
  const stops = detected.filter((part) => part.type === 'interruption');
  const unmatched = detected.filter(
    (part) => part.type !== 'interruption' && part.plannedStepIds.length === 0
  );

  const byKey = new Map<string, DetectedSegment[]>();
  for (const part of detected) {
    if (part.type === 'interruption' || part.plannedStepIds.length === 0) {
      continue;
    }
    const key = [...new Set(part.plannedStepIds)]
      .sort((a, b) => a - b)
      .join(',');
    byKey.set(key, [...(byKey.get(key) ?? []), part]);
  }
  const groups: LaneGroup[] = [...byKey.entries()]
    .map(([key, parts]) => {
      const ids = key.split(',').map(Number);
      const sorted = [...parts].sort((a, b) => a.startSeconds - b.startSeconds);
      return {
        key,
        ids,
        steps: steps.filter((step) => ids.includes(step.number)),
        parts: sorted,
        startSeconds: Math.min(...sorted.map((part) => part.startSeconds)),
        endSeconds: Math.max(...sorted.map((part) => part.endSeconds)),
        confidence: lowestConfidence(sorted),
        setId: null as string | null,
      };
    })
    .sort((a, b) => a.startSeconds - b.startSeconds);

  const shares = stepSharesOnRide(groups);
  const sets: RepeatSet[] = repeats.map((repeat) => {
    const id = `set-${repeat.firstStep}`;
    const members = steps.filter(
      (step) =>
        step.number >= repeat.firstStep && step.number <= repeat.lastStep
    );
    const memberGroups = groups.filter((group) =>
      members.some((step) => step.number === group.ids[0])
    );
    for (const group of memberGroups) group.setId = id;
    // Timed by its own steps, wherever they were detected: a group can also
    // hold a step from before or after the set.
    const own = shares.filter(
      (share) =>
        share.step.number >= repeat.firstStep &&
        share.step.number <= repeat.lastStep
    );
    const startSeconds = own.length
      ? Math.min(...own.map((share) => share.startSeconds))
      : null;
    const endSeconds = own.length
      ? Math.max(...own.map((share) => share.endSeconds))
      : null;
    return {
      id,
      steps: members,
      groups: memberGroups,
      reps: repeat.reps,
      effortTarget: Math.max(...members.map((step) => step.targetWatts)),
      startSeconds,
      endSeconds,
      stops: stops.filter((stop) => within(stop, startSeconds, endSeconds)),
    };
  });

  return {
    steps,
    groups,
    sets: sets.filter((set) => set.steps.length > 0),
    stops,
    unmatched,
    planAvailable: profile.plan !== null,
  };
}

/**
 * The sets drawn as one bar: those whose detected parts are mostly
 * narrower than `minWidth` at the drawn scale.
 */
export function denseSets(
  model: LaneModel,
  widthOf: (startSeconds: number, endSeconds: number) => number,
  minWidth = 22
): RepeatSet[] {
  return model.sets.filter((set) => {
    const parts = set.groups.flatMap((group) => group.parts);
    return (
      set.startSeconds !== null &&
      set.endSeconds !== null &&
      parts.length > 0 &&
      parts.filter(
        (part) => widthOf(part.startSeconds, part.endSeconds) < minWidth
      ).length >
        parts.length / 2
    );
  });
}

/** One bar on the RIDE lane: a detected part, or what is left of it beside a dense set. */
export interface RideLaneBar {
  group: LaneGroup;
  part: DetectedSegment;
  startSeconds: number;
  endSeconds: number;
  ids: number[];
  /** The steps left outside a dense set; null for a part drawn as detected. */
  outside: PlanStep[] | null;
}

/**
 * The RIDE lane's step bars. A dense set's bar stands in for its own steps;
 * a part that also holds steps outside the set keeps a bar for those, so no
 * riding is lost or drawn twice.
 */
export function rideBars(
  model: LaneModel,
  dense: readonly RepeatSet[]
): RideLaneBar[] {
  const denseIds = new Set(dense.map((set) => set.id));
  const denseSteps = new Set(
    dense.flatMap((set) => set.steps.map((step) => step.number))
  );
  return model.groups.flatMap((group) =>
    group.parts.flatMap((part): RideLaneBar[] => {
      const shares = stepSharesOnRide([{ ...group, parts: [part] }]);
      const isOutside = (index: number): boolean =>
        !denseSteps.has(shares[index].step.number);
      if (shares.every((_, index) => isOutside(index))) {
        return group.setId !== null && denseIds.has(group.setId)
          ? []
          : [
              {
                group,
                part,
                startSeconds: part.startSeconds,
                endSeconds: part.endSeconds,
                ids: group.ids,
                outside: null,
              },
            ];
      }
      const runs: StepShare[][] = [];
      shares.forEach((share, index) => {
        if (!isOutside(index)) return;
        if (index > 0 && isOutside(index - 1))
          runs[runs.length - 1].push(share);
        else runs.push([share]);
      });
      return runs.map((run) => ({
        group,
        part,
        startSeconds: run[0].startSeconds,
        endSeconds: run[run.length - 1].endSeconds,
        ids: run.map((share) => share.step.number),
        outside: run.map((share) => share.step),
      }));
    })
  );
}
