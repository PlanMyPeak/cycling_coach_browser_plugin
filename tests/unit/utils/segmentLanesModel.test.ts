import { describe, expect, it } from 'vitest';

import type {
  ActivityProfile,
  DetectedSegment,
  PlanStep,
} from '@/utils/activityProfileModel';
import {
  buildLaneModel,
  denseSets,
  rideBars,
  stepSharesOnRide,
} from '@/utils/segmentLanesModel';

function planStep(
  number: number,
  startSeconds: number,
  endSeconds: number,
  targetWatts: number,
  zone = 2
): PlanStep {
  return {
    number,
    name: `Step ${number}`,
    startSeconds,
    endSeconds,
    targetWatts,
    zone,
  };
}

function part(
  id: number,
  startSeconds: number,
  endSeconds: number,
  plannedStepIds: number[],
  extra: Partial<DetectedSegment> = {}
): DetectedSegment {
  return {
    id,
    type: 'work',
    startSeconds,
    endSeconds,
    plannedStepIds,
    confidence: 'high',
    ...extra,
  };
}

// Warm-up, then 2 × (hard 60 s, easy 60 s), then cool-down.
const STEPS = [
  planStep(1, 0, 600, 120, 1),
  planStep(2, 600, 660, 300, 5),
  planStep(3, 660, 720, 100, 1),
  planStep(4, 720, 780, 300, 5),
  planStep(5, 780, 840, 100, 1),
  planStep(6, 840, 1200, 110, 1),
];

function profile(
  detected: DetectedSegment[],
  withPlan = true
): ActivityProfile {
  return {
    bucketSeconds: 5,
    startSeconds: 0,
    durationSeconds: 1200,
    power: null,
    heartRate: null,
    cadence: null,
    elevation: null,
    temperature: null,
    ftpWatts: 250,
    plannedSteps: [],
    zoneLegend: [],
    detectedSegments: detected,
    detectedSegmentsPlanned: withPlan,
    plan: withPlan
      ? { steps: STEPS, repeats: [{ firstStep: 2, lastStep: 5, reps: 2 }] }
      : null,
  };
}

const DETECTED = [
  part(1, 30, 640, [1]),
  part(2, 640, 700, [2]),
  part(3, 700, 760, [3], { confidence: 'medium' }),
  part(4, 760, 900, [4, 5]),
  part(5, 900, 910, [], { type: 'interruption' }),
  part(6, 910, 1190, [6]),
  part(7, 1190, 1200, [], { type: 'other' }),
];

describe('segmentLanesModel', () => {
  it('should group detected parts by the steps they matched, in ride order', () => {
    const model = buildLaneModel(profile(DETECTED));

    expect(model.planAvailable).toBe(true);
    expect(model.groups.map((group) => group.key)).toEqual([
      '1',
      '2',
      '3',
      '4,5',
      '6',
    ]);
    expect(model.groups[3]).toMatchObject({
      ids: [4, 5],
      startSeconds: 760,
      endSeconds: 900,
      setId: 'set-2',
    });
    expect(model.stops.map((stop) => stop.id)).toEqual([5]);
    expect(model.unmatched.map((other) => other.id)).toEqual([7]);
  });

  it('should time a repeat set by its own steps and find its efforts', () => {
    const [set] = buildLaneModel(profile(DETECTED)).sets;

    expect(set).toMatchObject({
      id: 'set-2',
      reps: 2,
      effortTarget: 300,
      startSeconds: 640,
      endSeconds: 900,
    });
    expect(set.steps.map((step) => step.number)).toEqual([2, 3, 4, 5]);
    expect(set.groups.map((group) => group.key)).toEqual(['2', '3', '4,5']);
  });

  it('should share a merged part among its steps by their planned length', () => {
    const model = buildLaneModel(profile(DETECTED));
    const shares = stepSharesOnRide(
      model.groups.filter((g) => g.key === '4,5')
    );

    expect(shares).toEqual([
      { step: STEPS[3], startSeconds: 760, endSeconds: 830 },
      { step: STEPS[4], startSeconds: 830, endSeconds: 900 },
    ]);
  });

  it('should keep a group at its lowest confidence', () => {
    const model = buildLaneModel(
      profile([
        part(1, 0, 100, [1]),
        part(2, 100, 200, [1], { confidence: 'low' }),
      ])
    );

    expect(model.groups[0].confidence).toBe('low');
  });

  it('should draw a set as one bar when most of its parts are too narrow', () => {
    const model = buildLaneModel(profile(DETECTED));
    // At 0.1 px a second, every rep part is under 22 px.
    const dense = denseSets(model, (start, end) => (end - start) * 0.1);

    expect(dense.map((set) => set.id)).toEqual(['set-2']);
    const bars = rideBars(model, dense);
    // The set's own parts give way to its bar; the warm-up and cool-down stay.
    expect(bars.map((bar) => bar.part.id)).toEqual([1, 6]);
    expect(denseSets(model, (start, end) => end - start)).toEqual([]);
    expect(rideBars(model, []).map((bar) => bar.part.id)).toEqual([
      1, 2, 3, 4, 6,
    ]);
  });

  it('should keep a bar for the steps a dense set does not hold', () => {
    const model = buildLaneModel(
      profile([part(1, 0, 700, [1, 2]), part(2, 700, 900, [3, 4, 5])])
    );
    const [set] = model.sets;

    const bars = rideBars(model, [set]);

    expect(bars).toHaveLength(1);
    expect(bars[0]).toMatchObject({ ids: [1], startSeconds: 0 });
    expect(bars[0].outside?.map((step) => step.number)).toEqual([1]);
  });

  it('should have only a ride lane without a plan', () => {
    const model = buildLaneModel(
      profile(
        [part(1, 0, 100, []), part(2, 100, 110, [], { type: 'interruption' })],
        false
      )
    );

    expect(model.planAvailable).toBe(false);
    expect(model.steps).toEqual([]);
    expect(model.unmatched.map((other) => other.id)).toEqual([1]);
  });
});
