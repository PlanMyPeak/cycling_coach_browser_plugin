/**
 * Automatic sign-in refresh when the popup opens (popup side).
 *
 * Decides, from storage alone, which providers look signed out, so the
 * decision never races the auth stores' first read. The refresh itself is
 * the background's `REFRESH_PROVIDER_AUTH` in `auto` mode: a background tab
 * that is closed, not surfaced, when no session turns up, and a cooldown
 * before the next automatic try (`authRefreshService`).
 */

import * as authService from '@/services/authService';
import * as myPeakAuthService from '@/services/myPeakAuthService';
import { parseConnectionSettings } from '@/schemas/storage.schema';
import { STORAGE_KEYS } from '@/utils/constants';
import type { AuthRefreshProvider } from '@/types';

/** On unless the user turned it off. */
export function isAutoAuthRefreshEnabledValue(value: unknown): boolean {
  return value !== false;
}

export async function isAutoAuthRefreshEnabled(): Promise<boolean> {
  const data = await chrome.storage.local.get([STORAGE_KEYS.AUTH_AUTO_REFRESH]);
  return isAutoAuthRefreshEnabledValue(data[STORAGE_KEYS.AUTH_AUTO_REFRESH]);
}

export async function setAutoAuthRefreshEnabled(
  enabled: boolean
): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.AUTH_AUTO_REFRESH]: enabled });
}

/**
 * The providers to refresh automatically now: TrainingPeaks when it has no
 * usable token; PlanMyPeak when its connection is on, it has no usable
 * token, and the account was not last seen as an athlete (a fresh token
 * would not make it a coach). Empty when the setting is off.
 */
export async function getProvidersNeedingAutoRefresh(): Promise<
  AuthRefreshProvider[]
> {
  if (!(await isAutoAuthRefreshEnabled())) {
    return [];
  }

  const providers: AuthRefreshProvider[] = [];

  if (!(await authService.isAuthenticated())) {
    providers.push('trainingpeaks');
  }

  const connections = parseConnectionSettings(
    await chrome.storage.local.get([STORAGE_KEYS.CONNECTION_ENABLE_PLANMYPEAK])
  );
  if (connections.isPlanMyPeakEnabled) {
    const hasToken = (await myPeakAuthService.getAuthToken()) !== null;
    const expired = hasToken && (await myPeakAuthService.isTokenExpired());
    const athlete =
      (await myPeakAuthService.getRememberedNotCoachAccount()) === true;
    if ((!hasToken || expired) && !athlete) {
      providers.push('planmypeak');
    }
  }

  return providers;
}
