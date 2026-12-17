import { describe, expect, it } from 'vitest';

import type {
  ComparedRide,
  RideEffort,
} from '@/schemas/planMyPeakActivity.schema';
import {
  changePct,
  comparisonAnchor,
  comparisonDescription,
  comparisonKpis,
  decouplingCellTone,
  decouplingReasonText,
  decouplingTier,
  decouplingTrackPosition,
  feedbackEmptyText,
  groupRepeatsInRide,
  isDecouplingShown,
  REPEAT_METRICS,
  availableRepeatMetrics,
  complianceScoreOf,
  defaultRepeatMetricKeys,
  repeatAxisTicks,
  repeatMetricRow,
  repeatTakeaway,
  rideEnvironment,
  activityTss,
  rideKindLabel,
} from '@/utils/activityPanelModel';

function effort(
  id: string,
  startSeconds: number,
  movingSeconds: number,
  zonePosition: number,
  extra: Partial<RideEffort> = {}
): RideEffort {
  return {
    id,
    startSeconds,
    movingSeconds,
    zonePosition,
    avgPowerW: 250,
    normalizedPowerW: null,
    avgHrBpm: 150,
    efficiency: null,
    decouplingPct: null,
    maxHrBpm: null,
    pctFtp: null,
    avgCadenceRpm: null,
    powerCvPct: null,
    hrDrop60sBpm: null,
    ...extra,
  };
}

function session(
  activityId: string,
  workoutDate: string,
  extra: Partial<ComparedRide> = {}
): ComparedRide {
  return {
    activityId,
    workoutDate,
    label: activityId,
    isAnchor: false,
    durationSeconds: 3600,
    avgPowerWatts: null,
    normalizedPowerWatts: null,
    tss: null,
    avgHeartRateBpm: null,
    aerobicDecouplingPct: null,
    ...extra,
  };
}

