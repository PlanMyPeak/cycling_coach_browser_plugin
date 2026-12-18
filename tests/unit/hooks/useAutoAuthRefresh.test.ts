import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

vi.mock('@/services/autoAuthRefreshService', () => ({
  getProvidersNeedingAutoRefresh: vi.fn(),
}));

import { getProvidersNeedingAutoRefresh } from '@/services/autoAuthRefreshService';
import { useAutoAuthRefresh } from '@/hooks/useAutoAuthRefresh';

describe('useAutoAuthRefresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('refreshes each signed-out provider once, in auto mode', async () => {
    vi.mocked(getProvidersNeedingAutoRefresh).mockResolvedValue([
      'trainingpeaks',
      'planmypeak',
    ]);
    const trainingpeaks = vi.fn().mockResolvedValue({ outcome: 'refreshed' });
    const planmypeak = vi
      .fn()
      .mockResolvedValue({ outcome: 'sign_in_required' });
    const onRefreshed = vi.fn();

    const { rerender } = renderHook(() =>
      useAutoAuthRefresh({ trainingpeaks, planmypeak }, onRefreshed)
    );
    rerender();

    await waitFor(() => {
      expect(onRefreshed).toHaveBeenCalledWith('trainingpeaks');
    });
    expect(trainingpeaks).toHaveBeenCalledTimes(1);
    expect(trainingpeaks).toHaveBeenCalledWith('auto');
    expect(planmypeak).toHaveBeenCalledWith('auto');
    expect(onRefreshed).toHaveBeenCalledTimes(1);
    expect(getProvidersNeedingAutoRefresh).toHaveBeenCalledTimes(1);
  });

  it('does nothing when no provider needs it', async () => {
    vi.mocked(getProvidersNeedingAutoRefresh).mockResolvedValue([]);
    const trainingpeaks = vi.fn();
    const planmypeak = vi.fn();

    renderHook(() =>
      useAutoAuthRefresh({ trainingpeaks, planmypeak }, vi.fn())
    );

    await waitFor(() => {
      expect(getProvidersNeedingAutoRefresh).toHaveBeenCalled();
    });
    expect(trainingpeaks).not.toHaveBeenCalled();
    expect(planmypeak).not.toHaveBeenCalled();
  });
});
