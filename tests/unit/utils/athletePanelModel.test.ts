import { describe, expect, it } from 'vitest';

import type {
  PlanMyPeakAthleteLoadDay,
  PlanMyPeakAthleteWeek,
} from '@/schemas/planMyPeakAthlete.schema';
import {
  FORM_ZONE_LABEL,
  fitnessChange,
  fitnessSummary,
  formZone,
  isoWeekMonday,
  localToday,
  progressRows,
  recentLoadStats,
  restingHeartRateSummary,
  shiftCalendarDate,
  trendPath,
  weekRangeLabel,
} from '@/utils/athletePanelModel';

function loadDay(
  date: string,
  ctl: number,
  extra: Partial<PlanMyPeakAthleteLoadDay> = {}
): PlanMyPeakAthleteLoadDay {
  return { date, ctl, atl: ctl + 4, tsb: -4, warmUp: false, ...extra };
}

function week(
  isoWeek: string,
  completedTss: number,
  plannedTss: number,
  extra: Partial<PlanMyPeakAthleteWeek> = {}
): PlanMyPeakAthleteWeek {
  return {
    isoWeek,
    completedTss,
    plannedTss,
    durationSeconds: 0,
    plannedDurationSeconds: null,
    activityCount: 0,
    plannedActivityCount: null,
    distanceMeters: null,
    energyKilojoules: null,
    ...extra,
  };
}