describe('activityPanelModel', () => {
  describe('decouplingTier', () => {
    it.each([
      [-0.1, 'efficiency_gain'],
      [0, 'good'],
      [4.99, 'good'],
      [5, 'moderate'],
      [9.99, 'moderate'],
      [10, 'concerning'],
    ] as const)('should put %s%% in %s', (pct, tier) => {
      expect(decouplingTier(pct)).toBe(tier);
    });
  });

  describe('isDecouplingShown', () => {
    const available = {
      available: true,
      totalDecayPct: 3,
      firstHalfEf: 1.5,
      secondHalfEf: 1.45,
      direction: 'stable',
      confidence: 'high',
      durationSec: 3600,
      segmentSource: null,
      ftpUnverified: false,
    } as const;

    it('should hide what was never computed', () => {
      expect(isDecouplingShown(null, false)).toBe(false);
    });

    it('should show a measured value whatever the empty-metric setting', () => {
      expect(isDecouplingShown(available, true)).toBe(true);
    });

    it('should hide a metric that could not be measured while empty metrics are hidden', () => {
      expect(
        isDecouplingShown(
          { available: false, suppressedReason: 'no_hr_stream' },
          true
        )
      ).toBe(false);
    });

    it('should show why when empty metrics are shown', () => {
      expect(
        isDecouplingShown(
          { available: false, suppressedReason: 'no_hr_stream' },
          false
        )
      ).toBe(true);
    });

    it('should always show the missing-power reason', () => {
      expect(
        isDecouplingShown(
          { available: false, suppressedReason: 'no_power_or_ftp' },
          true
        )
      ).toBe(true);
    });
  });

  describe('decouplingReasonText', () => {
    it('should fall back to a general sentence for a reason it does not know', () => {
      expect(decouplingReasonText('something_new')).toBe(
        'Aerobic decoupling could not be measured for this workout.'
      );
      expect(decouplingReasonText('no_hr_stream')).toContain('heart-rate');
    });
  });

  describe('groupRepeatsInRide', () => {
    it('should group efforts of one zone within 10% of the shortest, in ride order', () => {
      const groups = groupRepeatsInRide([
        effort('c', 900, 305, 4),
        effort('a', 100, 300, 4),
        effort('b', 500, 330, 4),
      ]);

      expect(groups).toHaveLength(1);
      expect(groups[0]).toMatchObject({
        zonePosition: 4,
        durationSeconds: 300,
      });
      expect(groups[0].efforts.map((entry) => entry.id)).toEqual([
        'a',
        'b',
        'c',
      ]);
    });

    it('should not chain: the window is anchored on the shortest effort', () => {
      const groups = groupRepeatsInRide([
        effort('a', 0, 300, 4),
        effort('b', 400, 329, 4),
        effort('c', 800, 360, 4),
      ]);

      expect(groups).toHaveLength(1);
      expect(groups[0].efforts.map((entry) => entry.id)).toEqual(['a', 'b']);
    });

    it('should keep zones apart and drop an effort with no repeat', () => {
      const groups = groupRepeatsInRide([
        effort('a', 0, 300, 4),
        effort('b', 400, 300, 5),
        effort('c', 800, 1200, 3),
      ]);

      expect(groups).toEqual([]);
    });

    it('should put the longest repeats first, the earlier group first on a tie', () => {
      const groups = groupRepeatsInRide([
        effort('s1', 0, 60, 6),
        effort('s2', 100, 60, 6),
        effort('l1', 300, 600, 4),
        effort('l2', 1000, 600, 4),
        effort('t1', 2000, 60, 5),
        effort('t2', 2100, 60, 5),
      ]);

      expect(groups.map((group) => group.efforts[0].id)).toEqual([
        'l1',
        's1',
        't1',
      ]);
    });
  });

  describe('repeat metrics', () => {
    const metric = (key: string): (typeof REPEAT_METRICS)[number] =>
      REPEAT_METRICS.find(
        (entry) => entry.key === key
      ) as (typeof REPEAT_METRICS)[number];

    it('should start from normalised power when any repeat has it, else average power, then heart rate and efficiency', () => {
      const [withNp] = groupRepeatsInRide([
        effort('a', 0, 300, 4, { normalizedPowerW: 260, efficiency: 1.7 }),
        effort('b', 400, 300, 4),
      ]);
      const [without] = groupRepeatsInRide([
        effort('a', 0, 300, 4),
        effort('b', 400, 300, 4),
      ]);

      expect(defaultRepeatMetricKeys(withNp)).toEqual([
        'normalizedPower',
        'avgHr',
        'efficiency',
      ]);
      expect(defaultRepeatMetricKeys(without)).toEqual(['avgPower', 'avgHr']);
    });

    it('should offer only the metrics some repeat recorded', () => {
      const [group] = groupRepeatsInRide([
        effort('a', 0, 300, 4, { hrDrop60sBpm: 20 }),
        effort('b', 400, 300, 4),
      ]);

      expect(availableRepeatMetrics(group).map((entry) => entry.key)).toEqual([
        'avgPower',
        'avgHr',
        'hrDrop',
      ]);
    });

    it('should read a metric first to last with its range, change and tone', () => {
      const [group] = groupRepeatsInRide([
        effort('a', 0, 300, 4, { avgHrBpm: 150 }),
        effort('b', 400, 300, 4, { avgHrBpm: 140 }),
        effort('c', 800, 300, 4, { avgHrBpm: 162 }),
      ]);

      expect(repeatMetricRow(group, metric('avgHr'))).toMatchObject({
        values: [150, 140, 162],
        first: 150,
        last: 162,
        low: 140,
        high: 162,
        delta: 12,
        changePct: 8,
        tone: 'watch',
      });
    });

    it('should tone a fall the other way round, keep watch as watch and leave noise and cadence untoned', () => {
      const [group] = groupRepeatsInRide([
        effort('a', 0, 300, 4, {
          avgPowerW: 300,
          avgHrBpm: 160,
          decouplingPct: 5,
          avgCadenceRpm: 90,
        }),
        effort('b', 400, 300, 4, {
          avgPowerW: 280,
          avgHrBpm: 150,
          decouplingPct: 2,
          avgCadenceRpm: 100,
        }),
        effort('c', 800, 300, 4, {
          avgPowerW: 299,
          avgHrBpm: 150,
          decouplingPct: 2,
          avgCadenceRpm: 100,
        }),
      ]);

      expect(repeatMetricRow(group, metric('avgPower')).tone).toBe('muted');
      expect(repeatMetricRow(group, metric('avgHr')).tone).toBe('watch');
      expect(repeatMetricRow(group, metric('decoupling')).tone).toBe('good');
      expect(repeatMetricRow(group, metric('cadence')).tone).toBe('muted');
    });

    it('should name the first, last and quarter repeats once each', () => {
      expect(repeatAxisTicks(2)).toEqual([1, 2]);
      expect(repeatAxisTicks(3)).toEqual([1, 2, 3]);
      expect(repeatAxisTicks(9)).toEqual([1, 2, 5, 7, 9]);
      expect(repeatAxisTicks(4)).toEqual([1, 2, 3, 4]);
      expect(repeatAxisTicks(0)).toEqual([]);
    });
  });

  describe('compliance', () => {
    it('should place a ride indoors or outdoors only when its kind says so', () => {
      expect(rideEnvironment('bike:indoor')).toBe('indoor');
      expect(rideEnvironment('bike:virtual')).toBe('indoor');
      expect(rideEnvironment('bike:road')).toBe('outdoor');
      expect(rideEnvironment('bike:gravel')).toBe('outdoor');
      expect(rideEnvironment('bike:track')).toBeNull();
      expect(rideEnvironment('run')).toBeNull();
      expect(rideEnvironment(null)).toBeNull();
    });

    it('should accept only a whole score from 0 to 10', () => {
      expect(complianceScoreOf(0)).toBe(0);
      expect(complianceScoreOf(10)).toBe(10);
      expect(complianceScoreOf(7.5)).toBeNull();
      expect(complianceScoreOf(11)).toBeNull();
      expect(complianceScoreOf(-1)).toBeNull();
      expect(complianceScoreOf(null)).toBeNull();
    });
  });

  describe('repeatTakeaway', () => {
    it('should report heart rate first to last, mean power and the efficiency change', () => {
      const [group] = groupRepeatsInRide([
        effort('a', 0, 300, 4, {
          avgPowerW: 240,
          avgHrBpm: 150,
          efficiency: 2,
        }),
        effort('b', 400, 300, 4, { avgPowerW: 250, avgHrBpm: 156 }),
        effort('c', 800, 300, 4, {
          avgPowerW: 260,
          avgHrBpm: 162,
          efficiency: 1.8,
        }),
      ]);

      const takeaway = repeatTakeaway(group);

      expect(takeaway).toMatchObject({
        firstHrBpm: 150,
        lastHrBpm: 162,
        meanPowerW: 250,
      });
      expect(takeaway?.efficiencyChangePct).toBeCloseTo(-10);
    });

    it('should say nothing without heart rate on both ends', () => {
      const [group] = groupRepeatsInRide([
        effort('a', 0, 300, 4),
        effort('b', 400, 300, 4, { avgHrBpm: null }),
      ]);

      expect(repeatTakeaway(group)).toBeNull();
    });
  });

  describe('changePct', () => {
    it('should be the change as a share of the first value', () => {
      expect(changePct(200, 250)).toBe(25);
      expect(changePct(200, null)).toBeNull();
      expect(changePct(0, 10)).toBeNull();
    });
  });

  describe('comparison', () => {
    const sessions = [
      session('old', '2026-09-01', {
        avgPowerWatts: 200,
        avgHeartRateBpm: 150,
        aerobicDecouplingPct: 6,
      }),
      session('mid', '2026-10-01', {
        avgPowerWatts: 220,
        avgHeartRateBpm: 150,
      }),
      session('now', '2026-11-01', {
        isAnchor: true,
        avgPowerWatts: 231,
        avgHeartRateBpm: 151,
        aerobicDecouplingPct: 4,
      }),
    ];

    it('should take the marked session as this ride, else the last', () => {
      expect(comparisonAnchor(sessions)?.activityId).toBe('now');
      expect(
        comparisonAnchor(
          sessions.map((entry) => ({ ...entry, isAnchor: false }))
        )?.activityId
      ).toBe('now');
      expect(comparisonAnchor([])).toBeNull();
    });

    it('should set this ride against the mean of the earlier rides that recorded the value', () => {
      const kpis = comparisonKpis(sessions);
      const power = kpis.find((kpi) => kpi.key === 'avgPower');
      const decoupling = kpis.find((kpi) => kpi.key === 'decoupling');

      expect(power).toMatchObject({
        value: 231,
        baseline: 210,
        delta: 21,
        tone: 'better',
      });
      // One earlier ride recorded it; lower is better.
      expect(decoupling).toMatchObject({
        baseline: 6,
        delta: -2,
        tone: 'better',
      });
    });

    it('should call a change within 2% of the baseline neutral', () => {
      const hr = comparisonKpis(sessions).find((kpi) => kpi.key === 'avgHr');

      expect(hr).toMatchObject({ delta: 1, tone: 'neutral' });
    });

    it('should read a rise in heart rate as worse', () => {
      const hr = comparisonKpis([
        sessions[0],
        { ...sessions[2], avgHeartRateBpm: 160 },
      ]).find((kpi) => kpi.key === 'avgHr');

      expect(hr?.tone).toBe('worse');
    });

    it('should leave decoupling out when this ride has none, and keep a value no earlier ride recorded', () => {
      const kpis = comparisonKpis([
        session('old', '2026-09-01'),
        session('now', '2026-11-01', { isAnchor: true, avgPowerWatts: 230 }),
      ]);

      expect(kpis.map((kpi) => kpi.key)).not.toContain('decoupling');
      expect(kpis.find((kpi) => kpi.key === 'avgPower')).toMatchObject({
        value: 230,
        baseline: null,
        delta: null,
        tone: 'neutral',
      });
    });

    it('should tone a decoupling cell only beyond three points', () => {
      expect(decouplingCellTone(2.9)).toBe('neutral');
      expect(decouplingCellTone(3)).toBe('worse');
      expect(decouplingCellTone(-3.5)).toBe('better');
      expect(decouplingCellTone(null)).toBe('neutral');
    });
  });

  describe('decouplingTrackPosition', () => {
    it('should place a value in its third of the track, kept off the ends', () => {
      expect(decouplingTrackPosition(5)).toBeCloseTo(100 / 3);
      expect(decouplingTrackPosition(7.5)).toBeCloseTo(50);
      expect(decouplingTrackPosition(10)).toBeCloseTo(200 / 3);
      expect(decouplingTrackPosition(2.5)).toBeCloseTo(100 / 6);
      expect(decouplingTrackPosition(-20)).toBe(2);
      expect(decouplingTrackPosition(40)).toBe(98);
    });
  });

  describe('comparisonDescription', () => {
    it('should name the session and how many earlier rides it is measured against', () => {
      const ride = (isAnchor: boolean): ComparedRide => ({
        activityId: isAnchor ? 'now' : 'old',
        workoutDate: '2026-12-10',
        label: 'Sweet spot 3 x 15',
        isAnchor,
        durationSeconds: null,
        avgPowerWatts: null,
        normalizedPowerWatts: null,
        tss: null,
        avgHeartRateBpm: null,
        aerobicDecouplingPct: null,
      });
      expect(comparisonDescription([ride(false), ride(true)])).toMatch(
        /^Sweet spot 3 x 15 versus the last 1 time it was ridden, over 12 months\./
      );
      expect(comparisonDescription([])).toMatch(/^How this ride compares/);
    });
  });

  describe('feedbackEmptyText', () => {
    const ride = { isCompleted: true, isAnalyzable: true };

    it.each([
      ['awaiting_selection', ride, /Pick the one you think is better/],
      ['pending', ride, /Generating AI feedback/],
      ['failed', ride, /could not be generated/],
      ['analysis_only', ride, /compliance analysis only/],
      [
        'none',
        { ...ride, isCompleted: false },
        /once the workout is completed/,
      ],
      ['none', { ...ride, isAnalyzable: false }, /power stream and an FTP/],
      ['none', ride, /No AI feedback has been generated/],
    ] as const)('should explain %s', (status, activity, text) => {
      expect(feedbackEmptyText(status, activity)).toMatch(text);
    });
  });
});

