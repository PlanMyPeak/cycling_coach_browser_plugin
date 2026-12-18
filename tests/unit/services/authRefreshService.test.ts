/**
 * The quiet auth refresh: a temporary background tab that is closed once the
 * token lands, surfaced when the coach has to sign in, and never a reload of
 * an existing tab.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_REFRESH_TIMEOUT_MS,
  AUTO_AUTH_REFRESH_COOLDOWN_MS,
  refreshProviderAuth,
} from '@/services/authRefreshService';
import { STORAGE_KEYS } from '@/utils/constants';
import { getPlanMyPeakAppUrl } from '@/services/planMyPeakConfigService';

type StorageListener = (
  changes: { [key: string]: chrome.storage.StorageChange },
  areaName: string
) => void;
type TabRemovedListener = (tabId: number) => void;

function latestStorageListener(): StorageListener {
  const calls = vi.mocked(chrome.storage.onChanged.addListener).mock.calls;
  return calls[calls.length - 1][0] as StorageListener;
}

function latestTabRemovedListener(): TabRemovedListener {
  const calls = vi.mocked(chrome.tabs.onRemoved.addListener).mock.calls;
  return calls[calls.length - 1][0] as TabRemovedListener;
}

// Fake timers are on, so flushing pending promises means ticking the clock.
async function flush(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

async function startRefresh(
  provider: 'trainingpeaks' | 'planmypeak' = 'trainingpeaks'
): Promise<{
  result: ReturnType<typeof refreshProviderAuth>;
  tabId: number;
}> {
  const result = refreshProviderAuth(provider);
  await flush();
  const created = vi.mocked(chrome.tabs.create).mock.results.at(-1);
  const tab = (await created?.value) as { id: number };
  return { result, tabId: tab.id };
}

function deliverToken(
  tokenKey: string,
  timestampKey: string,
  writtenAt: number
): void {
  latestStorageListener()(
    {
      [tokenKey]: { newValue: 'gAAAA-fresh' },
      [timestampKey]: { newValue: writtenAt },
    },
    'local'
  );
}

/**
 * The page presented the token already stored. Chrome reports only the keys
 * whose value changed, so the event carries the timestamp alone.
 */
async function deliverSameToken(
  tokenKey: string,
  timestampKey: string,
  writtenAt: number
): Promise<void> {
  await chrome.storage.local.set({
    [tokenKey]: 'gAAAA-unchanged',
    [timestampKey]: writtenAt,
  });
  latestStorageListener()({ [timestampKey]: { newValue: writtenAt } }, 'local');
}

