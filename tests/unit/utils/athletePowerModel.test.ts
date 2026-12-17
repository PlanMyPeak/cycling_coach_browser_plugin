import { describe, expect, it } from 'vitest';

import type { PlanMyPeakPowerLevel } from '@/schemas/planMyPeakAthlete.schema';
import {
  DAILY_PEAK_GROUP_KEYS,
  chartDates,
  dailyPeakSeries,
  daysBetween,
  durationAxis,
  freshPeak,
  linearTrend,
  powerAxis,
  powerLevelRows,
  rangePeakTiles,
  thresholdPeakView,
  trailingRange,
  weeklyChange,
} from '@/utils/athletePowerModel';

const RANGE = { start: '2026-09-18', end: '2026-12-16' };

describe('athletePowerModel', () => {
  describe('trailingRange', () => {
    it('should end today and include it', () => {
      expect(trailingRange('2026-12-16', 90)).toEqual(RANGE);
      expect(trailingRange('2026-03-01', 1)).toEqual({
        start: '2026-03-01',
        end: '2026-03-01',
      });
    });
  });

  describe('daysBetween', () => {
    it('should count whole days across a month and a clock change', () => {
      expect(daysBetween('2026-09-18', '2026-12-16')).toBe(89);
      expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
      expect(daysBetween('2026-12-16', '2026-12-15')).toBe(-1);
    });
  });

  describe('chartDates', () => {
    it('should spread five days across the range, ends included', () => {
      expect(chartDates(RANGE)).toEqual([
        '2026-09-18',
        '2026-10-10',
        '2026-11-02',
        '2026-11-24',
        '2026-12-16',
      ]);
    });

    it('should not repeat a day in a short range', () => {
      expect(chartDates({ start: '2026-12-15', end: '2026-12-16' })).toEqual([
        '2026-12-15',
        '2026-12-16',
      ]);
    });
  });

  describe('linearTrend', () => {
    it('should fit the least-squares line', () => {
      const trend = linearTrend([
        { x: 0, y: 100 },
        { x: 7, y: 107 },
        { x: 14, y: 114 },
      ]);

      expect(trend?.slope).toBeCloseTo(1);
      expect(trend?.intercept).toBeCloseTo(100);
    });

    it('should have no trend for one point or one day', () => {
      expect(linearTrend([{ x: 3, y: 200 }])).toBeNull();
      expect(
        linearTrend([
          { x: 3, y: 200 },
          { x: 3, y: 210 },
        ])
      ).toBeNull();
    });
  });

  describe('dailyPeakSeries', () => {
    const days = [
      { date: '2026-09-17', values: { power1200: 500 } },
      { date: '2026-09-18', values: { power1200: 200, power3600: null } },
      { date: '2026-09-25', values: { power1200: 207, normalized3600: 180 } },
      { date: '2026-10-02', values: { power1200: 214 } },
    ];

    it('should offer the five energy systems', () => {
      expect(DAILY_PEAK_GROUP_KEYS).toEqual([
        'sprint',
        'anaerobic',
        'vo2max',
        'threshold',
        'endurance',
      ]);
    });

    it('should place each day best in the range and drop days outside it', () => {
      const [twenty] = dailyPeakSeries(days, RANGE, 'threshold');

      expect(twenty.series).toEqual({
        key: 'power1200',
        seconds: 1200,
        normalized: false,
      });
      expect(twenty.points).toEqual([
        { date: '2026-09-18', dayIndex: 0, watts: 200 },
        { date: '2026-09-25', dayIndex: 7, watts: 207 },
        { date: '2026-10-02', dayIndex: 14, watts: 214 },
      ]);
    });

    it('should draw the trend across the whole range and state it per week', () => {
      const [twenty] = dailyPeakSeries(days, RANGE, 'threshold');

      expect(twenty.trend?.startWatts).toBeCloseTo(200);
      expect(twenty.trend?.endWatts).toBeCloseTo(289);
      expect(twenty.trend?.wattsPerWeek).toBeCloseTo(7);
    });

    it('should have no trend for a series with fewer than two days', () => {
      const series = dailyPeakSeries(days, RANGE, 'threshold');

      expect(series.map((entry) => entry.series.key)).toEqual([
        'power1200',
        'power2400',
        'power3600',
        'normalized3600',
      ]);
      expect(series[2].points).toEqual([]);
      expect(series[2].trend).toBeNull();
      expect(series[3].points).toHaveLength(1);
      expect(series[3].trend).toBeNull();
    });
  });

  describe('weeklyChange', () => {
    it('should round to whole watts with a sign and a true minus', () => {
      expect(weeklyChange(1.4)).toEqual({
        text: '+1 W/week',
        declining: false,
      });
      expect(weeklyChange(-4.6)).toEqual({
        text: '−5 W/week',
        declining: true,
      });
      expect(weeklyChange(-0.2)).toEqual({
        text: '0 W/week',
        declining: false,
      });
    });
  });

  describe('rangePeakTiles', () => {
    it('should take the best of the range, the first day it was set and its share of the best ever', () => {
      const tiles = rangePeakTiles({
        allTime: [
          { durationSeconds: 5, watts: 1000 },
          { durationSeconds: 60, watts: 400 },
        ],
        days: [
          { date: '2026-10-01', values: { power5: 900, power60: 380 } },
          { date: '2026-10-08', values: { power5: 900, power60: 400 } },
        ],
      });

      expect(tiles.map((tile) => tile.durationSeconds)).toEqual([
        5, 60, 300, 1200,
      ]);
      expect(tiles[0]).toEqual({
        durationSeconds: 5,
        watts: 900,
        date: '2026-10-01',
        bestWatts: 1000,
        share: 0.9,
        isBest: false,
      });
      expect(tiles[1]).toMatchObject({
        watts: 400,
        date: '2026-10-08',
        share: 1,
        isBest: true,
      });
    });

    it('should leave a duration nobody rode empty, with no best to compare', () => {
      const [, , fiveMinutes] = rangePeakTiles({ allTime: [], days: [] });

      expect(fiveMinutes).toEqual({
        durationSeconds: 300,
        watts: null,
        date: null,
        bestWatts: null,
        share: null,
        isBest: false,
      });
    });

    it('should never let the best ever fall below the range best', () => {
      const [tile] = rangePeakTiles({
        allTime: [{ durationSeconds: 5, watts: 800 }],
        days: [{ date: '2026-10-01', values: { power5: 900 } }],
      });

      expect(tile).toMatchObject({ bestWatts: 900, share: 1, isBest: true });
    });
  });

  describe('powerLevelRows', () => {
    const level = (
      key: PlanMyPeakPowerLevel['key'],
      minPower: number | null,
      maxPower: number | null,
      minDurationSeconds: number | null = null,
      maxDurationSeconds: number | null = null
    ): PlanMyPeakPowerLevel => ({
      key,
      minPower,
      maxPower,
      minDurationSeconds,
      maxDurationSeconds,
    });
    // Highest first, as PlanMyPeak sends them.
    const levels = [
      level('neuromuscular', 800.4, null, 3, 12.4),
      level('anaerobicPower', 500, 800.4, 12.4, 60),
      level('anaerobicCapacity', 350, 500, 60, 240),
      level('aboveThreshold', 262.5, 350, 240, 1200),
      level('threshold', 237.5, 262.5),
      level('subThreshold', 212.5, 237.5),
      level('tempo', 187.5, 212.5),
      level('endurance', 137.5, 187.5),
      level('recovery', null, 137.5),
    ];

    it('should list the lowest level first with rounded power', () => {
      const rows = powerLevelRows(levels, 250);

      expect(rows.map((row) => row.key)[0]).toBe('recovery');
      expect(rows[0].power).toEqual({ from: null, to: 138 });
      expect(rows[8].power).toEqual({ from: 800, to: null });
    });

    it('should give the five lower levels a share of modeled FTP and no duration', () => {
      const rows = powerLevelRows(levels, 250);

      expect(rows[4]).toEqual({
        key: 'threshold',
        power: { from: 238, to: 263 },
        percent: { from: 95, to: 105 },
        duration: null,
      });
    });

    it('should give the four upper levels a duration, open at the top', () => {
      const rows = powerLevelRows(levels, 250);

      expect(rows[5]).toMatchObject({
        key: 'aboveThreshold',
        percent: null,
        duration: { from: 240, to: 1200 },
      });
      expect(rows[8].duration).toEqual({ from: null, to: 12 });
    });

    it('should leave the share out when FTP is unknown', () => {
      expect(powerLevelRows(levels, null)[4].percent).toBeNull();
    });
  });

  describe('fatigue views', () => {
    const afterWork = {
      thresholdKj: 1000,
      workoutsPastThreshold: 4,
      peaks: [
        {
          durationSeconds: 300,
          watts: 296,
          decline: -0.075,
          rating: 'good' as const,
        },
        { durationSeconds: 1200, watts: null, decline: null, rating: null },
      ],
    };

    it('should state the post-work peak with the share kept and the rating as sent', () => {
      expect(thresholdPeakView(afterWork, 300)).toEqual({
        watts: 296,
        decline: -0.075,
        kept: 0.925,
        rating: 'good',
      });
    });

    it('should have nothing to show when no ride went past the threshold', () => {
      expect(
        thresholdPeakView(
          {
            thresholdKj: 1500,
            workoutsPastThreshold: 0,
            peaks: [
              { durationSeconds: 300, watts: 0, decline: -1, rating: 'bad' },
            ],
          },
          300
        )
      ).toBeNull();
    });

    it('should have nothing to show for a duration with no effort after the work', () => {
      expect(thresholdPeakView(afterWork, 1200)).toBeNull();
    });

    it('should not show the 0 W of a range with no rides as a fresh peak', () => {
      const freshPeaks = [{ durationSeconds: 300, watts: 0 }];

      expect(freshPeak({ workoutsWithPower: 0, freshPeaks }, 300)).toBeNull();
      expect(freshPeak({ workoutsWithPower: 3, freshPeaks }, 300)).toBeNull();
      expect(
        freshPeak(
          {
            workoutsWithPower: 3,
            freshPeaks: [{ durationSeconds: 300, watts: 320 }],
          },
          300
        )
      ).toBe(320);
    });
  });

  describe('chart axes', () => {
    it('should fit a watts axis around the values on round numbers', () => {
      expect(powerAxis([133, 210])).toEqual({
        min: 120,
        max: 220,
        ticks: [120, 140, 160, 180, 200, 220],
      });
    });

    it('should anchor a curve axis at zero', () => {
      const axis = powerAxis([180, 1010], { fromZero: true });

      expect(axis.min).toBe(0);
      expect(axis.max).toBe(1250);
      expect(axis.ticks).toEqual([0, 250, 500, 750, 1000, 1250]);
    });

    it('should still give a band to one value or none', () => {
      expect(powerAxis([200]).max).toBeGreaterThan(powerAxis([200]).min);
      expect(powerAxis([]).max).toBeGreaterThan(0);
    });

    it('should place durations on a log scale between the axis ends', () => {
      const axis = durationAxis([5, 60, 3600]);

      expect(axis.min).toBe(1);
      expect(axis.max).toBe(3600);
      expect(axis.ticks).toEqual([1, 5, 15, 30, 60, 120, 300, 600, 1200, 3600]);
      expect(axis.position(1)).toBe(0);
      expect(axis.position(3600)).toBe(1);
      expect(axis.position(60)).toBeCloseTo(0.5);
      expect(axis.position(99999)).toBe(1);
    });
  });
});
