/**
 * The three athlete side panel messages: extension pages only, fail closed,
 * and health events that carry no athlete information.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/telemetryService', () => ({
  captureTelemetry: vi.fn(),
}));
vi.mock('@/services/authRefreshService', () => ({
  refreshProviderAuth: vi.fn(),
}));

import { handleMessage } from '@/background/messageHandler';
import { captureTelemetry } from '@/services/telemetryService';
import { STORAGE_KEYS } from '@/utils/constants';
import type { RuntimeMessage } from '@/types';

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';
const panelSender = {
  id: 'test-extension',
  url: 'chrome-extension://test-extension/src/sidepanel/index.html?tabId=7',
} as chrome.runtime.MessageSender;
const trainingPeaksTab = {
  id: 'test-extension',
  tab: {
    id: 7,
    url: 'https://app.trainingpeaks.com/#calendar/athletes/4100001',
  },
  origin: 'https://app.trainingpeaks.com',
} as chrome.runtime.MessageSender;
const planMyPeakTab = {
  id: 'test-extension',
  tab: { id: 8, url: 'https://portal.planmypeak.com/athletes' },
  origin: 'https://portal.planmypeak.com',
} as chrome.runtime.MessageSender;

const RESOLVE: RuntimeMessage = {
  type: 'RESOLVE_PLANMYPEAK_ATHLETE',
  tpAthleteId: '4100001',
  tpEnvironment: 'production',
};
const LOAD: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD',
  athleteId: ATHLETE_ID,
};
const WEEK: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ATHLETE_WEEK',
  athleteId: ATHLETE_ID,
};
const PROFILE: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ATHLETE_PROFILE',
  athleteId: ATHLETE_ID,
};
const WELLNESS: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ATHLETE_WELLNESS',
  athleteId: ATHLETE_ID,
};
const LOAD_CHECK: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ATHLETE_LOAD_CHECK',
  athleteId: ATHLETE_ID,
  isoWeek: '2026-W51',
};

const POWER_RANGE = { start: '2026-09-18', end: '2026-12-16' };
const PEAK_POWER: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ATHLETE_PEAK_POWER',
  athleteId: ATHLETE_ID,
  ...POWER_RANGE,
  today: '2026-12-16',
};
const POWER_MODEL: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ATHLETE_POWER_MODEL',
  athleteId: ATHLETE_ID,
  ...POWER_RANGE,
};
const FATIGUE_RESISTANCE: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE',
  athleteId: ATHLETE_ID,
  ...POWER_RANGE,
};

const fetchMock = vi.fn();

function base64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function jwt(expiresInSeconds: number): string {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return [
    base64Url('{"alg":"HS256"}'),
    base64Url(JSON.stringify({ sub: 'coach', exp })),
    'sig',
  ].join('.');
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function useEnvironment(
  environment: 'production' | 'staging' | 'local'
): Promise<void> {
  await chrome.storage.local.set({
    [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: environment,
    [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: jwt(3600),
    [STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP]: Date.now(),
    [STORAGE_KEYS.MYPEAK_TOKEN_ENVIRONMENT]: environment,
  });
}

const WEEK_BODY = {
  weeks: [
    {
      isoWeek: '2026-W51',
      totals: { activityCount: 3, durationSeconds: 14400, tss: 210 },
      plannedTss: 300,
    },
  ],
};

describe('athlete side panel messages', () => {
  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    await useEnvironment('production');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('sender gate', () => {
    it.each([
      ['RESOLVE_PLANMYPEAK_ATHLETE', RESOLVE],
      ['GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD', LOAD],
      ['GET_PLANMYPEAK_ATHLETE_WEEK', WEEK],
      ['GET_PLANMYPEAK_ATHLETE_PROFILE', PROFILE],
      ['GET_PLANMYPEAK_ATHLETE_WELLNESS', WELLNESS],
      ['GET_PLANMYPEAK_ATHLETE_LOAD_CHECK', LOAD_CHECK],
      ['GET_PLANMYPEAK_ATHLETE_PEAK_POWER', PEAK_POWER],
      ['GET_PLANMYPEAK_ATHLETE_POWER_MODEL', POWER_MODEL],
      ['GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE', FATIGUE_RESISTANCE],
    ])(
      'should refuse %s from a tab without calling PlanMyPeak',
      async (_n, message) => {
        for (const sender of [trainingPeaksTab, planMyPeakTab]) {
          const response = await handleMessage(message, sender);

          expect(response).toMatchObject({ success: false });
        }
        expect(fetchMock).not.toHaveBeenCalled();
        expect(captureTelemetry).not.toHaveBeenCalled();
      }
    );

    it('should serve every read to an extension page', async () => {
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse(200, {
            athleteId: ATHLETE_ID,
            displayName: 'Example Athlete',
          })
        )
        .mockResolvedValueOnce(
          jsonResponse(200, {
            available: true,
            days: [
              {
                date: '2026-12-15',
                ctl: 60,
                atl: 65,
                tsb: -5,
                warmUp: false,
                projected: false,
              },
            ],
          })
        )
        .mockResolvedValueOnce(jsonResponse(200, WEEK_BODY))
        .mockResolvedValueOnce(
          jsonResponse(200, {
            athlete: { firstName: 'Example', lastName: 'Athlete' },
          })
        )
        .mockResolvedValueOnce(
          jsonResponse(200, {
            days: [
              { date: '2026-12-15', restingHeartRateBpm: 46, sleepHours: 8 },
            ],
          })
        );

      expect(await handleMessage(RESOLVE, panelSender)).toEqual({
        success: true,
        data: {
          status: 'resolved',
          athleteId: ATHLETE_ID,
          displayName: 'Example Athlete',
          source: 'lookup',
        },
      });
      expect(await handleMessage(LOAD, panelSender)).toMatchObject({
        success: true,
        data: { available: true, days: [{ date: '2026-12-15', ctl: 60 }] },
      });
      expect(await handleMessage(WEEK, panelSender)).toMatchObject({
        success: true,
        data: { weeks: [{ isoWeek: '2026-W51', completedTss: 210 }] },
      });
      expect(await handleMessage(PROFILE, panelSender)).toEqual({
        success: true,
        data: { displayName: 'Example Athlete', timeZone: null },
      });
      expect(await handleMessage(WELLNESS, panelSender)).toEqual({
        success: true,
        data: {
          days: [
            { date: '2026-12-15', restingHeartRateBpm: 46, sleepHours: 8 },
          ],
        },
      });
      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should serve the load check and refuse a malformed week', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          components: {
            loadProgression: {
              available: false,
              suppressedReason: 'no_planned_next_week',
            },
          },
        })
      );

      expect(await handleMessage(LOAD_CHECK, panelSender)).toEqual({
        success: true,
        data: { available: false, reason: 'no_planned_next_week' },
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const refused = await handleMessage(
        { ...LOAD_CHECK, isoWeek: '../coaches' } as RuntimeMessage,
        panelSender
      );
      expect(refused).toMatchObject({ success: false });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should serve the power analysis reads to the panel and refuse bad dates', async () => {
      fetchMock.mockImplementation(async () =>
        jsonResponse(200, {
          range: POWER_RANGE,
          workoutsWithPower: 0,
          points: [],
          model: null,
        })
      );

      expect(await handleMessage(POWER_MODEL, panelSender)).toEqual({
        success: true,
        data: {
          range: POWER_RANGE,
          workoutsWithPower: 0,
          points: [],
          model: null,
        },
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);

      for (const message of [
        { ...POWER_MODEL, start: '2026-12-17' },
        { ...FATIGUE_RESISTANCE, end: 'tomorrow' },
        { ...PEAK_POWER, today: 20261216 },
        { ...PEAK_POWER, athleteId: '../coaches' },
      ]) {
        expect(
          await handleMessage(message as RuntimeMessage, panelSender)
        ).toMatchObject({ success: false });
      }
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should report a failed power analysis read by operation only', async () => {
      fetchMock.mockImplementation(async () => jsonResponse(503, {}));

      await handleMessage(PEAK_POWER, panelSender);
      await handleMessage(POWER_MODEL, panelSender);
      await handleMessage(FATIGUE_RESISTANCE, panelSender);

      expect(vi.mocked(captureTelemetry).mock.calls.map(([e]) => e)).toEqual(
        ['peak_power', 'power_model', 'fatigue_resistance'].map(
          (operation) => ({
            name: 'extension_athlete_panel_read_failed',
            operation,
            failureCode: expect.any(String),
            httpStatus: 503,
          })
        )
      );
    });

    it('should send only read requests', async () => {
      fetchMock.mockImplementation(async () => jsonResponse(200, WEEK_BODY));

      await handleMessage(RESOLVE, panelSender);
      await handleMessage(LOAD, panelSender);
      await handleMessage(WEEK, panelSender);
      await handleMessage(PROFILE, panelSender);
      await handleMessage(WELLNESS, panelSender);
      await handleMessage(LOAD_CHECK, panelSender);
      await handleMessage(PEAK_POWER, panelSender);
      await handleMessage(POWER_MODEL, panelSender);
      await handleMessage(FATIGUE_RESISTANCE, panelSender);

      expect(fetchMock).toHaveBeenCalledTimes(9);
      for (const call of fetchMock.mock.calls) {
        const init = call[1] as RequestInit;
        expect(init.method ?? 'GET').toBe('GET');
        expect(init.body).toBeUndefined();
      }
    });
  });

  describe('RESOLVE_PLANMYPEAK_ATHLETE', () => {
    it('should refuse a sandbox athlete against production without a fetch', async () => {
      const response = await handleMessage(
        { ...RESOLVE, tpEnvironment: 'sandbox' } as RuntimeMessage,
        panelSender
      );

      expect(response).toEqual({
        success: true,
        data: { status: 'unsupported' },
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should resolve a sandbox athlete against staging', async () => {
      await useEnvironment('staging');
      fetchMock.mockResolvedValue(jsonResponse(404, {}));

      const response = await handleMessage(
        { ...RESOLVE, tpEnvironment: 'sandbox' } as RuntimeMessage,
        panelSender
      );

      expect(response).toEqual({
        success: true,
        data: { status: 'not_linked' },
      });
    });

    it.each(['abc', '', '41/../me', 4100001])(
      'should refuse the malformed athlete id %j',
      async (tpAthleteId) => {
        const response = await handleMessage(
          { ...RESOLVE, tpAthleteId } as never,
          panelSender
        );

        expect(response).toMatchObject({ success: false });
        expect(fetchMock).not.toHaveBeenCalled();
      }
    );

    it('should refuse an unknown TrainingPeaks environment', async () => {
      const response = await handleMessage(
        { ...RESOLVE, tpEnvironment: 'other' } as never,
        panelSender
      );

      expect(response).toMatchObject({ success: false });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('dev-only lookup mock', () => {
    // What a local-target build is given by its ignored pair file.
    const PAIR = { tpAthleteId: '4100001', planMyPeakAthleteId: ATHLETE_ID };

    beforeEach(async () => {
      await useEnvironment('staging');
    });

    it('should resolve the mocked athlete without a fetch', async () => {
      vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', PAIR);

      const response = await handleMessage(RESOLVE, panelSender);

      expect(response).toEqual({
        success: true,
        data: {
          status: 'resolved',
          athleteId: ATHLETE_ID,
          displayName: 'Athlete 4100001 (lookup mock)',
          source: 'override',
        },
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should answer not found for any other athlete without a fetch', async () => {
      vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', PAIR);

      const response = await handleMessage(
        { ...RESOLVE, tpAthleteId: '4100002' } as RuntimeMessage,
        panelSender
      );

      expect(response).toEqual({
        success: true,
        data: { status: 'not_linked' },
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should answer not found for a sandbox athlete with the same number', async () => {
      vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', PAIR);

      const response = await handleMessage(
        { ...RESOLVE, tpEnvironment: 'sandbox' } as RuntimeMessage,
        panelSender
      );

      expect(response).toEqual({
        success: true,
        data: { status: 'not_linked' },
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should send the real lookup on production PlanMyPeak', async () => {
      vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', PAIR);
      await useEnvironment('production');
      fetchMock.mockResolvedValue(jsonResponse(404, {}));

      const response = await handleMessage(RESOLVE, panelSender);

      expect(response).toEqual({
        success: true,
        data: { status: 'not_linked' },
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['no pair', null],
      ['a pair with a malformed id', { ...PAIR, tpAthleteId: 'abc' }],
    ])('should send the real lookup with %s', async (_name, pair) => {
      vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', pair);
      fetchMock.mockResolvedValue(jsonResponse(404, {}));

      await handleMessage(RESOLVE, panelSender);

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should still refuse a tab', async () => {
      vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', PAIR);

      const response = await handleMessage(RESOLVE, trainingPeaksTab);

      expect(response).toMatchObject({ success: false });
      expect(JSON.stringify(response)).not.toContain(ATHLETE_ID);
    });

    it('should still refuse sandbox against production', async () => {
      vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', {
        ...PAIR,
        tpEnvironment: 'sandbox',
      });
      await useEnvironment('production');

      const response = await handleMessage(
        { ...RESOLVE, tpEnvironment: 'sandbox' } as RuntimeMessage,
        panelSender
      );

      expect(response).toEqual({
        success: true,
        data: { status: 'unsupported' },
      });
    });
  });

  describe('health event', () => {
    it.each([
      ['lookup', RESOLVE],
      ['training_load', LOAD],
      ['week', WEEK],
    ] as const)(
      'should report a failed %s with only its kind, a code and the status',
      async (operation, message) => {
        fetchMock.mockResolvedValue(
          jsonResponse(500, { error: `boom for ${ATHLETE_ID} 4100001` })
        );

        await handleMessage(message, panelSender);

        expect(captureTelemetry).toHaveBeenCalledTimes(1);
        const event = vi.mocked(captureTelemetry).mock.calls[0][0];
        expect(event).toEqual({
          name: 'extension_athlete_panel_read_failed',
          operation,
          failureCode: expect.any(String),
          httpStatus: 500,
        });
        expect(JSON.stringify(event)).not.toContain('4100001');
        expect(JSON.stringify(event)).not.toContain(ATHLETE_ID);
      }
    );

    it.each([
      ['lookup', RESOLVE],
      ['training_load', LOAD],
      ['week', WEEK],
    ] as const)(
      'should report an unexpected %s response shape as a validation failure',
      async (operation, message) => {
        fetchMock.mockResolvedValue(jsonResponse(200, { unexpected: true }));

        await handleMessage(message, panelSender);

        expect(captureTelemetry).toHaveBeenCalledWith({
          name: 'extension_athlete_panel_read_failed',
          operation,
          failureCode: 'validation_failed',
        });
      }
    );

    it('should report a network failure without a status', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await handleMessage(WEEK, panelSender);

      expect(captureTelemetry).toHaveBeenCalledWith({
        name: 'extension_athlete_panel_read_failed',
        operation: 'week',
        failureCode: 'network_request_failed',
      });
    });

    it('should not report a lookup 404', async () => {
      fetchMock.mockResolvedValue(jsonResponse(404, { error: 'Not found' }));

      await handleMessage(RESOLVE, panelSender);

      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should not report a read that was not sent for lack of a session', async () => {
      await chrome.storage.local.remove(STORAGE_KEYS.MYPEAK_AUTH_TOKEN);

      for (const message of [RESOLVE, LOAD, WEEK]) {
        const response = await handleMessage(message, panelSender);
        expect(response).toMatchObject({
          success: false,
          error: { code: 'NO_TOKEN' },
        });
      }

      expect(fetchMock).not.toHaveBeenCalled();
      expect(captureTelemetry).not.toHaveBeenCalled();
      expect(chrome.tabs.create).not.toHaveBeenCalled();
    });

    it('should not wait for the report before answering', async () => {
      vi.mocked(captureTelemetry).mockImplementation(
        (() => new Promise(() => undefined)) as never
      );
      fetchMock.mockResolvedValue(jsonResponse(500, {}));

      const response = await handleMessage(WEEK, panelSender);

      expect(response).toMatchObject({ success: false });
    });
  });
});
