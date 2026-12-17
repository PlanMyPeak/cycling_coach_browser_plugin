import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useTabAthlete } from '@/hooks/useTabAthlete';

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
    });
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
});
