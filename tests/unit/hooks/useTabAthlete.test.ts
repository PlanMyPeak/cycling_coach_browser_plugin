import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  renderHook as renderBareHook,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useTabAthlete } from '@/hooks/useTabAthlete';

/** Every render gets a fresh query client, so no account answer is shared. */
function renderHook<T>(
  hook: () => T
): ReturnType<typeof renderBareHook<T, unknown>> {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderBareHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children),
  });
}

function selfAccountAnswer(answer: unknown): void {
  vi.mocked(chrome.runtime.sendMessage).mockImplementation(((message: {
    type: string;
  }) =>
    Promise.resolve(
      message.type === 'RESOLVE_PLANMYPEAK_SELF_ACCOUNT'
        ? answer
        : { success: false, error: { message: 'unexpected' } }
    )) as never);
}

const CONFIRMED = {
  success: true,
  data: {
    kind: 'athlete',
    tpAthleteId: '4100001',
    tpEnvironment: 'production',
    athleteId: '00000000-0000-4000-8000-000000000001',
    displayName: 'Example Athlete',
  },
};

function selfAccountRequests(): number {
  return vi
    .mocked(chrome.runtime.sendMessage)
    .mock.calls.filter(
      (call) =>
        (call[0] as { type?: string }).type ===
        'RESOLVE_PLANMYPEAK_SELF_ACCOUNT'
    ).length;
}

type UpdatedListener = (
  tabId: number,
  changeInfo: { url?: string; status?: string }
) => void;

const TAB_ID = 7;
const BASE = 'https://app.trainingpeaks.com/';

function tabAt(url: string | undefined): void {
  vi.mocked(chrome.tabs.get).mockResolvedValue({ id: TAB_ID, url } as never);
}

function updatedListener(): UpdatedListener {
  const calls = vi.mocked(chrome.tabs.onUpdated.addListener).mock.calls;
  return calls[calls.length - 1][0] as unknown as UpdatedListener;
}