describe('refreshProviderAuth', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    await chrome.storage.local.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens a background tab, closes it once the token lands, and reports refreshed', async () => {
    const { result, tabId } = await startRefresh();

    expect(chrome.tabs.create).toHaveBeenCalledWith({
      url: 'https://app.trainingpeaks.com',
      active: false,
    });
    expect(chrome.tabs.reload).not.toHaveBeenCalled();
    expect(chrome.windows.update).not.toHaveBeenCalled();

    deliverToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now()
    );

    await expect(result).resolves.toEqual({ outcome: 'refreshed' });
    expect(chrome.tabs.remove).toHaveBeenCalledWith(tabId);
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });

  it("never touches the coach's existing tabs", async () => {
    vi.mocked(chrome.tabs.query).mockResolvedValue([
      { id: 5, url: 'https://app.trainingpeaks.com/#calendar' } as never,
    ]);

    const { result } = await startRefresh();
    deliverToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now()
    );
    await result;

    expect(chrome.tabs.reload).not.toHaveBeenCalled();
    expect(chrome.tabs.update).not.toHaveBeenCalledWith(5, expect.anything());
    expect(chrome.tabs.remove).not.toHaveBeenCalledWith(5);
  });

  it('ignores a token written before the tab was opened', async () => {
    const { result, tabId } = await startRefresh();

    deliverToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now() - 60_000
    );
    await flush();
    expect(chrome.tabs.remove).not.toHaveBeenCalled();

    deliverToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now()
    );
    await expect(result).resolves.toEqual({ outcome: 'refreshed' });
    expect(chrome.tabs.remove).toHaveBeenCalledWith(tabId);
  });

  it('reports refreshed and closes the tab when the page presents the token already stored', async () => {
    await chrome.storage.local.set({
      [STORAGE_KEYS.AUTH_TOKEN]: 'gAAAA-unchanged',
      [STORAGE_KEYS.TOKEN_TIMESTAMP]: Date.now() - 60_000,
    });
    const { result, tabId } = await startRefresh();

    await deliverSameToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now()
    );

    await expect(result).resolves.toEqual({ outcome: 'refreshed' });
    expect(chrome.tabs.remove).toHaveBeenCalledWith(tabId);
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });

  it('treats an unchanged PlanMyPeak token as a capture too', async () => {
    const { result, tabId } = await startRefresh('planmypeak');

    await deliverSameToken(
      STORAGE_KEYS.MYPEAK_AUTH_TOKEN,
      STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP,
      Date.now()
    );

    await expect(result).resolves.toEqual({ outcome: 'refreshed' });
    expect(chrome.tabs.remove).toHaveBeenCalledWith(tabId);
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });

  it('ignores a timestamp-only write from before the tab was opened', async () => {
    const { result, tabId } = await startRefresh();

    await deliverSameToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now() - 60_000
    );
    await flush();
    expect(chrome.tabs.remove).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
    await expect(result).resolves.toEqual({
      outcome: 'sign_in_required',
      tabId,
    });
  });

  it('does not count a timestamp-only write when no token is stored', async () => {
    const { result, tabId } = await startRefresh();

    latestStorageListener()(
      { [STORAGE_KEYS.TOKEN_TIMESTAMP]: { newValue: Date.now() } },
      'local'
    );
    await flush();
    expect(chrome.tabs.remove).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
    await expect(result).resolves.toEqual({
      outcome: 'sign_in_required',
      tabId,
    });
  });

  it('does not count a cleared token as a capture', async () => {
    const { result } = await startRefresh();

    latestStorageListener()(
      {
        [STORAGE_KEYS.AUTH_TOKEN]: { oldValue: 'gAAAA-old' },
        [STORAGE_KEYS.TOKEN_TIMESTAMP]: { oldValue: Date.now() - 60_000 },
      },
      'local'
    );
    await flush();
    expect(chrome.tabs.remove).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
    await expect(result).resolves.toMatchObject({
      outcome: 'sign_in_required',
    });
  });

  it("ignores the other provider's token and other storage areas", async () => {
    const { result } = await startRefresh();

    deliverToken(
      STORAGE_KEYS.MYPEAK_AUTH_TOKEN,
      STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP,
      Date.now()
    );
    latestStorageListener()(
      { [STORAGE_KEYS.AUTH_TOKEN]: { newValue: 'gAAAA' } },
      'sync'
    );
    await flush();
    expect(chrome.tabs.remove).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
    await expect(result).resolves.toMatchObject({
      outcome: 'sign_in_required',
    });
  });

  it('leaves the tab open and brings it forward when no token arrives', async () => {
    const { result, tabId } = await startRefresh();

    await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);

    await expect(result).resolves.toEqual({
      outcome: 'sign_in_required',
      tabId,
    });
    expect(chrome.tabs.update).toHaveBeenCalledWith(tabId, { active: true });
    expect(chrome.tabs.remove).not.toHaveBeenCalled();
  });

  it('reports cancelled when the coach closes the tab first', async () => {
    const { result, tabId } = await startRefresh();

    latestTabRemovedListener()(tabId);

    await expect(result).resolves.toEqual({ outcome: 'cancelled' });
    expect(chrome.tabs.remove).not.toHaveBeenCalled();
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });

  it('ignores removal of some other tab', async () => {
    const { result, tabId } = await startRefresh();

    latestTabRemovedListener()(tabId + 1);
    await flush();
    deliverToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now()
    );

    await expect(result).resolves.toEqual({ outcome: 'refreshed' });
  });

  it('shares one tab between concurrent requests for the same provider', async () => {
    const first = refreshProviderAuth('trainingpeaks');
    const second = refreshProviderAuth('trainingpeaks');
    await flush();

    expect(chrome.tabs.create).toHaveBeenCalledTimes(1);

    deliverToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now()
    );

    await expect(first).resolves.toEqual({ outcome: 'refreshed' });
    await expect(second).resolves.toEqual({ outcome: 'refreshed' });
    expect(chrome.tabs.remove).toHaveBeenCalledTimes(1);
  });

  it('removes its listeners once settled', async () => {
    const { result } = await startRefresh();
    const storageListener = latestStorageListener();
    const tabListener = latestTabRemovedListener();

    deliverToken(
      STORAGE_KEYS.AUTH_TOKEN,
      STORAGE_KEYS.TOKEN_TIMESTAMP,
      Date.now()
    );
    await result;

    expect(chrome.storage.onChanged.removeListener).toHaveBeenCalledWith(
      storageListener
    );
    expect(chrome.tabs.onRemoved.removeListener).toHaveBeenCalledWith(
      tabListener
    );
  });

  it('reports an error when the tab cannot be created', async () => {
    vi.mocked(chrome.tabs.create).mockRejectedValueOnce(
      new Error('No browser window')
    );

    await expect(refreshProviderAuth('trainingpeaks')).resolves.toEqual({
      outcome: 'error',
      error: 'No browser window',
    });
  });

  it('uses the PlanMyPeak app URL and token keys for planmypeak', async () => {
    const { result, tabId } = await startRefresh('planmypeak');

    // Environment-aware: the portal in production builds, the configured
    // local app in local-target builds (which is what Vitest runs as).
    expect(chrome.tabs.create).toHaveBeenCalledWith({
      url: await getPlanMyPeakAppUrl(),
      active: false,
    });

    deliverToken(
      STORAGE_KEYS.MYPEAK_AUTH_TOKEN,
      STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP,
      Date.now()
    );

    await expect(result).resolves.toEqual({ outcome: 'refreshed' });
    expect(chrome.tabs.remove).toHaveBeenCalledWith(tabId);
  });

  describe('auto mode', () => {
    async function startAuto(): Promise<{
      result: ReturnType<typeof refreshProviderAuth>;
      tabId: number;
    }> {
      const result = refreshProviderAuth('trainingpeaks', { mode: 'auto' });
      await flush();
      const created = vi.mocked(chrome.tabs.create).mock.results.at(-1);
      const tab = (await created?.value) as { id: number };
      return { result, tabId: tab.id };
    }

    it('closes the tab without bringing it forward when no token arrives', async () => {
      const { result, tabId } = await startAuto();

      await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);

      await expect(result).resolves.toEqual({ outcome: 'sign_in_required' });
      expect(chrome.tabs.update).not.toHaveBeenCalled();
      expect(chrome.tabs.remove).toHaveBeenCalledWith(tabId);
    });

    it('counts the token already stored as refreshed and starts no cooldown', async () => {
      const { result, tabId } = await startAuto();

      await deliverSameToken(
        STORAGE_KEYS.AUTH_TOKEN,
        STORAGE_KEYS.TOKEN_TIMESTAMP,
        Date.now()
      );

      await expect(result).resolves.toEqual({ outcome: 'refreshed' });
      expect(chrome.tabs.remove).toHaveBeenCalledWith(tabId);
      expect(chrome.tabs.update).not.toHaveBeenCalled();

      // A signed-in user must not be held back from the next automatic try.
      vi.mocked(chrome.tabs.create).mockClear();
      const again = refreshProviderAuth('trainingpeaks', { mode: 'auto' });
      await flush();
      expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
      deliverToken(
        STORAGE_KEYS.AUTH_TOKEN,
        STORAGE_KEYS.TOKEN_TIMESTAMP,
        Date.now()
      );
      await expect(again).resolves.toEqual({ outcome: 'refreshed' });
    });

    it('skips further automatic attempts during the cooldown', async () => {
      const { result } = await startAuto();
      await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
      await result;
      vi.mocked(chrome.tabs.create).mockClear();

      await expect(
        refreshProviderAuth('trainingpeaks', { mode: 'auto' })
      ).resolves.toEqual({ outcome: 'skipped' });
      expect(chrome.tabs.create).not.toHaveBeenCalled();
    });

    it('tries again once the cooldown has passed', async () => {
      const { result } = await startAuto();
      await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
      await result;
      vi.mocked(chrome.tabs.create).mockClear();
      await vi.advanceTimersByTimeAsync(AUTO_AUTH_REFRESH_COOLDOWN_MS);

      const again = refreshProviderAuth('trainingpeaks', { mode: 'auto' });
      await flush();
      expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
      deliverToken(
        STORAGE_KEYS.AUTH_TOKEN,
        STORAGE_KEYS.TOKEN_TIMESTAMP,
        Date.now()
      );
      await expect(again).resolves.toEqual({ outcome: 'refreshed' });
    });

    it('lets a manual refresh run during the cooldown', async () => {
      const { result } = await startAuto();
      await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
      await result;
      vi.mocked(chrome.tabs.create).mockClear();

      const manual = await startRefresh();
      expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
      await expect(manual.result).resolves.toEqual({
        outcome: 'sign_in_required',
        tabId: manual.tabId,
      });
      expect(chrome.tabs.update).toHaveBeenCalledWith(manual.tabId, {
        active: true,
      });
    });

    it('does not cool down the other provider', async () => {
      const { result } = await startAuto();
      await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);
      await result;
      vi.mocked(chrome.tabs.create).mockClear();

      const other = refreshProviderAuth('planmypeak', { mode: 'auto' });
      await flush();
      expect(chrome.tabs.create).toHaveBeenCalledTimes(1);
      deliverToken(
        STORAGE_KEYS.MYPEAK_AUTH_TOKEN,
        STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP,
        Date.now()
      );
      await expect(other).resolves.toEqual({ outcome: 'refreshed' });
    });

    it('surfaces the tab when a manual refresh joins an automatic one', async () => {
      const { result: auto, tabId } = await startAuto();
      const manual = refreshProviderAuth('trainingpeaks');
      await flush();
      expect(chrome.tabs.create).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(AUTH_REFRESH_TIMEOUT_MS);

      const expected = { outcome: 'sign_in_required', tabId };
      await expect(manual).resolves.toEqual(expected);
      await expect(auto).resolves.toEqual(expected);
      expect(chrome.tabs.update).toHaveBeenCalledWith(tabId, { active: true });
      expect(chrome.tabs.remove).not.toHaveBeenCalled();
    });
  });
});
