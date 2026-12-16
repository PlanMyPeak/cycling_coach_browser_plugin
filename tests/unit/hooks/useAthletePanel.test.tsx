import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useAthletePanel } from '@/hooks/useAthletePanel';

const authMock = vi.fn();
const connectionMock = vi.fn();
const matchMock = vi.fn();
const environmentMock = vi.fn();
const tabAthleteMock = vi.fn();

vi.mock('@/hooks/useMyPeakAuth', () => ({
  useMyPeakAuth: (): unknown => authMock(),
}));
vi.mock('@/hooks/useConnectionSettings', () => ({
  useConnectionSettings: (): unknown => connectionMock(),
}));
vi.mock('@/hooks/usePlanMyPeakAccountMatch', () => ({
  usePlanMyPeakAccountMatch: (): unknown => matchMock(),
}));
vi.mock('@/hooks/usePlanMyPeakEnvironment', () => ({
  usePlanMyPeakEnvironment: (): unknown => environmentMock(),
}));
vi.mock('@/hooks/useTabAthlete', () => ({
  useTabAthlete: (): unknown => tabAthleteMock(),
}));

const ID_ONE = '00000000-0000-4000-8000-000000000001';
const ID_TWO = '00000000-0000-4000-8000-000000000002';
const LOAD = {
  available: true,
  date: '2026-12-15',
  ctl: 61.2,
  atl: 70.5,
  tsb: -9.3,
  warmUp: false,
};
const WEEK = {
  weeks: [
    {
      isoWeek: '2026-W51',
      completedTss: 210,
      plannedTss: 300,
      durationSeconds: 14400,
      plannedDurationSeconds: null,
      activityCount: 3,
      plannedActivityCount: null,
      distanceMeters: null,
      energyKilojoules: null,
    },
  ],
};

const PROFILE = { displayName: 'Recorded Name', timeZone: 'Australia/Sydney' };
const WELLNESS = {
  days: [{ date: '2026-12-15', restingHeartRateBpm: 46, sleepHours: 8 }],
};
const LOAD_CHECK = { available: false, reason: 'no_planned_next_week' };
const EMPTY_RANGE = { start: '2026-01-01', end: '2026-03-31' };
const PEAK_POWER = {
  range: EMPTY_RANGE,
  workoutsWithPower: 0,
  allTime: [],
  days: [],
};
const POWER_MODEL = {
  range: EMPTY_RANGE,
  workoutsWithPower: 0,
  points: [],
  model: null,
};
const FATIGUE = {
  range: EMPTY_RANGE,
  workoutsWithPower: 0,
  freshPeaks: [],
  afterWork: [],
};

type Message = { type: string; tpAthleteId?: string; athleteId?: string };
type Responder = (message: Message) => unknown;

function respondWith(responder: Responder): void {
  vi.mocked(chrome.runtime.sendMessage).mockImplementation(((
    message: Message
  ) => Promise.resolve(responder(message))) as never);
}

function sentTypes(): string[] {
  return vi
    .mocked(chrome.runtime.sendMessage)
    .mock.calls.map((call) => (call[0] as Message).type);
}

function resolved(athleteId: string, displayName: string): unknown {
  return {
    success: true,
    data: { status: 'resolved', athleteId, displayName, source: 'lookup' },
  };
}

function linkedAthlete(message: Message): unknown {
  switch (message.type) {
    case 'RESOLVE_PLANMYPEAK_ATHLETE':
      return message.tpAthleteId === '4100001'
        ? resolved(ID_ONE, 'Athlete One')
        : resolved(ID_TWO, 'Athlete Two');
    case 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD':
      return { success: true, data: LOAD };
    case 'GET_PLANMYPEAK_ATHLETE_WEEK':
      return { success: true, data: WEEK };
    case 'GET_PLANMYPEAK_ATHLETE_PROFILE':
      return { success: true, data: PROFILE };
    case 'GET_PLANMYPEAK_ATHLETE_WELLNESS':
      return { success: true, data: WELLNESS };
    case 'GET_PLANMYPEAK_ATHLETE_LOAD_CHECK':
      return { success: true, data: LOAD_CHECK };
    case 'GET_PLANMYPEAK_ATHLETE_PEAK_POWER':
      return { success: true, data: PEAK_POWER };
    case 'GET_PLANMYPEAK_ATHLETE_POWER_MODEL':
      return { success: true, data: POWER_MODEL };
    case 'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE':
      return { success: true, data: FATIGUE };
    default:
      return { success: true };
  }
}

