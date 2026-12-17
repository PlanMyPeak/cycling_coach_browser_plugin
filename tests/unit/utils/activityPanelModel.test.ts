import { describe, expect, it } from 'vitest';

import type {
  ComparedRide,
  RideEffort,
} from '@/schemas/planMyPeakActivity.schema';
import {
  changePct,
  comparisonAnchor,
  comparisonKpis,
  decouplingCellTone,
  decouplingReasonText,
  decouplingTier,
  feedbackEmptyText,
  groupRepeatsInRide,
  isDecouplingShown,
  repeatPowerMetric,
  repeatTakeaway,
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

  describe('repeatPowerMetric', () => {
    it('should use normalised power when any repeat has it, else average power', () => {
      const [withNp] = groupRepeatsInRide([
        effort('a', 0, 300, 4, { normalizedPowerW: 260 }),
        effort('b', 400, 300, 4),
      ]);
      const [without] = groupRepeatsInRide([
        effort('a', 0, 300, 4),
        effort('b', 400, 300, 4),
      ]);

      expect(repeatPowerMetric(withNp)).toBe('normalizedPowerW');
      expect(repeatPowerMetric(without)).toBe('avgPowerW');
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

  describe('feedbackEmptyText', () => {
    const ride = { isCompleted: true, isAnalyzable: true };

    it.each([
      ['awaiting_selection', ride, /waiting for the coach to choose/],
      ['pending', ride, /being prepared/],
      ['failed', ride, /could not be generated/],
      ['analysis_only', ride, /too old/],
      [
        'none',
        { ...ride, isCompleted: false },
        /once the workout is completed/,
      ],
      ['none', { ...ride, isAnalyzable: false }, /power stream and an FTP/],
      ['none', ride, /No feedback has been generated/],
    ] as const)('should explain %s', (status, activity, text) => {
      expect(feedbackEmptyText(status, activity)).toMatch(text);
    });
  });
});
