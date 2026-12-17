import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import {
  useActivityPanel,
  type ActivityPanelTarget,
} from '@/hooks/useActivityPanel';

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';
const ACTIVITY_ID = '00000000-0000-4000-8000-0000000000a1';
const TARGET: ActivityPanelTarget = {
  environment: 'staging',
  tpEnvironment: 'production',
  tpAthleteId: '4100001',
  athleteId: ATHLETE_ID,
  tpWorkoutId: '9000001',
};
const ALL = { efforts: true, comparison: true };

const REVIEW = {
  activityId: ACTIVITY_ID,
  title: 'Sweet spot',
  hasComparableSessions: true,
};
const EFFORTS = { efforts: [] };
const COMPARISON = { eligible: true, sessions: [] };

type Answer =
  | { success: true; data: unknown }
  | { success: false; error: { message: string } };
let answers: Record<
  string,
  Answer | ((message: Record<string, unknown>) => Answer)
>;

function sent(): string[] {
  return vi
    .mocked(chrome.runtime.sendMessage)
    .mock.calls.map(([message]) => (message as { type: string }).type);
}

function wrapper({ children }: { children: ReactNode }): ReactElement {
  const client = new QueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useActivityPanel', () => {
  beforeEach(() => {
    answers = {
      RESOLVE_PLANMYPEAK_ACTIVITY: {
        success: true,
        data: {
          status: 'resolved',
          activityId: ACTIVITY_ID,
          source: 'override',
        },
      },
      GET_PLANMYPEAK_ACTIVITY_REVIEW: { success: true, data: REVIEW },
      GET_PLANMYPEAK_ACTIVITY_EFFORTS: { success: true, data: EFFORTS },
      GET_PLANMYPEAK_ACTIVITY_COMPARISON: { success: true, data: COMPARISON },
    };
    vi.mocked(chrome.runtime.sendMessage).mockReset();
    vi.mocked(chrome.runtime.sendMessage).mockImplementation(((
      message: Record<string, unknown>
    ) => {
      const answer = answers[message.type as string];
      return Promise.resolve(
        typeof answer === 'function' ? answer(message) : answer
      );
    }) as never);
  });

  it('should be idle and send nothing while no workout is open', () => {
    const { result } = renderHook(() => useActivityPanel(null, ALL), {
      wrapper,
    });

    expect(result.current).toEqual({ kind: 'idle' });
    expect(sent()).toEqual([]);
  });

  it('should say "not available" and read nothing when no answer names the activity', async () => {
    answers.RESOLVE_PLANMYPEAK_ACTIVITY = {
      success: true,
      data: { status: 'not_available' },
    };

    const { result } = renderHook(() => useActivityPanel(TARGET, ALL), {
      wrapper,
    });

    await waitFor(() => expect(result.current.kind).toBe('not_available'));
    expect(sent()).toEqual(['RESOLVE_PLANMYPEAK_ACTIVITY']);
  });

  it('should carry the lookup as the source of an activity PlanMyPeak named', async () => {
    answers.RESOLVE_PLANMYPEAK_ACTIVITY = {
      success: true,
      data: { status: 'resolved', activityId: ACTIVITY_ID, source: 'lookup' },
    };

    const { result } = renderHook(() => useActivityPanel(TARGET, ALL), {
      wrapper,
    });

    await waitFor(() =>
      expect(result.current).toMatchObject({
        kind: 'activity',
        source: 'lookup',
      })
    );
  });

  it('should read the review for the resolved athlete, then the efforts and the comparison', async () => {
    const { result } = renderHook(() => useActivityPanel(TARGET, ALL), {
      wrapper,
    });

    await waitFor(() =>
      expect(result.current).toMatchObject({
        kind: 'activity',
        source: 'override',
        review: REVIEW,
        efforts: { status: 'ready', data: EFFORTS },
        comparison: { status: 'ready', data: COMPARISON },
      })
    );
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'RESOLVE_PLANMYPEAK_ACTIVITY',
      athleteId: ATHLETE_ID,
      tpAthleteId: '4100001',
      tpEnvironment: 'production',
      tpWorkoutId: '9000001',
    });
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'GET_PLANMYPEAK_ACTIVITY_REVIEW',
      activityId: ACTIVITY_ID,
      athleteId: ATHLETE_ID,
    });
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'GET_PLANMYPEAK_ACTIVITY_EFFORTS',
      activityId: ACTIVITY_ID,
      athleteId: ATHLETE_ID,
    });
  });

  it('should ask for nothing more when the review fails, and offer a retry', async () => {
    answers.GET_PLANMYPEAK_ACTIVITY_REVIEW = {
      success: false,
      error: { message: 'refused' },
    };

    const { result } = renderHook(() => useActivityPanel(TARGET, ALL), {
      wrapper,
    });

    await waitFor(() => expect(result.current.kind).toBe('unavailable'));
    expect(sent()).not.toContain('GET_PLANMYPEAK_ACTIVITY_EFFORTS');
    expect(sent()).not.toContain('GET_PLANMYPEAK_ACTIVITY_COMPARISON');

    answers.GET_PLANMYPEAK_ACTIVITY_REVIEW = { success: true, data: REVIEW };
    (result.current as { retry: () => void }).retry();

    await waitFor(() => expect(result.current.kind).toBe('activity'));
  });

  it('should be unavailable when the activity cannot be resolved', async () => {
    answers.RESOLVE_PLANMYPEAK_ACTIVITY = {
      success: false,
      error: { message: 'down' },
    };

    const { result } = renderHook(() => useActivityPanel(TARGET, ALL), {
      wrapper,
    });

    await waitFor(() => expect(result.current.kind).toBe('unavailable'));
    expect(sent()).toEqual(['RESOLVE_PLANMYPEAK_ACTIVITY']);
  });

  it('should not ask for a comparison PlanMyPeak says does not exist', async () => {
    answers.GET_PLANMYPEAK_ACTIVITY_REVIEW = {
      success: true,
      data: { ...REVIEW, hasComparableSessions: false },
    };

    const { result } = renderHook(() => useActivityPanel(TARGET, ALL), {
      wrapper,
    });

    await waitFor(() =>
      expect(result.current).toMatchObject({
        kind: 'activity',
        comparison: null,
        efforts: { status: 'ready' },
      })
    );
    expect(sent()).not.toContain('GET_PLANMYPEAK_ACTIVITY_COMPARISON');
  });

  it('should not ask for the reads of hidden sections', async () => {
    const { result } = renderHook(
      () => useActivityPanel(TARGET, { efforts: false, comparison: false }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.kind).toBe('activity'));
    expect(sent()).toEqual([
      'RESOLVE_PLANMYPEAK_ACTIVITY',
      'GET_PLANMYPEAK_ACTIVITY_REVIEW',
    ]);
  });

  it('should keep one failed section to itself', async () => {
    answers.GET_PLANMYPEAK_ACTIVITY_EFFORTS = {
      success: false,
      error: { message: 'down' },
    };

    const { result } = renderHook(() => useActivityPanel(TARGET, ALL), {
      wrapper,
    });

    await waitFor(() =>
      expect(result.current).toMatchObject({
        kind: 'activity',
        efforts: { status: 'error' },
        comparison: { status: 'ready' },
      })
    );
  });

  it('should show nothing of the previous workout while the next one loads', async () => {
    let release: (answer: Answer) => void = () => undefined;
    const { result, rerender } = renderHook(
      ({ target }: { target: ActivityPanelTarget }) =>
        useActivityPanel(target, ALL),
      { wrapper, initialProps: { target: TARGET } }
    );
    await waitFor(() => expect(result.current.kind).toBe('activity'));

    vi.mocked(chrome.runtime.sendMessage).mockImplementation(((
      message: Record<string, unknown>
    ) =>
      message.type === 'RESOLVE_PLANMYPEAK_ACTIVITY'
        ? new Promise<Answer>((resolve) => {
            release = resolve;
          })
        : Promise.resolve(answers[message.type as string])) as never);
    rerender({ target: { ...TARGET, tpWorkoutId: '9000002' } });

    expect(result.current).toEqual({ kind: 'resolving' });

    release({ success: true, data: { status: 'not_available' } });
    await waitFor(() => expect(result.current.kind).toBe('not_available'));
  });

  describe('typed activity id (development only)', () => {
    const TYPED = '00000000-0000-4000-8000-0000000000b2';

    it('should read the typed activity in place of the resolved one, through the same athlete check', async () => {
      const { result } = renderHook(
        () => useActivityPanel(TARGET, ALL, TYPED),
        { wrapper }
      );

      await waitFor(() => expect(result.current.kind).toBe('activity'));
      expect(sent()).not.toContain('RESOLVE_PLANMYPEAK_ACTIVITY');
      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'GET_PLANMYPEAK_ACTIVITY_REVIEW',
        activityId: TYPED,
        athleteId: ATHLETE_ID,
      });
    });

    it('should show nothing when the typed activity is refused', async () => {
      answers.GET_PLANMYPEAK_ACTIVITY_REVIEW = {
        success: false,
        error: { message: 'not this athlete' },
      };

      const { result } = renderHook(
        () => useActivityPanel(TARGET, ALL, TYPED),
        { wrapper }
      );

      await waitFor(() => expect(result.current.kind).toBe('unavailable'));
      expect(sent()).toEqual(['GET_PLANMYPEAK_ACTIVITY_REVIEW']);
    });

    it('should ignore a typed id against production PlanMyPeak', async () => {
      const { result } = renderHook(
        () =>
          useActivityPanel(
            { ...TARGET, environment: 'production' },
            ALL,
            TYPED
          ),
        { wrapper }
      );

      await waitFor(() => expect(result.current.kind).toBe('activity'));
      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'GET_PLANMYPEAK_ACTIVITY_REVIEW',
          activityId: ACTIVITY_ID,
        })
      );
      expect(chrome.runtime.sendMessage).not.toHaveBeenCalledWith(
        expect.objectContaining({ activityId: TYPED })
      );
    });

    it('should ignore a typed id in a distribution build', async () => {
      vi.resetModules();
      vi.stubEnv('DEV', false);
      vi.stubEnv('VITE_PLANMYPEAK_TARGET', 'production');
      const built = await import('@/hooks/useActivityPanel');

      const { result } = renderHook(
        () => built.useActivityPanel(TARGET, ALL, TYPED),
        { wrapper }
      );

      await waitFor(() => expect(result.current.kind).toBe('activity'));
      expect(chrome.runtime.sendMessage).not.toHaveBeenCalledWith(
        expect.objectContaining({ activityId: TYPED })
      );
      vi.unstubAllEnvs();
      vi.resetModules();
    });
  });
});
