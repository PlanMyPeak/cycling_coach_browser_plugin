import { describe, expect, it } from 'vitest';

import {
  PROFILE_MAX_BUCKETS,
  averagePowerBetween,
  bpmLabels,
  buildActivityProfile,
  cadenceRange,
  detectedSegmentsOffered,
  expandPlannedWorkout,
  formatElapsed,
  heartRateAxisMax,
  paddedRange,
  plannedBarEdges,
  plannedStepsOf,
  powerAxisMax,
  profileTimeTicks,
  resampleActivityProfile,
  smoothProfileSeries,
  stepIdsText,
  wattGridlines,
  zoneFill,
  zoneHolding,
  zoneLegendOf,
  type DetectedSegment,
  type ProfileRecording,
} from '@/utils/activityProfileModel';

function sample(
  second: number,
  values: Record<string, unknown>
): Record<string, unknown> {
  return { offsetMilliseconds: second * 1000, values };
}

const ZONES = [
  { minimum: 0, label: 'Recovery' },
  { minimum: 140, label: 'Endurance' },
  { minimum: 200, label: null },
  { minimum: 240, label: 'Threshold' },
];

const RECORDING: ProfileRecording = {
  bucketSeconds: 5,
  startSeconds: 10,
  durationSeconds: 20,
  power: [100, 200, null, 300],
  heartRate: null,
  cadence: null,
  elevation: null,
  temperature: null,
};

