/**
 * Auth refresh service (background only)
 *
 * Refreshes a provider's captured bearer token without touching the coach's
 * own tabs. The extension holds no credential of its own: the TrainingPeaks
 * and PlanMyPeak tokens are only visible when the site's page makes an
 * authenticated request, which the main-world interceptor captures and the
 * background stores. So a refresh is: open a temporary **background** tab on
 * the site, let its normal page load issue that request, and close the tab as
 * soon as the token lands in storage.
 *
 * A background tab, not a window: a new window steals focus and closes the
 * popup. And the existing site tab is never reloaded — that is exactly the
 * disruption this replaces.
 *
 * Runs in the service worker so the sequence completes even if the popup is
 * closed mid-way, and callers get a real completion signal instead of a timer.
 */

import { STORAGE_KEYS } from '@/utils/constants';
import { logger } from '@/utils/logger';
import { getTrainingPeaksAppUrl } from '@/services/trainingPeaksConfigService';
import { getPlanMyPeakAppUrl } from '@/services/planMyPeakConfigService';

export type AuthRefreshProvider = 'trainingpeaks' | 'planmypeak';

export type AuthRefreshOutcome =
  | 'refreshed'
  | 'sign_in_required'
  | 'cancelled'
  | 'error'
  /** An automatic refresh that was not run: one recently found no session. */
  | 'skipped';

/**
 * `manual`: the user pressed Refresh. On a timeout the tab is left open and
 * brought forward so they can sign in. `auto`: the popup found the provider
 * signed out when it opened. Nothing is ever brought forward: on a timeout
 * the tab is closed, and further automatic attempts for that provider wait
 * out {@link AUTO_AUTH_REFRESH_COOLDOWN_MS}.
 */
export type AuthRefreshMode = 'manual' | 'auto';

export interface AuthRefreshResult {
  outcome: AuthRefreshOutcome;
  /** Tab left open for the coach to sign in (only for `sign_in_required`). */
  tabId?: number;
  error?: string;
}

/**
 * How long a freshly opened site tab gets to produce an authenticated request
 * before we assume the coach is signed out and surface the tab.
 */
export const AUTH_REFRESH_TIMEOUT_MS = 20_000;

/**
 * After an automatic refresh finds no session, how long before another
 * automatic one is tried for that provider. Keeps a signed-out user from
 * getting a background tab on every popup open. Manual refreshes ignore it.
 */
export const AUTO_AUTH_REFRESH_COOLDOWN_MS = 15 * 60 * 1000;

/** Session storage: cleared when the browser closes, kept across worker restarts. */
const AUTO_COOLDOWN_KEY = 'auth_auto_refresh_cooldown_until';

interface ProviderSpec {
  appUrl: () => Promise<string>;
  tokenKey: string;
  timestampKey: string;
}

const PROVIDERS: Record<AuthRefreshProvider, ProviderSpec> = {
  trainingpeaks: {
    appUrl: getTrainingPeaksAppUrl,
    tokenKey: STORAGE_KEYS.AUTH_TOKEN,
    timestampKey: STORAGE_KEYS.TOKEN_TIMESTAMP,
  },
  planmypeak: {
    appUrl: getPlanMyPeakAppUrl,
    tokenKey: STORAGE_KEYS.MYPEAK_AUTH_TOKEN,
    timestampKey: STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP,
  },
};

interface InFlightRefresh {
  promise: Promise<AuthRefreshResult>;
  /** Whether a timeout surfaces the tab; a manual request joining sets it. */
  surface: { value: boolean };
}

/** One refresh per provider at a time; a second request joins the first. */
const inFlight = new Map<AuthRefreshProvider, InFlightRefresh>();

type CooldownMap = Partial<Record<AuthRefreshProvider, number>>;

function sessionArea(): chrome.storage.StorageArea | null {
  return (
    (globalThis.chrome?.storage as { session?: chrome.storage.StorageArea })
      ?.session ?? null
  );
}

async function readCooldowns(): Promise<CooldownMap> {
  const area = sessionArea();
  if (!area) return {};
  try {
    const data = await area.get([AUTO_COOLDOWN_KEY]);
    const value = data[AUTO_COOLDOWN_KEY];
    return typeof value === 'object' && value !== null
      ? (value as CooldownMap)
      : {};
  } catch {
    return {};
  }
}

async function writeCooldown(
  provider: AuthRefreshProvider,
  until: number | null
): Promise<void> {
  const area = sessionArea();
  if (!area) return;
  try {
    const current = await readCooldowns();
    const next: CooldownMap = { ...current };
    if (until === null) {
      delete next[provider];
    } else {
      next[provider] = until;
    }
    await area.set({ [AUTO_COOLDOWN_KEY]: next });
  } catch (error) {
    logger.debug('Could not record the auto refresh cooldown', error);
  }
}

async function removeTabQuietly(tabId: number): Promise<void> {
  try {
    await chrome.tabs.remove(tabId);
  } catch (error) {
    // Already closed by the coach or the browser; nothing to do.
    logger.debug('Auth refresh tab already gone:', tabId, error);
  }
}

/**
 * Wait for the provider's token to be (re)written, the tab to be closed, or
 * the timeout — whichever comes first.
 */
