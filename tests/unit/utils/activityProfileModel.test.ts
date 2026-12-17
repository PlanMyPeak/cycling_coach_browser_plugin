import { describe, expect, it } from 'vitest';

import {
  PROFILE_MAX_BUCKETS,
  formatElapsed,
  heartRateAxisMax,
  powerAxisMax,
  wattGridlines,
  profileTimeTicks,
  resampleActivityProfile,
  smoothProfileSeries,
} from '@/utils/activityProfileModel';

function sample(
  second: number,
  values: Record<string, unknown>
): Record<string, unknown> {
  return { offsetMilliseconds: second * 1000, values };
}

describe('activityProfileModel', () => {
  describe('resampleActivityProfile', () => {
    it('should average each channel into 5-second buckets', () => {
      const profile = resampleActivityProfile(
        [
          sample(0, { power_watts: 100, heart_rate_bpm: 120 }),
          sample(2, { power_watts: 200, heart_rate_bpm: 121 }),
          sample(5, { power_watts: 300 }),
          sample(14, { power_watts: 150, cadence: 90 }),
        ],
        250
      );

      expect(profile).toEqual({
        bucketSeconds: 5,
        durationSeconds: 15,
        power: [150, 300, 150],
        heartRate: [120.5, null, null],
        cadence: [null, null, 90],
        elevation: null,
        ftpWatts: 250,
      });
    });

    it('should widen the bucket so a long ride stays under the bucket limit', () => {
      const samples = Array.from({ length: 6 * 3600 }, (_, second) =>
        sample(second, { power_watts: 200 })
      );

      const profile = resampleActivityProfile(samples, null);

      expect(profile?.bucketSeconds).toBe(15);
      expect(profile?.power?.length).toBeLessThanOrEqual(PROFILE_MAX_BUCKETS);
    });

    it('should skip samples in an unexpected shape and non-numeric values', () => {
      const profile = resampleActivityProfile(
        [
          null,
          'x',
          { offsetMilliseconds: -1, values: { power_watts: 999 } },
          { offsetMilliseconds: 0 },
          sample(0, { power_watts: 'fast', heart_rate_bpm: 130 }),
        ],
        null
      );

      expect(profile?.power).toBeNull();
      expect(profile?.heartRate).toEqual([130]);
    });

    it('should return null when no sample carries a drawn channel', () => {
      expect(resampleActivityProfile([], null)).toBeNull();
      expect(
        resampleActivityProfile([sample(0, { speed: 9 })], null)
      ).toBeNull();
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
    });

    it('should round the power top up to 100 W above peak and FTP', () => {
      expect(powerAxisMax(null, null)).toBe(100);
      expect(powerAxisMax([340], 250)).toBe(400);
      expect(powerAxisMax([200], 300)).toBe(400);
    });

    it('should space power ticks 100 W apart, 200 W above 600 W', () => {
      expect(wattGridlines(400)).toEqual([100, 200, 300]);
      expect(wattGridlines(1000)).toEqual([200, 400, 600, 800]);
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
});
