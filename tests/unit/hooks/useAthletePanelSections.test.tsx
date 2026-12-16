import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useAthletePanelSections } from '@/hooks/useAthletePanelSections';
import { STORAGE_KEYS } from '@/utils/constants';

const KEY = STORAGE_KEYS.ATHLETE_PANEL_HIDDEN_SECTIONS;

type StorageListener = (
  changes: Record<string, { newValue?: unknown }>,
  areaName: string
) => void;

function storageListener(): StorageListener {
  const calls = vi.mocked(chrome.storage.onChanged.addListener).mock.calls;
  return calls[calls.length - 1][0] as unknown as StorageListener;
}

describe('useAthletePanelSections', () => {
  it('should report not loaded until the stored choice has been read', async () => {
    const { result } = renderHook(() => useAthletePanelSections());

    expect(result.current.isLoaded).toBe(false);
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.visibility.restingHr).toBe(true);
  });

  it('should show everything when the stored choice cannot be read', async () => {
    vi.mocked(chrome.storage.local.get).mockRejectedValueOnce(
      new Error('storage unavailable')
    );

    const { result } = renderHook(() => useAthletePanelSections());

    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(Object.values(result.current.visibility)).not.toContain(false);
  });

  it('should follow a change made on another surface at once', async () => {
    const { result } = renderHook(() => useAthletePanelSections());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    act(() =>
      storageListener()({ [KEY]: { newValue: ['restingHr'] } }, 'local')
    );

    expect(result.current.visibility.restingHr).toBe(false);
    expect(result.current.visibility.fitness).toBe(true);
  });

  it('should ignore other keys and other storage areas', async () => {
    const { result } = renderHook(() => useAthletePanelSections());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));

    act(() => {
      storageListener()({ other_key: { newValue: ['restingHr'] } }, 'local');
      storageListener()({ [KEY]: { newValue: ['restingHr'] } }, 'session');
    });

    expect(result.current.visibility.restingHr).toBe(true);
  });

  it('should keep what another surface hid when hiding one more', async () => {
    const { result } = renderHook(() => useAthletePanelSections());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    // Hidden elsewhere after this hook read storage.
    await chrome.storage.local.set({ [KEY]: ['form'] });

    await act(() => result.current.setVisible('fitness', false));

    expect(chrome.storage.local.set).toHaveBeenLastCalledWith({
      [KEY]: ['fitness', 'form'],
    });
  });

  it('should stop listening when unmounted', async () => {
    const { result, unmount } = renderHook(() => useAthletePanelSections());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    const listener = storageListener();

    unmount();

    expect(chrome.storage.onChanged.removeListener).toHaveBeenCalledWith(
      listener
    );
  });
});