function showAthlete(tpAthleteId: string | null): void {
  tabAthleteMock.mockReturnValue({
    athlete: tpAthleteId ? { tpAthleteId, tpEnvironment: 'production' } : null,
    isLoading: false,
  });
}

function wrapper({ children }: { children: ReactNode }): ReactElement {
  const client = new QueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useAthletePanel', () => {
  beforeEach(() => {
    authMock.mockReturnValue({ isAuthenticated: true, isLoading: false });
    connectionMock.mockReturnValue({
      isPlanMyPeakEnabled: true,
      isLoading: false,
    });
    matchMock.mockReturnValue({ status: 'matched' });
    environmentMock.mockReturnValue({
      environment: 'production',
      hostLabel: 'portal.planmypeak.com',
      isLoading: false,
    });
    showAthlete('4100001');
    respondWith(linkedAthlete);
  });

  it('should ask the coach to sign in and send nothing without a session', async () => {
    authMock.mockReturnValue({ isAuthenticated: false, isLoading: false });

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    expect(result.current.state).toEqual({
      kind: 'sign_in',
      reason: 'signed_out',
    });
    expect(sentTypes()).toEqual([]);
  });

  it('should send nothing while the PlanMyPeak connection is off', () => {
    connectionMock.mockReturnValue({
      isPlanMyPeakEnabled: false,
      isLoading: false,
    });

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    expect(result.current.state).toEqual({
      kind: 'sign_in',
      reason: 'connection_off',
    });
    expect(sentTypes()).toEqual([]);
  });

  it('should block on a confirmed account mismatch and send nothing', () => {
    matchMock.mockReturnValue({ status: 'mismatch' });

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    expect(result.current.state).toEqual({ kind: 'mismatch' });
    expect(sentTypes()).toEqual([]);
  });

  it.each(['not-linked', 'unknown', 'not-enforced'])(
    'should not block on the account status %s',
    async (status) => {
      matchMock.mockReturnValue({ status });

      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      await waitFor(() => expect(result.current.state.kind).toBe('athlete'));
    }
  );

  it('should prompt for an athlete and send nothing when the tab shows none', () => {
    showAthlete(null);

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    expect(result.current.state).toEqual({ kind: 'no_athlete' });
    expect(sentTypes()).toEqual([]);
  });

  it('should be loading while auth or the tab is still being read', () => {
    authMock.mockReturnValue({ isAuthenticated: false, isLoading: true });

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    expect(result.current.state).toEqual({ kind: 'loading' });
  });

  it('should expose a resolved athlete with both sections', async () => {
    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    expect(result.current.state.kind).toBe('resolving');
    await waitFor(() => {
      const { state } = result.current;
      expect(state.kind).toBe('athlete');
      if (state.kind !== 'athlete') return;
      expect(state.trainingLoad.status).toBe('ready');
      expect(state.week.status).toBe('ready');
    });
    expect(result.current.state).toMatchObject({
      kind: 'athlete',
      athlete: { athleteId: ID_ONE, displayName: 'Athlete One' },
      trainingLoad: { status: 'ready', data: LOAD },
      week: { status: 'ready', data: WEEK },
    });
    expect(
      vi.mocked(chrome.runtime.sendMessage).mock.calls.map((call) => call[0])
    ).toContainEqual({
      type: 'RESOLVE_PLANMYPEAK_ATHLETE',
      tpAthleteId: '4100001',
      tpEnvironment: 'production',
    });
  });

  it('should report "not linked" and load no athlete data', async () => {
    respondWith(() => ({ success: true, data: { status: 'not_linked' } }));

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toEqual({ kind: 'not_linked' })
    );
    expect(sentTypes()).toEqual(['RESOLVE_PLANMYPEAK_ATHLETE']);
  });

  it('should report "unsupported" for a refused TrainingPeaks environment', async () => {
    respondWith(() => ({ success: true, data: { status: 'unsupported' } }));

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toEqual({ kind: 'unsupported' })
    );
  });

  it('should report "unavailable" with a retry when the lookup fails, without retrying itself', async () => {
    let fail = true;
    respondWith((message) =>
      fail
        ? { success: false, error: { message: 'HTTP 500', status: 500 } }
        : linkedAthlete(message)
    );

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    expect(sentTypes()).toEqual(['RESOLVE_PLANMYPEAK_ATHLETE']);

    fail = false;
    const { state } = result.current;
    if (state.kind !== 'unavailable') throw new Error('expected unavailable');
    act(() => state.retry());

    await waitFor(() => expect(result.current.state.kind).toBe('athlete'));
  });

  it('should ask for sign-in when a read is refused for lack of a session', async () => {
    respondWith(() => ({
      success: false,
      error: { message: 'Sign in', code: 'NO_TOKEN' },
    }));

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toEqual({
        kind: 'sign_in',
        reason: 'signed_out',
      })
    );
    expect(sentTypes()).toEqual(['RESOLVE_PLANMYPEAK_ATHLETE']);
  });

  it('should keep the athlete and the other section when one section fails', async () => {
    respondWith((message) =>
      message.type === 'GET_PLANMYPEAK_ATHLETE_WEEK'
        ? { success: false, error: { message: 'HTTP 500', status: 500 } }
        : linkedAthlete(message)
    );

    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'athlete',
        athlete: { displayName: 'Athlete One' },
        trainingLoad: { status: 'ready' },
        week: { status: 'error' },
      })
    );
  });

  it('should clear the first athlete and load the second when the tab switches', async () => {
    const { result, rerender } = renderHook(() => useAthletePanel(7), {
      wrapper,
    });
    await waitFor(() => expect(result.current.state.kind).toBe('athlete'));

    showAthlete('4100002');
    rerender();

    expect(result.current.state).toEqual({ kind: 'resolving' });
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'athlete',
        athlete: { athleteId: ID_TWO, displayName: 'Athlete Two' },
      })
    );
    const loadRequests = vi
      .mocked(chrome.runtime.sendMessage)
      .mock.calls.map((call) => call[0] as Message)
      .filter((m) => m.type === 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD');
    expect(loadRequests.map((m) => m.athleteId)).toEqual([ID_ONE, ID_TWO]);
  });

  it('should never expose a late answer for the previous athlete', async () => {
    let releaseFirst: (value: unknown) => void = () => undefined;
    vi.mocked(chrome.runtime.sendMessage).mockImplementation(((
      message: Message
    ) => {
      if (
        message.type === 'RESOLVE_PLANMYPEAK_ATHLETE' &&
        message.tpAthleteId === '4100001'
      ) {
        return new Promise((resolve) => {
          releaseFirst = resolve;
        });
      }
      return Promise.resolve(linkedAthlete(message));
    }) as never);
    const { result, rerender } = renderHook(() => useAthletePanel(7), {
      wrapper,
    });
    expect(result.current.state.kind).toBe('resolving');

    showAthlete('4100002');
    rerender();
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'athlete',
        athlete: { athleteId: ID_TWO },
      })
    );

    await act(async () => {
      releaseFirst(resolved(ID_ONE, 'Athlete One'));
    });

    expect(result.current.state).toMatchObject({
      kind: 'athlete',
      athlete: { athleteId: ID_TWO, displayName: 'Athlete Two' },
    });
    expect(JSON.stringify(result.current.state)).not.toContain('Athlete One');
  });

  it('should stop showing an athlete when the session ends', async () => {
    const { result, rerender } = renderHook(() => useAthletePanel(7), {
      wrapper,
    });
    await waitFor(() => expect(result.current.state.kind).toBe('athlete'));

    authMock.mockReturnValue({ isAuthenticated: false, isLoading: false });
    rerender();

    expect(result.current.state).toEqual({
      kind: 'sign_in',
      reason: 'signed_out',
    });
  });

  it("should read the athlete's profile and wellness and date today in their time zone", async () => {
    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'athlete',
        wellness: { status: 'ready', data: WELLNESS },
      })
    );
    const state = result.current.state as { today: string };
    await waitFor(() =>
      expect((result.current.state as { today: string }).today).toBe(
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Australia/Sydney',
        }).format(new Date())
      )
    );
    expect(state.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sentTypes()).toEqual(
      expect.arrayContaining([
        'GET_PLANMYPEAK_ATHLETE_PROFILE',
        'GET_PLANMYPEAK_ATHLETE_WELLNESS',
      ])
    );
  });

  it('should ask for the load check of the week PlanMyPeak calls current, after the week is read', async () => {
    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        loadCheck: { status: 'ready', data: LOAD_CHECK },
      })
    );
    const sent = vi
      .mocked(chrome.runtime.sendMessage)
      .mock.calls.map((call) => call[0] as Message & { isoWeek?: string })
      .filter(
        (message) => message.type === 'GET_PLANMYPEAK_ATHLETE_LOAD_CHECK'
      );
    expect(sent).toEqual([
      {
        type: 'GET_PLANMYPEAK_ATHLETE_LOAD_CHECK',
        athleteId: ID_ONE,
        isoWeek: '2026-W51',
      },
    ]);
  });

  it('should not ask for the load check when the week cannot be read', async () => {
    respondWith((message) =>
      message.type === 'GET_PLANMYPEAK_ATHLETE_WEEK'
        ? { success: false, error: { message: 'HTTP 500' } }
        : linkedAthlete(message)
    );
    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toMatchObject({ week: { status: 'error' } })
    );
    expect(sentTypes()).not.toContain('GET_PLANMYPEAK_ATHLETE_LOAD_CHECK');
  });

  it('should not request the sections the coach has hidden', async () => {
    const { result } = renderHook(
      () =>
        useAthletePanel(7, {
          trainingLoad: true,
          week: false,
          wellness: false,
          loadCheck: true,
          peakPower: false,
          powerModel: false,
          fatigueResistance: false,
        }),
      { wrapper }
    );

    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'athlete',
        trainingLoad: { status: 'ready' },
      })
    );
    expect(sentTypes()).toContain('GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD');
    expect(sentTypes()).not.toContain('GET_PLANMYPEAK_ATHLETE_WEEK');
    expect(sentTypes()).not.toContain('GET_PLANMYPEAK_ATHLETE_WELLNESS');
    // The load check needs the week it is asked for.
    expect(sentTypes()).not.toContain('GET_PLANMYPEAK_ATHLETE_LOAD_CHECK');
  });

  it('should not request hidden sections on a refresh either', async () => {
    const { result } = renderHook(
      () =>
        useAthletePanel(7, {
          trainingLoad: true,
          week: false,
          wellness: false,
          loadCheck: false,
          peakPower: false,
          powerModel: false,
          fatigueResistance: false,
        }),
      { wrapper }
    );
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        kind: 'athlete',
        trainingLoad: { status: 'ready' },
      })
    );
    const loadReads = (): number =>
      sentTypes().filter(
        (type) => type === 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD'
      ).length;
    const before = loadReads();

    act(() => result.current.refresh());

    await waitFor(() => expect(loadReads()).toBeGreaterThan(before));
    expect(sentTypes()).not.toContain('GET_PLANMYPEAK_ATHLETE_WEEK');
    expect(sentTypes()).not.toContain('GET_PLANMYPEAK_ATHLETE_WELLNESS');
    expect(sentTypes()).not.toContain('GET_PLANMYPEAK_ATHLETE_LOAD_CHECK');
  });

  describe('power analysis reads', () => {
    type PowerMessage = Message & {
      start?: string;
      end?: string;
      today?: string;
    };
    const sent = (type: string): PowerMessage[] =>
      vi
        .mocked(chrome.runtime.sendMessage)
        .mock.calls.map((call) => call[0] as PowerMessage)
        .filter((message) => message.type === type);

    it('should ask for the 90 days ending on the athlete own today, once the time zone is known', async () => {
      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      await waitFor(() =>
        expect(result.current.state).toMatchObject({
          kind: 'athlete',
          peakPower: { status: 'ready' },
          powerModel: { status: 'ready' },
          fatigueResistance: { status: 'ready' },
        })
      );
      const state = result.current.state as { today: string };
      const peak = sent('GET_PLANMYPEAK_ATHLETE_PEAK_POWER');
      expect(peak).toHaveLength(1);
      expect(peak[0]).toMatchObject({
        athleteId: ID_ONE,
        end: state.today,
        today: state.today,
      });
      expect(
        (Date.parse(`${peak[0].end}T00:00:00Z`) -
          Date.parse(`${peak[0].start}T00:00:00Z`)) /
          86400000
      ).toBe(89);
      for (const type of [
        'GET_PLANMYPEAK_ATHLETE_POWER_MODEL',
        'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE',
      ]) {
        expect(sent(type)).toHaveLength(1);
        expect(sent(type)[0]).toMatchObject({
          athleteId: ID_ONE,
          start: peak[0].start,
          end: peak[0].end,
        });
      }
    });

    it('should still ask when the athlete record cannot be read', async () => {
      respondWith((message) =>
        message.type === 'GET_PLANMYPEAK_ATHLETE_PROFILE'
          ? { success: false, error: { message: 'boom' } }
          : linkedAthlete(message)
      );

      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      await waitFor(() =>
        expect(result.current.state).toMatchObject({
          kind: 'athlete',
          powerModel: { status: 'ready' },
        })
      );
    });

    it('should fail one power section without touching the others', async () => {
      respondWith((message) =>
        message.type === 'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE'
          ? { success: false, error: { message: 'boom', status: 502 } }
          : linkedAthlete(message)
      );

      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      await waitFor(() =>
        expect(result.current.state).toMatchObject({
          kind: 'athlete',
          trainingLoad: { status: 'ready' },
          peakPower: { status: 'ready' },
          fatigueResistance: { status: 'error' },
        })
      );
    });

    it('should not request the power reads the coach has hidden', async () => {
      const { result } = renderHook(
        () =>
          useAthletePanel(7, {
            trainingLoad: true,
            week: true,
            wellness: true,
            loadCheck: true,
            peakPower: false,
            powerModel: true,
            fatigueResistance: false,
          }),
        { wrapper }
      );

      await waitFor(() =>
        expect(result.current.state).toMatchObject({
          kind: 'athlete',
          powerModel: { status: 'ready' },
        })
      );
      expect(sentTypes()).not.toContain('GET_PLANMYPEAK_ATHLETE_PEAK_POWER');
      expect(sentTypes()).not.toContain(
        'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE'
      );
    });
  });

  it('should keep the name the lookup gave a linked athlete', async () => {
    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(sentTypes()).toContain('GET_PLANMYPEAK_ATHLETE_PROFILE')
    );
    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        athlete: { displayName: 'Athlete One', source: 'lookup' },
      })
    );
  });

  it('should name an overridden athlete from their own record, keeping the override mark', async () => {
    respondWith((message) =>
      message.type === 'RESOLVE_PLANMYPEAK_ATHLETE'
        ? {
            success: true,
            data: {
              status: 'resolved',
              athleteId: ID_ONE,
              displayName: 'Athlete 4100001 (lookup override)',
              source: 'override',
            },
          }
        : linkedAthlete(message)
    );
    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        athlete: { displayName: 'Recorded Name', source: 'override' },
      })
    );
  });

  it('should keep the placeholder name and the data when the profile read fails', async () => {
    respondWith((message) => {
      if (message.type === 'RESOLVE_PLANMYPEAK_ATHLETE') {
        return {
          success: true,
          data: {
            status: 'resolved',
            athleteId: ID_ONE,
            displayName: 'Athlete 4100001 (lookup override)',
            source: 'override',
          },
        };
      }
      return message.type === 'GET_PLANMYPEAK_ATHLETE_PROFILE'
        ? { success: false, error: { message: 'HTTP 500' } }
        : linkedAthlete(message);
    });
    const { result } = renderHook(() => useAthletePanel(7), { wrapper });

    await waitFor(() =>
      expect(result.current.state).toMatchObject({
        athlete: { displayName: 'Athlete 4100001 (lookup override)' },
        trainingLoad: { status: 'ready' },
        week: { status: 'ready' },
      })
    );
  });

  describe('dev-only typed athlete id (no TrainingPeaks athlete in the tab)', () => {
    beforeEach(() => {
      showAthlete(null);
      environmentMock.mockReturnValue({
        environment: 'staging',
        hostLabel: 'staging.app.planmypeak.com',
        isLoading: false,
      });
    });

    it('should show the typed athlete and read its data without a lookup', async () => {
      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      act(() => result.current.setTypedAthleteId(` ${ID_ONE} `));

      await waitFor(() =>
        expect(result.current.state).toMatchObject({
          kind: 'athlete',
          athlete: { athleteId: ID_ONE, source: 'override' },
          trainingLoad: { status: 'ready', data: LOAD },
          week: { status: 'ready', data: WEEK },
        })
      );
      expect(sentTypes()).not.toContain('RESOLVE_PLANMYPEAK_ATHLETE');
    });

    it('should go back to prompting when the typed id is cleared', async () => {
      const { result } = renderHook(() => useAthletePanel(7), { wrapper });
      act(() => result.current.setTypedAthleteId(ID_ONE));
      await waitFor(() => expect(result.current.state.kind).toBe('athlete'));

      act(() => result.current.setTypedAthleteId(null));

      expect(result.current.state).toEqual({ kind: 'no_athlete' });
    });

    it('should refuse an id that is not a PlanMyPeak athlete id', () => {
      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      expect(() => result.current.setTypedAthleteId('../coaches/me')).toThrow(
        /1 to 64 letters/
      );
      expect(result.current.state).toEqual({ kind: 'no_athlete' });
    });

    it('should never apply on production PlanMyPeak', () => {
      environmentMock.mockReturnValue({
        environment: 'production',
        hostLabel: 'portal.planmypeak.com',
        isLoading: false,
      });
      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      act(() => result.current.setTypedAthleteId(ID_ONE));

      expect(result.current.state).toEqual({ kind: 'no_athlete' });
      expect(sentTypes()).toEqual([]);
    });

    it('should never replace the athlete the tab is showing', async () => {
      showAthlete('4100001');
      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      act(() => result.current.setTypedAthleteId(ID_TWO));

      await waitFor(() => expect(result.current.state.kind).toBe('athlete'));
      expect(result.current.state).toMatchObject({
        athlete: { athleteId: ID_ONE, source: 'lookup' },
      });
    });

    it.each([
      [
        'signed out',
        (): void =>
          void authMock.mockReturnValue({
            isAuthenticated: false,
            isLoading: false,
          }),
      ],
      [
        'account mismatch',
        (): void => void matchMock.mockReturnValue({ status: 'mismatch' }),
      ],
    ])('should show nothing when %s', (_name, arrange) => {
      arrange();
      const { result } = renderHook(() => useAthletePanel(7), { wrapper });

      act(() => result.current.setTypedAthleteId(ID_ONE));

      expect(result.current.state.kind).not.toBe('athlete');
      expect(sentTypes()).toEqual([]);
    });
  });
});