describe('rideKindLabel', () => {
  it('should label a known cycling kind as PlanMyPeak does', () => {
    expect(rideKindLabel('bike:indoor')).toBe('Indoor cycling');
    expect(rideKindLabel('bike:e_bike')).toBe('E-bike');
  });

  it('should label nothing for no kind, an unknown kind or another sport', () => {
    expect(rideKindLabel(null)).toBeNull();
    expect(rideKindLabel('bike:other')).toBeNull();
    expect(rideKindLabel('run:trail')).toBeNull();
  });
});

describe('activityTss', () => {
  const none = {
    loadTss: null,
    actualTss: null,
    completedLoad: null,
    plannedTss: null,
  };

  it('should prefer the resolved load, then the provider, then the completed load, then the plan', () => {
    expect(
      activityTss({
        loadTss: 84,
        actualTss: 80,
        completedLoad: { available: true, completedLoadTss: 78 },
        plannedTss: 90,
      })
    ).toBe(84);
    expect(activityTss({ ...none, actualTss: 80, plannedTss: 90 })).toBe(80);
    expect(
      activityTss({
        ...none,
        completedLoad: { available: true, completedLoadTss: 78 },
        plannedTss: 90,
      })
    ).toBe(78);
    expect(activityTss({ ...none, plannedTss: 90 })).toBe(90);
  });

  it('should skip a completed load that is not available, and say nothing with no figure', () => {
    expect(
      activityTss({
        ...none,
        completedLoad: { available: false, completedLoadTss: 78 },
      })
    ).toBeNull();
    expect(activityTss(none)).toBeNull();
  });
});