describe('useTabAthlete', () => {
  beforeEach(() => {
    tabAt(`${BASE}#calendar/athletes/4100001`);
  });

  it('should read the athlete from the tab URL when it mounts', async () => {
    const { result } = renderHook(() => useTabAthlete(TAB_ID));

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(chrome.tabs.get).toHaveBeenCalledWith(TAB_ID);
    expect(result.current.athlete).toEqual({
      tpAthleteId: '4100001',
      tpEnvironment: 'production',
      source: 'route',
    });
    // A coach route needs no account.
    expect(selfAccountRequests()).toBe(0);
  });

  it('should follow a fragment change reported by tabs.onUpdated', async () => {
    const { result } = renderHook(() => useTabAthlete(TAB_ID));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() =>
      updatedListener()(TAB_ID, { url: `${BASE}#calendar/athletes/4100002` })
    );

    expect(result.current.athlete?.tpAthleteId).toBe('4100002');
  });

  it('should have no athlete after navigating to a view without one', async () => {
    const { result } = renderHook(() => useTabAthlete(TAB_ID));
    await waitFor(() => expect(result.current.athlete).not.toBeNull());

    act(() => updatedListener()(TAB_ID, { url: `${BASE}#home` }));

    expect(result.current.athlete).toBeNull();
  });

  it('should have no athlete after the tab leaves TrainingPeaks', async () => {
    const { result } = renderHook(() => useTabAthlete(TAB_ID));
    await waitFor(() => expect(result.current.athlete).not.toBeNull());

    act(() =>
      updatedListener()(TAB_ID, {
        url: 'https://example.com/#calendar/athletes/4100001',
      })
    );

    expect(result.current.athlete).toBeNull();
  });

  it('should ignore updates for other tabs and updates without a URL', async () => {
    const { result } = renderHook(() => useTabAthlete(TAB_ID));
    await waitFor(() => expect(result.current.athlete).not.toBeNull());

    act(() => {
      updatedListener()(99, { url: `${BASE}#calendar/athletes/4100009` });
      updatedListener()(TAB_ID, { status: 'complete' });
    });

    expect(result.current.athlete?.tpAthleteId).toBe('4100001');
  });

  it('should not let a slow first read overwrite a newer navigation', async () => {
    let resolveGet: (tab: unknown) => void = () => undefined;
    vi.mocked(chrome.tabs.get).mockReturnValue(
      new Promise((resolve) => {
        resolveGet = resolve;
      }) as never
    );
    const { result } = renderHook(() => useTabAthlete(TAB_ID));

    act(() =>
      updatedListener()(TAB_ID, { url: `${BASE}#calendar/athletes/4100002` })
    );
    await act(async () => {
      resolveGet({ id: TAB_ID, url: `${BASE}#calendar/athletes/4100001` });
    });

    expect(result.current.athlete?.tpAthleteId).toBe('4100002');
    expect(result.current.isLoading).toBe(false);
  });

  it('should have no athlete when the tab cannot be read or no tab id is known', async () => {
    vi.mocked(chrome.tabs.get).mockRejectedValue(new Error('No tab'));
    const failed = renderHook(() => useTabAthlete(TAB_ID));
    await waitFor(() => expect(failed.result.current.isLoading).toBe(false));
    expect(failed.result.current.athlete).toBeNull();

    const missing = renderHook(() => useTabAthlete(null));
    expect(missing.result.current).toEqual({ athlete: null, isLoading: false });
  });

  it('should stop listening when it unmounts', async () => {
    const { unmount } = renderHook(() => useTabAthlete(TAB_ID));
    const listener = updatedListener();

    unmount();

    expect(chrome.tabs.onUpdated.removeListener).toHaveBeenCalledWith(listener);
  });

  describe("an athlete's own calendar", () => {
    beforeEach(() => {
      tabAt(`${BASE}#calendar`);
    });

    it('should resolve to the confirmed account and wait for it', async () => {
      selfAccountAnswer(CONFIRMED);
      const { result } = renderHook(() => useTabAthlete(TAB_ID));

      await waitFor(() => expect(result.current.athlete).not.toBeNull());
      expect(result.current).toEqual({
        athlete: {
          tpAthleteId: '4100001',
          tpEnvironment: 'production',
          source: 'self',
          planMyPeakAthlete: {
            athleteId: CONFIRMED.data.athleteId,
            displayName: CONFIRMED.data.displayName,
          },
        },
        isLoading: false,
      });
      expect(selfAccountRequests()).toBe(1);
    });

    it('should be loading, not empty, while the account is asked', async () => {
      let answer: (value: unknown) => void = () => undefined;
      vi.mocked(chrome.runtime.sendMessage).mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        }) as never
      );
      const { result } = renderHook(() => useTabAthlete(TAB_ID));

      await waitFor(() => expect(selfAccountRequests()).toBe(1));
      expect(result.current).toEqual({ athlete: null, isLoading: true });

      await act(async () => answer(CONFIRMED));
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.athlete?.source).toBe('self');
    });

    it.each([
      ['a coach session', { success: true, data: { kind: 'not_athlete' } }],
      [
        'an unconfirmed athlete',
        { success: true, data: { kind: 'unconfirmed' } },
      ],
      ['a failure', { success: false, error: { message: 'Forbidden' } }],
    ])('should have no athlete for %s', async (_label, answer) => {
      selfAccountAnswer(answer);
      const { result } = renderHook(() => useTabAthlete(TAB_ID));

      await waitFor(() => expect(selfAccountRequests()).toBe(1));
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.athlete).toBeNull();
    });

    it('should not let a confirmed athlete resolve another athlete route', async () => {
      selfAccountAnswer(CONFIRMED);
      const { result } = renderHook(() => useTabAthlete(TAB_ID));
      await waitFor(() => expect(result.current.athlete).not.toBeNull());

      act(() =>
        updatedListener()(TAB_ID, { url: `${BASE}#calendar/athletes/4100002` })
      );

      expect(result.current.athlete).toBeNull();
    });
  });

  describe('a PlanMyPeak athlete session on a coach route', () => {
    const OPTIONS = { athleteSession: true };

    it("should show nothing beside another TrainingPeaks user's athlete route", async () => {
      tabAt(`${BASE}#calendar/athletes/4100002`);
      selfAccountAnswer({ success: true, data: { kind: 'unconfirmed' } });

      const { result } = renderHook(() => useTabAthlete(TAB_ID, OPTIONS));

      await waitFor(() => expect(selfAccountRequests()).toBe(1));
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.athlete).toBeNull();
    });

    it('should not resolve the route when the account cannot be confirmed', async () => {
      tabAt(`${BASE}#calendar/athletes/4100001`);
      selfAccountAnswer({ success: false, error: { message: 'Forbidden' } });

      const { result } = renderHook(() => useTabAthlete(TAB_ID, OPTIONS));

      await waitFor(() => expect(selfAccountRequests()).toBe(1));
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.athlete).toBeNull();
    });

    it("should resolve the route of the athlete's own TrainingPeaks id", async () => {
      tabAt(`${BASE}#calendar/athletes/4100001`);
      selfAccountAnswer(CONFIRMED);

      const { result } = renderHook(() => useTabAthlete(TAB_ID, OPTIONS));

      await waitFor(() => expect(result.current.athlete).not.toBeNull());
      expect(result.current.athlete).toMatchObject({
        tpAthleteId: '4100001',
        source: 'route',
      });
    });

    it('should not ask for the account on a route for a coach session', async () => {
      tabAt(`${BASE}#calendar/athletes/4100002`);

      const { result } = renderHook(() => useTabAthlete(TAB_ID));

      await waitFor(() => expect(result.current.athlete).not.toBeNull());
      expect(selfAccountRequests()).toBe(0);
    });
  });
});