function waitForCapture(
  spec: ProviderSpec,
  tabId: number,
  startedAt: number,
  timeoutMs: number
): Promise<'captured' | 'tab_closed' | 'timeout'> {
  return new Promise((resolve) => {
    let settled = false;

    const finish = (result: 'captured' | 'tab_closed' | 'timeout'): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.storage.onChanged.removeListener(onStorageChange);
      chrome.tabs.onRemoved.removeListener(onTabRemoved);
      resolve(result);
    };

    const onStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ): void => {
      if (areaName !== 'local') return;

      const tokenChange = changes[spec.tokenKey];
      const timestampChange = changes[spec.timestampKey];

      // A token written before we opened the tab is not the one we asked for.
      const writtenAt =
        typeof timestampChange?.newValue === 'number'
          ? timestampChange.newValue
          : Date.now();
      if (writtenAt < startedAt) return;

      if (tokenChange) {
        if (
          typeof tokenChange.newValue === 'string' &&
          tokenChange.newValue.length > 0
        ) {
          finish('captured');
        }
        return;
      }

      // Chrome reports only the keys whose value changed. Every capture
      // writes the token and its timestamp together, so a page presenting
      // the token we already hold changes the timestamp alone. That is still
      // a capture: missing it would wait out the timeout and bring the tab
      // forward as if the coach were signed out.
      if (typeof timestampChange?.newValue !== 'number') return;
      void chrome.storage.local
        .get(spec.tokenKey)
        .then((stored) => {
          const token = stored[spec.tokenKey];
          if (typeof token === 'string' && token.length > 0) {
            finish('captured');
          }
        })
        .catch((error: unknown) => {
          logger.debug('Auth refresh could not read the stored token:', error);
        });
    };

    const onTabRemoved = (removedTabId: number): void => {
      if (removedTabId === tabId) {
        finish('tab_closed');
      }
    };

    const timer = setTimeout(() => finish('timeout'), timeoutMs);

    chrome.storage.onChanged.addListener(onStorageChange);
    chrome.tabs.onRemoved.addListener(onTabRemoved);
  });
}

async function runRefresh(
  provider: AuthRefreshProvider,
  timeoutMs: number,
  surface: { value: boolean }
): Promise<AuthRefreshResult> {
  const spec = PROVIDERS[provider];
  let tabId: number | undefined;

  try {
    const url = await spec.appUrl();
    const startedAt = Date.now();

    logger.info(`Refreshing ${provider} auth in a background tab:`, url);
    const tab = await chrome.tabs.create({ url, active: false });
    tabId = tab.id;

    if (tabId === undefined) {
      return { outcome: 'error', error: 'Browser did not return a tab id' };
    }

    const result = await waitForCapture(spec, tabId, startedAt, timeoutMs);

    if (result === 'captured') {
      logger.info(`${provider} auth refreshed; closing background tab`);
      await removeTabQuietly(tabId);
      return { outcome: 'refreshed' };
    }

    if (result === 'tab_closed') {
      logger.info(`${provider} auth refresh cancelled: tab was closed`);
      return { outcome: 'cancelled' };
    }

    // No authenticated request arrived: the coach is most likely signed out.
    if (!surface.value) {
      // Automatic: never put a tab in front of the user. Close it.
      logger.info(`${provider} auto auth refresh found no session`);
      await removeTabQuietly(tabId);
      return { outcome: 'sign_in_required' };
    }

    // Manual: leave the tab open and bring it forward so they can sign in.
    logger.warn(`${provider} auth refresh timed out; surfacing the tab`);
    try {
      await chrome.tabs.update(tabId, { active: true });
    } catch (error) {
      logger.debug('Could not activate auth refresh tab:', error);
    }
    return { outcome: 'sign_in_required', tabId };
  } catch (error) {
    logger.error(`Failed to refresh ${provider} auth:`, error);
    if (tabId !== undefined) {
      await removeTabQuietly(tabId);
    }
    return {
      outcome: 'error',
      error: error instanceof Error ? error.message : 'Auth refresh failed',
    };
  }
}

/**
 * Refresh a provider's token in a temporary background tab.
 *
 * Concurrent calls for the same provider share one tab and one result. An
 * automatic call is skipped while that provider is cooling down after an
 * automatic one found no session; a manual call joining an automatic one
 * makes its timeout surface the tab.
 */
export async function refreshProviderAuth(
  provider: AuthRefreshProvider,
  options: { timeoutMs?: number; mode?: AuthRefreshMode } = {}
): Promise<AuthRefreshResult> {
  const mode = options.mode ?? 'manual';
  const existing = inFlight.get(provider);
  if (existing) {
    if (mode === 'manual') {
      existing.surface.value = true;
    }
    return existing.promise;
  }

  if (mode === 'auto') {
    const until = (await readCooldowns())[provider];
    if (typeof until === 'number' && Date.now() < until) {
      return { outcome: 'skipped' };
    }
    // Another call may have started while the cooldown was read.
    const joined = inFlight.get(provider);
    if (joined) {
      return joined.promise;
    }
  }

  const surface = { value: mode === 'manual' };
  const promise = runRefresh(
    provider,
    options.timeoutMs ?? AUTH_REFRESH_TIMEOUT_MS,
    surface
  )
    .then(async (result) => {
      if (result.outcome === 'refreshed') {
        await writeCooldown(provider, null);
      } else if (result.outcome === 'sign_in_required' && !surface.value) {
        await writeCooldown(
          provider,
          Date.now() + AUTO_AUTH_REFRESH_COOLDOWN_MS
        );
      }
      return result;
    })
    .finally(() => {
      inFlight.delete(provider);
    });
  inFlight.set(provider, { promise, surface });
  return promise;
}
