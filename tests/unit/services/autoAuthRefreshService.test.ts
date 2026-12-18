import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/authService', () => ({
  isAuthenticated: vi.fn(),
}));
vi.mock('@/services/myPeakAuthService', () => ({
  getAuthToken: vi.fn(),
  isTokenExpired: vi.fn(),
  getRememberedNotCoachAccount: vi.fn(),
}));

import * as authService from '@/services/authService';
import * as myPeakAuthService from '@/services/myPeakAuthService';
import {
  getProvidersNeedingAutoRefresh,
  isAutoAuthRefreshEnabled,
  isAutoAuthRefreshEnabledValue,
  setAutoAuthRefreshEnabled,
} from '@/services/autoAuthRefreshService';
import { STORAGE_KEYS } from '@/utils/constants';

function signedIn({
  trainingPeaks = true,
  planMyPeakToken = 'pmp-token' as string | null,
  planMyPeakExpired = false,
  athlete = null as boolean | null,
} = {}): void {
  vi.mocked(authService.isAuthenticated).mockResolvedValue(trainingPeaks);
  vi.mocked(myPeakAuthService.getAuthToken).mockResolvedValue(planMyPeakToken);
  vi.mocked(myPeakAuthService.isTokenExpired).mockResolvedValue(
    planMyPeakExpired
  );
  vi.mocked(myPeakAuthService.getRememberedNotCoachAccount).mockResolvedValue(
    athlete
  );
}

describe('autoAuthRefreshService', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await chrome.storage.local.clear();
    await chrome.storage.local.set({
      [STORAGE_KEYS.CONNECTION_ENABLE_PLANMYPEAK]: true,
    });
  });

  describe('the setting', () => {
    it('is on unless explicitly turned off', async () => {
      expect(isAutoAuthRefreshEnabledValue(undefined)).toBe(true);
      expect(isAutoAuthRefreshEnabledValue(true)).toBe(true);
      expect(isAutoAuthRefreshEnabledValue(false)).toBe(false);
      await expect(isAutoAuthRefreshEnabled()).resolves.toBe(true);

      await setAutoAuthRefreshEnabled(false);
      await expect(isAutoAuthRefreshEnabled()).resolves.toBe(false);
    });
  });

  describe('getProvidersNeedingAutoRefresh', () => {
    it('returns nothing when both are signed in', async () => {
      signedIn();
      await expect(getProvidersNeedingAutoRefresh()).resolves.toEqual([]);
    });

    it('returns both when both are signed out', async () => {
      signedIn({ trainingPeaks: false, planMyPeakToken: null });
      await expect(getProvidersNeedingAutoRefresh()).resolves.toEqual([
        'trainingpeaks',
        'planmypeak',
      ]);
    });

    it('treats an expired PlanMyPeak token as signed out', async () => {
      signedIn({ planMyPeakExpired: true });
      await expect(getProvidersNeedingAutoRefresh()).resolves.toEqual([
        'planmypeak',
      ]);
    });

    it('leaves PlanMyPeak alone when the account was last seen as an athlete', async () => {
      signedIn({ planMyPeakExpired: true, athlete: true });
      await expect(getProvidersNeedingAutoRefresh()).resolves.toEqual([]);
    });

    it('leaves PlanMyPeak alone when its connection is off', async () => {
      await chrome.storage.local.set({
        [STORAGE_KEYS.CONNECTION_ENABLE_PLANMYPEAK]: false,
      });
      signedIn({ trainingPeaks: false, planMyPeakToken: null });
      await expect(getProvidersNeedingAutoRefresh()).resolves.toEqual([
        'trainingpeaks',
      ]);
    });

    it('returns nothing when the setting is off', async () => {
      await setAutoAuthRefreshEnabled(false);
      signedIn({ trainingPeaks: false, planMyPeakToken: null });
      await expect(getProvidersNeedingAutoRefresh()).resolves.toEqual([]);
      expect(authService.isAuthenticated).not.toHaveBeenCalled();
    });
  });
});
