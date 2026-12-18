/**
 * A person's own data in the side panel: reads for the session's own athlete
 * go to PlanMyPeak's athlete routes only, reads for anyone else to the coach
 * routes only, decided in the background by equality with `/me`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/telemetryService', () => ({
  captureTelemetry: vi.fn(),
}));
vi.mock('@/services/authRefreshService', () => ({
  refreshProviderAuth: vi.fn(),
}));

import { handleMessage } from '@/background/messageHandler';
import {
  athleteReadScope,
  clearSessionAthleteCache,
  getSessionAthlete,
} from '@/background/athletePanel/sessionAthlete';
import { PANEL_STALE_MS } from '@/hooks/athletePanelQueryKeys';
import { captureTelemetry } from '@/services/telemetryService';
import { STORAGE_KEYS } from '@/utils/constants';
import type { RuntimeMessage } from '@/types';

const OWN = '00000000-0000-4000-8000-00000000000a';
const COACHED = '00000000-0000-4000-8000-00000000000b';
const ACTIVITY = '00000000-0000-4000-8000-0000000000a1';

const panelSender = {
  id: 'test-extension',
  url: 'chrome-extension://test-extension/src/sidepanel/index.html?tabId=7',
} as chrome.runtime.MessageSender;

function base64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function jwt(sub: string): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return [
    base64Url('{"alg":"HS256"}'),
    base64Url(JSON.stringify({ sub, exp })),
    'sig',
  ].join('.');
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** A coach who is also an athlete: both profiles in `/me`. */
const DUAL_SESSION = {
  roles: ['coach', 'athlete'],
  coach: { id: 'coach-1', firstName: 'Example', lastName: 'Coach' },
  athlete: { id: OWN, firstName: 'Example', timeZone: ' Europe/Lisbon ' },
};

const WEEKLY_SUMMARY = {
  weeks: [
    {
      isoWeek: '2026-W51',
      totals: { tss: 120, durationSeconds: 7200, activityCount: 2 },
      plannedTss: 300,
      compliance: null,
    },
  ],
};

const fetchMock = vi.fn();
let meResponse: () => Response = () => jsonResponse(200, DUAL_SESSION);

function route(): void {
  fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname;
    if (path === '/api/backend/me') return meResponse();
    if (path.endsWith('/weekly-summary')) {
      return jsonResponse(200, WEEKLY_SUMMARY);
    }
    throw new Error(`Unexpected request: ${path}`);
  });
}

function paths(): string[] {
  return fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname);
}