describe('activityProfileModel', () => {
  describe('resampleActivityProfile', () => {
    it('should average each channel into 5-second buckets', () => {
      const profile = resampleActivityProfile([
        sample(0, { power_watts: 100, heart_rate_bpm: 120 }),
        sample(2, { power_watts: 200, heart_rate_bpm: 121 }),
        sample(5, { power_watts: 300, temperature_celsius: 21.4 }),
        sample(14, { power_watts: 150, cadence: 90 }),
      ]);

      expect(profile).toEqual({
        bucketSeconds: 5,
        startSeconds: 0,
        durationSeconds: 15,
        power: [150, 300, 150],
        heartRate: [120.5, null, null],
        cadence: [null, null, 90],
        elevation: null,
        temperature: [null, 21.4, null],
      });
    });

    it('should crop every channel to where power was produced', () => {
      const profile = resampleActivityProfile([
        sample(0, { power_watts: 0, heart_rate_bpm: 90 }),
        sample(5, { power_watts: 0, heart_rate_bpm: 95 }),
        sample(10, { power_watts: 180, heart_rate_bpm: 120 }),
        sample(15, { power_watts: 220, heart_rate_bpm: 130 }),
        sample(20, { heart_rate_bpm: 110 }),
      ]);

      expect(profile).toMatchObject({
        startSeconds: 10,
        durationSeconds: 10,
        power: [180, 220],
        heartRate: [120, 130],
      });
    });

    it('should keep the whole recording when power never rose above zero', () => {
      const profile = resampleActivityProfile([
        sample(0, { power_watts: 0, heart_rate_bpm: 90 }),
        sample(5, { heart_rate_bpm: 95 }),
      ]);

      expect(profile).toMatchObject({ startSeconds: 0, heartRate: [90, 95] });
    });

    it('should widen the bucket so a long ride stays under the bucket limit', () => {
      const samples = Array.from({ length: 6 * 3600 }, (_, second) =>
        sample(second, { power_watts: 200 })
      );

      const profile = resampleActivityProfile(samples);

      expect(profile?.bucketSeconds).toBe(15);
      expect(profile?.power?.length).toBeLessThanOrEqual(PROFILE_MAX_BUCKETS);
    });

    it('should skip samples in an unexpected shape and non-numeric values', () => {
      const profile = resampleActivityProfile([
        null,
        'x',
        { offsetMilliseconds: -1, values: { power_watts: 999 } },
        { offsetMilliseconds: 0 },
        sample(0, { power_watts: 'fast', heart_rate_bpm: 130 }),
      ]);

      expect(profile?.power).toBeNull();
      expect(profile?.heartRate).toEqual([130]);
    });

    it('should return null when no sample carries a drawn channel', () => {
      expect(resampleActivityProfile([])).toBeNull();
      expect(resampleActivityProfile([sample(0, { speed: 9 })])).toBeNull();
    });
  });

  describe('zones', () => {
    it('should name the ride’s own zones, else PlanMyPeak’s standard six', () => {
      expect(zoneLegendOf(ZONES)).toEqual([
        { zone: 1, name: 'Recovery' },
        { zone: 2, name: 'Endurance' },
        { zone: 3, name: null },
        { zone: 4, name: 'Threshold' },
      ]);
      expect(zoneLegendOf(null)).toHaveLength(6);
      expect(zoneLegendOf(null)[0]).toEqual({ zone: 1, name: 'Z1 Recovery' });
    });

    it('should place watts in the last zone starting at or below them', () => {
      expect(zoneHolding(150, ZONES)).toBe(2);
      expect(zoneHolding(240, ZONES)).toBe(4);
      expect(zoneHolding(-5, ZONES)).toBe(1);
      expect(zoneHolding(150, null)).toBeNull();
      expect(zoneHolding(null, ZONES)).toBeNull();
    });

    it('should colour zones with PlanMyPeak’s heat map, clamped to seven', () => {
      expect(zoneFill(1)).toBe('#a3b1bd');
      expect(zoneFill(4)).toBe('#f7b032');
      expect(zoneFill(9)).toBe('#7f1d1d');
    });
  });

  describe('plannedStepsOf', () => {
    it('should colour a step by the zone holding its middle target and top it at its high target', () => {
      expect(
        plannedStepsOf(
          [
            {
              durationSeconds: 600,
              powerLow: 130,
              powerHigh: 170,
              zone: 2,
              cadenceLow: 85,
              cadenceHigh: 95,
            },
            {
              durationSeconds: 300,
              powerLow: null,
              powerHigh: null,
              zone: 5,
              cadenceLow: null,
              cadenceHigh: null,
            },
            {
              durationSeconds: 0,
              powerLow: 100,
              powerHigh: 100,
              zone: 1,
              cadenceLow: null,
              cadenceHigh: null,
            },
          ],
          ZONES,
          250
        )
      ).toEqual([
        {
          durationSeconds: 600,
          ceilingWatts: 170,
          zone: 2,
          cadenceLow: 85,
          cadenceHigh: 95,
        },
        // No target: the FTP as the top and PlanMyPeak's own zone.
        {
          durationSeconds: 300,
          ceilingWatts: 250,
          zone: 5,
          cadenceLow: null,
          cadenceHigh: null,
        },
      ]);
    });

    it('should lay bars out by planned time, keeping a sprint visible', () => {
      const steps = [
        { durationSeconds: 590, ceilingWatts: 200, zone: 2 },
        { durationSeconds: 1, ceilingWatts: 600, zone: 6 },
        { durationSeconds: 9, ceilingWatts: 100, zone: 1 },
      ].map((step) => ({ ...step, cadenceLow: null, cadenceHigh: null }));

      const edges = plannedBarEdges(steps, 600, 600);

      expect(edges[0]).toEqual({ start: 0, end: 590 });
      expect(edges[1]).toEqual({ start: 590, end: 591 });
    });
  });

  describe('detected segments', () => {
    const SEGMENTS: DetectedSegment[] = [
      {
        id: 1,
        type: 'work',
        startSeconds: 60,
        endSeconds: 360,
        plannedStepIds: [2, 3],
        confidence: 'high',
      },
      {
        id: 2,
        type: 'interruption',
        startSeconds: 400,
        endSeconds: 400,
        plannedStepIds: [],
        confidence: 'low',
      },
    ];

    it('should be offered on a performance report with any, on a compliance report from a score of 6', () => {
      expect(detectedSegmentsOffered(true, null, 2)).toBe(true);
      expect(detectedSegmentsOffered(true, 9, 0)).toBe(false);
      expect(detectedSegmentsOffered(false, 6, 0)).toBe(true);
      expect(detectedSegmentsOffered(false, 5, 3)).toBe(false);
      expect(detectedSegmentsOffered(false, null, 3)).toBe(false);
    });

    it('should show an own review list as PlanMyPeak sent it when no score comes with it', () => {
      expect(detectedSegmentsOffered(false, null, 3, true)).toBe(true);
      expect(detectedSegmentsOffered(false, null, 0, true)).toBe(false);
      expect(detectedSegmentsOffered(false, 5, 3, true)).toBe(false);
    });

    it('should drop unusable times and planned ids on a performance report', () => {
      const input = {
        recording: RECORDING,
        ftpWatts: 250,
        plannedSteps: [],
        plannedStructure: null,
        zones: null,
        detectedSegments: SEGMENTS,
        overallCompliance: null,
      };

      const performance = buildActivityProfile({
        ...input,
        performanceReport: true,
      });
      expect(performance?.detectedSegments).toEqual([
        { ...SEGMENTS[0], plannedStepIds: [] },
      ]);
      expect(performance?.detectedSegmentsPlanned).toBe(false);

      const lowScore = buildActivityProfile({
        ...input,
        performanceReport: false,
        overallCompliance: 4,
      });
      expect(lowScore?.detectedSegments).toBeNull();
    });

    it('should draw no bars without an FTP', () => {
      const profile = buildActivityProfile({
        recording: RECORDING,
        ftpWatts: null,
        plannedStructure: null,
        plannedSteps: [
          {
            durationSeconds: 60,
            powerLow: 100,
            powerHigh: 120,
            zone: 1,
            cadenceLow: null,
            cadenceHigh: null,
          },
        ],
        zones: null,
        detectedSegments: [],
        performanceReport: false,
        overallCompliance: null,
      });

      expect(profile?.plannedSteps).toEqual([]);
    });

    it('should build nothing without a recording', () => {
      expect(
        buildActivityProfile({
          recording: null,
          ftpWatts: 250,
          plannedSteps: [],
          plannedStructure: null,
          zones: null,
          detectedSegments: [],
          performanceReport: false,
          overallCompliance: 8,
        })
      ).toBeNull();
    });

    it('should write planned step ids as PlanMyPeak lists them', () => {
      expect(stepIdsText([])).toBe('—');
      expect(stepIdsText([3])).toBe('3');
      expect(stepIdsText([3, 4, 5])).toBe('3-5');
      expect(stepIdsText([2, 4])).toBe('2, 4');
    });

    it('should average power over a stretch of the activity from the buckets', () => {
      // Buckets start 10 s into the activity.
      expect(averagePowerBetween(RECORDING, 10, 20)).toBe(150);
      expect(averagePowerBetween(RECORDING, 20, 30)).toBe(300);
      expect(averagePowerBetween(RECORDING, 100, 200)).toBeNull();
    });
  });

  describe('smoothProfileSeries', () => {
    it('should take a centred mean and keep gaps as gaps', () => {
      expect(smoothProfileSeries([0, 30, null, 60, 90], 5, 15)).toEqual([
        15,
        15,
        null,
        75,
        75,
      ]);
    });

    it('should leave the series alone when smoothing is off', () => {
      const series = [1, 2, 3];
      expect(smoothProfileSeries(series, 5, 0)).toBe(series);
      expect(smoothProfileSeries(series, 5, 5)).toBe(series);
    });
  });

  describe('axes', () => {
    it('should floor the heart-rate top at 140 and pad the peak by 5%', () => {
      expect(heartRateAxisMax(null)).toBe(140);
      expect(heartRateAxisMax([120, 180])).toBe(190);
      expect(bpmLabels(190)).toEqual([80, 120, 160]);
    });

    it('should size the power axis to the drawn peak, the plan and the FTP', () => {
      // 10% above the peak, on a whole 100 W.
      expect(powerAxisMax([340], [], 250)).toBe(400);
      // A planned target above the ride claims the height.
      expect(powerAxisMax([200], [450], 250)).toBe(500);
      // The FTP sits no higher than 95% of the axis.
      expect(powerAxisMax([150], [], 290)).toBe(400);
      // Nothing drawn: twice the FTP.
      expect(powerAxisMax(null, [], 250)).toBe(500);
      expect(powerAxisMax(null, [], null)).toBe(100);
    });

    it('should space watts gridlines 200 W apart, wider past eight', () => {
      expect(wattGridlines(500)).toEqual([200, 400]);
      expect(wattGridlines(2000)).toEqual([400, 800, 1200, 1600]);
    });

    it('should scale cadence on whole 10 rpm, including planned bands', () => {
      expect(cadenceRange([85, 95], [])).toEqual({ low: 80, high: 100 });
      expect(
        cadenceRange(
          [90],
          [
            {
              durationSeconds: 60,
              ceilingWatts: 200,
              zone: 2,
              cadenceLow: 60,
              cadenceHigh: 70,
            },
          ]
        )
      ).toEqual({ low: 50, high: 100 });
      expect(cadenceRange(null, [])).toEqual({ low: 0, high: 120 });
    });

    it('should pad elevation and temperature so the line never grazes an edge', () => {
      expect(paddedRange([20, 22], 1)).toEqual({ low: 19, high: 23 });
      expect(paddedRange([100, 300], 5)).toEqual({ low: 90, high: 310 });
    });

    it('should place about five time ticks on whole minutes', () => {
      expect(profileTimeTicks(3600)).toEqual([0, 900, 1800, 2700, 3600]);
      expect(profileTimeTicks(1200)).toEqual([0, 300, 600, 900, 1200]);
    });

    it('should format elapsed time as a clock', () => {
      expect(formatElapsed(0)).toBe('0:00');
      expect(formatElapsed(2700)).toBe('45:00');
      expect(formatElapsed(5400)).toBe('1:30:00');
    });
  });

  describe('expandPlannedWorkout', () => {
    const step = (
      name: string,
      minutes: number,
      low: number,
      high: number,
      extra: Record<string, unknown>[] = []
    ): Record<string, unknown> => ({
      name,
      intensityClass: 'active',
      length: { unit: 'minute', value: minutes },
      targets: [
        { type: 'power', minValue: low, maxValue: high, unit: 'percentOfFtp' },
        ...extra,
      ],
    });
    const STRUCTURE = {
      primaryIntensityMetric: 'percentOfFtp',
      primaryLengthMetric: 'duration',
      structure: [
        {
          type: 'step',
          length: { unit: 'repetition', value: 1 },
          steps: [step('Warm up', 10, 50, 60)],
        },
        {
          type: 'repetition',
          length: { unit: 'repetition', value: 3 },
          steps: [
            step('Hard', 5, 100, 110, [
              { type: 'cadence', minValue: 90, maxValue: 100 },
            ]),
            step('Easy', 2, 40, 50),
          ],
        },
      ],
    };

    it('should unroll the plan into numbered steps on the plan clock, with its repeats', () => {
      const workout = expandPlannedWorkout(STRUCTURE, 200, ZONES);

      expect(workout?.steps).toHaveLength(7);
      expect(workout?.steps[0]).toEqual({
        number: 1,
        name: 'Warm up',
        startSeconds: 0,
        endSeconds: 600,
        targetWatts: 110,
        zone: 1,
      });
      expect(workout?.steps[1]).toMatchObject({
        number: 2,
        name: 'Hard',
        startSeconds: 600,
        endSeconds: 900,
        targetWatts: 210,
        zone: 3,
      });
      expect(workout?.repeats).toEqual([
        { firstStep: 2, lastStep: 7, reps: 3 },
      ]);
      // Bars: a band 5% either side of the target, zoned by share of FTP.
      expect(workout?.bars[1]).toMatchObject({
        durationSeconds: 300,
        zone: 4,
        cadenceLow: 90,
        cadenceHigh: 100,
      });
      expect(workout?.bars[1].powerHigh).toBeCloseTo(220.5);
    });

    it('should not place a plan it cannot put in time', () => {
      const distance = {
        structure: [
          {
            type: 'step',
            length: { value: 1 },
            steps: [
              {
                ...step('Far', 1, 50, 60),
                length: { unit: 'kilometer', value: 5 },
              },
            ],
          },
        ],
      };
      const heartRateOnly = {
        structure: [
          {
            type: 'step',
            length: { value: 1 },
            steps: [
              {
                name: 'HR',
                length: { unit: 'minute', value: 5 },
                targets: [{ type: 'heartrate', minValue: 120, maxValue: 130 }],
              },
            ],
          },
        ],
      };

      expect(expandPlannedWorkout(STRUCTURE, null, ZONES)).toBeNull();
      expect(expandPlannedWorkout({ structure: [] }, 200, ZONES)).toBeNull();
      expect(expandPlannedWorkout('nonsense', 200, ZONES)).toBeNull();
      expect(expandPlannedWorkout(distance, 200, ZONES)).toBeNull();
      expect(expandPlannedWorkout(heartRateOnly, 200, ZONES)).toBeNull();
    });

    it('should draw the plan as bars before PlanMyPeak has analysed the ride, and offer it to the lanes', () => {
      const profile = buildActivityProfile({
        recording: RECORDING,
        ftpWatts: 200,
        plannedSteps: null,
        plannedStructure: STRUCTURE,
        zones: ZONES,
        detectedSegments: [],
        performanceReport: false,
        overallCompliance: 7,
      });

      expect(profile?.plannedSteps).toHaveLength(7);
      expect(profile?.plan?.steps).toHaveLength(7);

      const performance = buildActivityProfile({
        recording: RECORDING,
        ftpWatts: 200,
        plannedSteps: [],
        plannedStructure: STRUCTURE,
        zones: ZONES,
        detectedSegments: [],
        performanceReport: true,
        overallCompliance: null,
      });
      // The analysis owns the bars; a performance report maps to no plan.
      expect(performance?.plannedSteps).toEqual([]);
      expect(performance?.plan).toBeNull();
    });
  });
});