describe('athletePanelModel', () => {
  describe('shiftCalendarDate', () => {
    it.each([
      ['2026-12-16', -7, '2026-12-09'],
      ['2026-03-01', -1, '2026-02-28'],
      ['2026-12-31', 1, '2027-01-01'],
    ])('should shift %s by %i days to %s', (date, days, expected) => {
      expect(shiftCalendarDate(date, days)).toBe(expected);
    });

    it('should return an unparsable date unchanged', () => {
      expect(shiftCalendarDate('today', 1)).toBe('today');
    });
  });

  describe('localToday', () => {
    const now = new Date('2026-12-15T20:30:00Z');

    it("should use the athlete's time zone", () => {
      expect(localToday(now, 'Australia/Sydney')).toBe('2026-12-16');
      expect(localToday(now, 'America/Los_Angeles')).toBe('2026-12-15');
    });

    it('should fall back to a valid date for an unknown or missing zone', () => {
      expect(localToday(now, 'Not/AZone')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(localToday(now, null)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('fitnessSummary', () => {
    const days = Array.from({ length: 40 }, (_, index) =>
      loadDay(shiftCalendarDate('2026-12-16', index - 39), 20 + index)
    );

    it('should take the latest day on or before today and the day 7 days earlier', () => {
      const summary = fitnessSummary(days, '2026-12-16');

      expect(summary.today?.date).toBe('2026-12-16');
      expect(summary.weekAgo?.date).toBe('2026-12-09');
      expect(fitnessChange(summary, 'ctl')).toBe(7);
    });

    it('should keep the last 28 days, oldest first, for the trend', () => {
      const summary = fitnessSummary(days, '2026-12-16');

      expect(summary.recent).toHaveLength(28);
      expect(summary.recent[0].date).toBe('2026-11-19');
      expect(summary.recent[27].date).toBe('2026-12-16');
    });

    it("should ignore days after the athlete's today", () => {
      const summary = fitnessSummary(days, '2026-12-14');

      expect(summary.today?.date).toBe('2026-12-14');
    });

    it('should sort an unordered series', () => {
      const summary = fitnessSummary([...days].reverse(), '2026-12-16');

      expect(summary.today?.date).toBe('2026-12-16');
    });

    it('should report no change when the day 7 days earlier is missing', () => {
      const summary = fitnessSummary(days.slice(-3), '2026-12-16');

      expect(summary.weekAgo).toBeNull();
      expect(fitnessChange(summary, 'ctl')).toBeNull();
    });

    it('should be empty for an empty series', () => {
      expect(fitnessSummary([], '2026-12-16')).toEqual({
        today: null,
        weekAgo: null,
        recent: [],
      });
    });
  });

  describe('formZone', () => {
    it.each([
      [-31, 'highRisk'],
      [-30, 'productive'],
      [-11, 'productive'],
      [-10, 'greyZone'],
      [-3, 'greyZone'],
      [5, 'greyZone'],
      [5.1, 'fresh'],
    ] as const)('should place a form of %f in %s', (tsb, zone) => {
      expect(formZone(tsb)).toBe(zone);
    });

    it('should name the grey zone as the dashboard does', () => {
      expect(FORM_ZONE_LABEL.greyZone).toBe('Grey zone — maintaining');
    });
  });

  describe('restingHeartRateSummary', () => {
    it('should average the last 7 recorded days and read today', () => {
      const summary = restingHeartRateSummary(
        [
          { date: '2026-12-01', restingHeartRateBpm: 60, sleepHours: null },
          { date: '2026-12-14', restingHeartRateBpm: 44, sleepHours: 7 },
          { date: '2026-12-15', restingHeartRateBpm: null, sleepHours: 6 },
          { date: '2026-12-16', restingHeartRateBpm: 48, sleepHours: 8.083 },
        ],
        '2026-12-16'
      );

      expect(summary).toMatchObject({
        averageBpm: 46,
        todayBpm: 48,
        todaySleepHours: 8.083,
      });
      expect(summary?.trend).toHaveLength(28);
      expect(summary?.trend[27]).toBe(48);
      expect(summary?.trend[26]).toBeNull();
    });

    it('should have no average when the last 7 days recorded nothing', () => {
      const summary = restingHeartRateSummary(
        [{ date: '2026-11-25', restingHeartRateBpm: 50, sleepHours: null }],
        '2026-12-16'
      );

      expect(summary).toMatchObject({ averageBpm: null, todayBpm: null });
    });

    it('should be null when nothing was recorded in 28 days', () => {
      expect(
        restingHeartRateSummary(
          [
            { date: '2026-10-01', restingHeartRateBpm: 50, sleepHours: 8 },
            { date: '2026-12-16', restingHeartRateBpm: null, sleepHours: 8 },
          ],
          '2026-12-16'
        )
      ).toBeNull();
    });
  });

  describe('trendPath', () => {
    it('should draw from the left edge to the right edge inside the box', () => {
      expect(trendPath([0, 10])).toBe('M0.0,29.0L120.0,3.0');
    });

    it('should break the line at a missing value', () => {
      expect(trendPath([1, null, 2, 3])).toBe('M0.0,29.0M80.0,16.0L120.0,3.0');
    });

    it('should draw a flat series at mid-height', () => {
      expect(trendPath([5, 5, 5])).toBe('M0.0,16.0L60.0,16.0L120.0,16.0');
    });

    it('should draw nothing with fewer than two values', () => {
      expect(trendPath([])).toBeNull();
      expect(trendPath([4, null, null])).toBeNull();
    });
  });

  describe('progressRows', () => {
    it('should give completed, planned and percent for each row', () => {
      const rows = progressRows(
        week('2026-W51', 146, 66, {
          durationSeconds: 9120,
          plannedDurationSeconds: 5640,
          activityCount: 2,
          plannedActivityCount: 2,
        })
      );

      expect(rows.map((row) => row.key)).toEqual([
        'tss',
        'duration',
        'sessions',
      ]);
      expect(Math.round(rows[0].percent as number)).toBe(221);
      expect(Math.round(rows[1].percent as number)).toBe(162);
      expect(rows[2].percent).toBe(100);
    });

    it('should have no percent when nothing was planned', () => {
      const rows = progressRows(week('2026-W51', 50, 0));

      expect(rows.map((row) => row.percent)).toEqual([null, null, null]);
      expect(rows[1].planned).toBeNull();
    });
  });

  describe('recentLoadStats', () => {
    it('should cover the four completed weeks before the current one', () => {
      const stats = recentLoadStats([
        week('2026-W46', 999, 999),
        week('2026-W47', 300, 300),
        week('2026-W48', 250, 300),
        week('2026-W49', 286, 300),
        week('2026-W50', 300, 362),
        week('2026-W51', 146, 66),
      ]);

      expect(stats.averageTss).toBe(284);
      expect(Math.round(stats.compliancePercent as number)).toBe(90);
    });

    it('should have no figures with only the current week', () => {
      expect(recentLoadStats([week('2026-W51', 146, 66)])).toEqual({
        compliancePercent: null,
        averageTss: null,
      });
    });

    it('should have no compliance when nothing was planned', () => {
      const stats = recentLoadStats([
        week('2026-W50', 100, 0),
        week('2026-W51', 0, 0),
      ]);

      expect(stats).toEqual({ compliancePercent: null, averageTss: 100 });
    });
  });

  describe('week dates', () => {
    it.each([
      ['2026-W51', '2026-12-14'],
      ['2026-W01', '2025-12-29'],
      ['2027-W01', '2027-01-04'],
    ])('should find the Monday of %s', (isoWeek, monday) => {
      expect(isoWeekMonday(isoWeek)).toBe(monday);
    });

    it('should label a week inside one month', () => {
      expect(weekRangeLabel('2026-W51')).toBe('Mon 14 - Sun 20 Dec');
    });

    it('should name both months when the week crosses one', () => {
      expect(weekRangeLabel('2026-W01')).toBe('Mon 29 Dec - Sun 4 Jan');
    });

    it('should return the input when it is not an ISO week', () => {
      expect(weekRangeLabel('this week')).toBe('this week');
      expect(isoWeekMonday('2026-W60')).toBeNull();
    });
  });
});