async function signIn(sub: string, environment = 'production'): Promise<void> {
  await chrome.storage.local.set({
    [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: environment,
    [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: jwt(sub),
    [STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP]: Date.now(),
    [STORAGE_KEYS.MYPEAK_TOKEN_ENVIRONMENT]: environment,
  });
}

describe('own data in the side panel', () => {
  beforeEach(async () => {
    clearSessionAthleteCache();
    fetchMock.mockReset();
    vi.mocked(captureTelemetry).mockClear();
    meResponse = () => jsonResponse(200, DUAL_SESSION);
    route();
    vi.stubGlobal('fetch', fetchMock);
    await signIn('person-1');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('session athlete', () => {
    it('should read /me once per subject and environment', async () => {
      await getSessionAthlete();
      await getSessionAthlete();
      expect(await athleteReadScope(OWN)).toEqual({
        success: true,
        data: 'own',
      });
      expect(await athleteReadScope(COACHED)).toEqual({
        success: true,
        data: 'coach',
      });

      expect(paths()).toEqual(['/api/backend/me']);
    });

    it('should share one /me read between reads that start together', async () => {
      await Promise.all([athleteReadScope(OWN), athleteReadScope(COACHED)]);

      expect(paths()).toEqual(['/api/backend/me']);
    });

    it('should keep only the id and a trimmed time zone', async () => {
      expect(await getSessionAthlete()).toEqual({
        success: true,
        data: { athleteId: OWN, timeZone: 'Europe/Lisbon' },
      });
    });

    it('should read again for another token subject', async () => {
      await getSessionAthlete();
      await signIn('person-2');
      await getSessionAthlete();

      expect(paths()).toEqual(['/api/backend/me', '/api/backend/me']);
    });

    it('should read again after an environment switch', async () => {
      await getSessionAthlete();
      await signIn('person-1', 'staging');
      await getSessionAthlete();

      expect(paths()).toHaveLength(2);
      expect(new URL(String(fetchMock.mock.calls[1][0])).host).toBe(
        'staging.app.planmypeak.com'
      );
    });

    it('should read again once the answer is older than the panel stale time', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      await getSessionAthlete();
      vi.setSystemTime(Date.now() + PANEL_STALE_MS + 1);
      await getSessionAthlete();

      expect(paths()).toHaveLength(2);
    });

    it('should never write the session athlete to storage', async () => {
      vi.mocked(chrome.storage.local.set).mockClear();

      await getSessionAthlete();
      await athleteReadScope(OWN);

      expect(chrome.storage.local.set).not.toHaveBeenCalled();
    });
  });

  describe('reads', () => {
    const week = (athleteId: string): RuntimeMessage => ({
      type: 'GET_PLANMYPEAK_ATHLETE_WEEK',
      athleteId,
    });

    it('should read the own week from the athlete route only', async () => {
      const response = await handleMessage(week(OWN), panelSender);

      expect(response).toMatchObject({ success: true });
      expect(paths()).toEqual([
        '/api/backend/me',
        '/api/backend/athlete/me/weekly-summary',
      ]);
    });

    it("should read a coached athlete's week from the coach route only", async () => {
      await handleMessage(week(COACHED), panelSender);

      expect(paths()).toEqual([
        '/api/backend/me',
        `/api/backend/athletes/${COACHED}/weekly-summary`,
      ]);
    });

    it.each<[string, RuntimeMessage, string]>([
      [
        'wellness',
        { type: 'GET_PLANMYPEAK_ATHLETE_WELLNESS', athleteId: OWN },
        '/api/backend/athlete/me/daily-wellness',
      ],
      [
        'load check',
        {
          type: 'GET_PLANMYPEAK_ATHLETE_LOAD_CHECK',
          athleteId: OWN,
          isoWeek: '2026-W51',
        },
        '/api/backend/athlete/me/weeks/2026-W51/absorption',
      ],
    ])(
      'should read the own %s from the athlete route only',
      async (_name, message, path) => {
        fetchMock.mockImplementation(async () =>
          jsonResponse(503, { message: 'stop here' })
        );
        meResponse = () => jsonResponse(200, DUAL_SESSION);
        fetchMock.mockImplementationOnce(async () => meResponse());

        await handleMessage(message, panelSender);

        expect(paths()).toEqual(['/api/backend/me', path]);
      }
    );

    it('should report a failed /me read as the failure of the read that needed it', async () => {
      meResponse = () => jsonResponse(503, { message: 'down' });

      await handleMessage(week(OWN), panelSender);

      expect(vi.mocked(captureTelemetry).mock.calls[0][0]).toMatchObject({
        name: 'extension_athlete_panel_read_failed',
        operation: 'week',
        httpStatus: 503,
      });
    });

    it('should fail without any athlete read when /me cannot be read', async () => {
      meResponse = () => jsonResponse(503, { message: 'down' });

      const response = await handleMessage(week(OWN), panelSender);

      expect(response).toMatchObject({ success: false });
      expect(paths()).toEqual(['/api/backend/me']);
    });

    it('should answer an own 404 as not served, unreported', async () => {
      fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
        const path = new URL(String(input)).pathname;
        if (path === '/api/backend/me') return meResponse();
        return jsonResponse(404, { message: 'Not found' });
      });

      expect(await handleMessage(week(OWN), panelSender)).toMatchObject({
        success: false,
        error: { code: 'NOT_SERVED' },
      });
      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should serve the own profile from /me without another request', async () => {
      expect(
        await handleMessage(
          { type: 'GET_PLANMYPEAK_ATHLETE_PROFILE', athleteId: OWN },
          panelSender
        )
      ).toEqual({ success: true, data: { timeZone: 'Europe/Lisbon' } });
      expect(paths()).toEqual(['/api/backend/me']);
    });

    describe('own training load', () => {
      const LOAD: RuntimeMessage = {
        type: 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD',
        athleteId: OWN,
      };
      const day = (
        date: string,
        ctl: number,
        extra: Record<string, unknown> = {}
      ): Record<string, unknown> => ({
        date,
        ctl,
        atl: 3,
        tsb: ctl - 3,
        tss: 0,
        projected: false,
        warmUp: false,
        ...extra,
      });

      function summaryWith(weeks: unknown[]): void {
        fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
          const url = new URL(String(input));
          if (url.pathname === '/api/backend/me') return meResponse();
          if (url.pathname === '/api/backend/athlete/me/weekly-summary') {
            return jsonResponse(200, { version: 1, athleteId: OWN, weeks });
          }
          throw new Error(`Unexpected request: ${url.pathname}`);
        });
      }

      beforeEach(async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
        // A token that is current at the fixed time.
        await signIn('person-1');
      });

      it("should read the athlete weekly summary's daily fitness, through tomorrow's week", async () => {
        summaryWith([]);

        await handleMessage(LOAD, panelSender);

        const url = new URL(String(fetchMock.mock.calls[1][0]));
        expect(url.pathname).toBe('/api/backend/athlete/me/weekly-summary');
        expect(Object.fromEntries(url.searchParams)).toEqual({
          weeks: '8',
          endWeek: '2026-W51',
          dailyFitness: 'true',
        });
        expect(paths()).not.toContain(
          `/api/backend/athletes/${OWN}/training-load`
        );
      });

      it('should flatten the weeks, drop projected and out-of-range days and skip unavailable weeks', async () => {
        summaryWith([
          {
            isoWeek: '2026-W44',
            dailyFitness: { available: false, reason: 'no_seed' },
          },
          {
            isoWeek: '2026-W45',
            dailyFitness: {
              available: true,
              days: [day('2026-11-02', 20), day('2026-11-03', 21)],
            },
          },
          {
            isoWeek: '2026-W51',
            dailyFitness: {
              available: true,
              plannedSessionsWithoutTss: 0,
              days: [
                day('2026-12-18', 27.3, { warmUp: true }),
                day('2026-12-17', 28),
                day('2026-12-20', 26, { projected: true }),
              ],
            },
          },
          { isoWeek: '2026-W52' },
        ]);

        expect(await handleMessage(LOAD, panelSender)).toEqual({
          success: true,
          data: {
            available: true,
            days: [
              { date: '2026-11-03', ctl: 21, atl: 3, tsb: 18, warmUp: false },
              { date: '2026-12-17', ctl: 28, atl: 3, tsb: 25, warmUp: false },
              {
                date: '2026-12-18',
                ctl: 27.3,
                atl: 3,
                tsb: 24.3,
                warmUp: true,
              },
            ],
          },
        });
      });

      it('should report fitness unavailable when no week has daily fitness', async () => {
        summaryWith([
          {
            isoWeek: '2026-W51',
            dailyFitness: { available: false, reason: 'no_seed' },
          },
        ]);

        expect(await handleMessage(LOAD, panelSender)).toEqual({
          success: true,
          data: { available: false },
        });
      });

      it("should still read a coached athlete's training load from the coach route", async () => {
        fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
          const url = new URL(String(input));
          if (url.pathname === '/api/backend/me') return meResponse();
          return jsonResponse(200, { available: false, reason: 'no_seed' });
        });

        await handleMessage(
          { type: 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD', athleteId: COACHED },
          panelSender
        );

        expect(paths()).toEqual([
          '/api/backend/me',
          `/api/backend/athletes/${COACHED}/training-load`,
        ]);
      });
    });

    const POWER_READS: [string, RuntimeMessage, string][] = [
      [
        'peak power',
        {
          type: 'GET_PLANMYPEAK_ATHLETE_PEAK_POWER',
          athleteId: OWN,
          start: '2026-09-20',
          end: '2026-12-18',
          today: '2026-12-18',
        },
        'performance',
      ],
      [
        'power model',
        {
          type: 'GET_PLANMYPEAK_ATHLETE_POWER_MODEL',
          athleteId: OWN,
          start: '2026-09-20',
          end: '2026-12-18',
        },
        'power-duration-model',
      ],
      [
        'fatigue resistance',
        {
          type: 'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE',
          athleteId: OWN,
          start: '2026-09-20',
          end: '2026-12-18',
        },
        'fatigue-resistance',
      ],
    ];

    function performanceAnswers(status: number, body: unknown): void {
      fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
        const path = new URL(String(input)).pathname;
        if (path === '/api/backend/me') return meResponse();
        return jsonResponse(status, body);
      });
    }

    it.each(POWER_READS)(
      'should read the own %s from the performance app by the own id',
      async (_name, message, view) => {
        performanceAnswers(500, { message: 'x' });

        await handleMessage(message, panelSender);

        expect(paths()).toEqual([
          '/api/backend/me',
          `/performance/api/athletes/${OWN}/${view}`,
        ]);
      }
    );

    it.each(
      POWER_READS.flatMap(([name, message]) =>
        [401, 403, 404].map(
          (status) =>
            [name, status, message] as [string, number, RuntimeMessage]
        )
      )
    )(
      'should show the own %s refused with %i as not served, unreported',
      async (_name, status, message) => {
        performanceAnswers(status, { code: 'forbidden', message: 'x' });

        expect(await handleMessage(message, panelSender)).toMatchObject({
          success: false,
          error: { code: 'NOT_SERVED' },
        });
        expect(captureTelemetry).not.toHaveBeenCalled();
      }
    );

    it('should show an own power read as not served when the performance app has no upstream view yet', async () => {
      performanceAnswers(502, {
        code: 'upstream_error',
        message: 'does not provide this view yet',
      });

      expect(await handleMessage(POWER_READS[1][1], panelSender)).toMatchObject(
        { success: false, error: { code: 'NOT_SERVED' } }
      );
      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should report a 502 without upstream_error as a failure', async () => {
      performanceAnswers(502, { message: 'Bad gateway' });

      expect(await handleMessage(POWER_READS[1][1], panelSender)).toMatchObject(
        { success: false, error: { status: 502 } }
      );
      expect(captureTelemetry).toHaveBeenCalled();
    });

    it('should report any other failure of an own power read', async () => {
      performanceAnswers(500, { message: 'x' });

      await handleMessage(POWER_READS[0][1], panelSender);

      expect(vi.mocked(captureTelemetry).mock.calls[0][0]).toMatchObject({
        operation: 'peak_power',
        httpStatus: 500,
      });
    });

    it.each([
      ['review', 'GET_PLANMYPEAK_ACTIVITY_REVIEW'],
      ['efforts', 'GET_PLANMYPEAK_ACTIVITY_EFFORTS'],
      ['comparison', 'GET_PLANMYPEAK_ACTIVITY_COMPARISON'],
    ] as const)(
      'should send the own activity %s to the athlete route',
      async (path, type) => {
        await handleMessage(
          { type, activityId: ACTIVITY, athleteId: OWN } as RuntimeMessage,
          panelSender
        );
        await handleMessage(
          { type, activityId: ACTIVITY, athleteId: COACHED } as RuntimeMessage,
          panelSender
        );

        expect(paths().filter((entry) => entry !== '/api/backend/me')).toEqual([
          `/api/backend/athlete/me/activities/${ACTIVITY}/${path}`,
          `/api/backend/activities/${ACTIVITY}/${path}`,
        ]);
      }
    );
  });
});
