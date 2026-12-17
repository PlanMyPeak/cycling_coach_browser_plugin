/**
 * A distribution build has no lookup mock: even handed a pair, it calls the
 * real lookup.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/telemetryService', () => ({
  captureTelemetry: vi.fn(),
}));

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';
const panelSender = { id: 'test-extension' } as chrome.runtime.MessageSender;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('RESOLVE_PLANMYPEAK_ATHLETE in a production build', () => {
  it('should call the real lookup even when a pair is present', async () => {
    vi.resetModules();
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_PLANMYPEAK_TARGET', 'production');
    const { STORAGE_KEYS } = await import('@/utils/constants');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `${btoa('{"alg":"HS256"}')}.${btoa(JSON.stringify({ sub: 'c', exp })).replace(/=+$/, '')}.sig`;
    await chrome.storage.local.set({
      [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: token,
      [STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP]: Date.now(),
      [STORAGE_KEYS.MYPEAK_TOKEN_ENVIRONMENT]: 'production',
      // Ignored by a production build, which offers production only.
      [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: 'staging',
    });
    vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', {
      tpAthleteId: '4100001',
      planMyPeakAthleteId: ATHLETE_ID,
    });
    const fetchMock = vi.fn(async () => new Response('{}', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const { handleMessage } = await import('@/background/messageHandler');

    const response = await handleMessage(
      {
        type: 'RESOLVE_PLANMYPEAK_ATHLETE',
        tpAthleteId: '4100001',
        tpEnvironment: 'production',
      },
      panelSender
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      'https://portal.planmypeak.com/api/'
    );
    expect(response).toEqual({ success: true, data: { status: 'not_linked' } });
  });
});

describe('RESOLVE_PLANMYPEAK_ACTIVITY', () => {
  const ACTIVITY_ID = '00000000-0000-4000-8000-0000000000a1';
  const MESSAGE = {
    type: 'RESOLVE_PLANMYPEAK_ACTIVITY',
    athleteId: ATHLETE_ID,
    tpAthleteId: '4100001',
    tpEnvironment: 'production',
    tpWorkoutId: '9000001',
  } as const;

  async function resolveIn(
    target: 'local' | 'production'
  ): Promise<{ response: unknown; fetchMock: ReturnType<typeof vi.fn> }> {
    vi.resetModules();
    vi.stubEnv('DEV', target === 'local');
    vi.stubEnv('VITE_PLANMYPEAK_TARGET', target);
    const { STORAGE_KEYS } = await import('@/utils/constants');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `${btoa('{"alg":"HS256"}')}.${btoa(JSON.stringify({ sub: 'c', exp })).replace(/=+$/, '')}.sig`;
    await chrome.storage.local.set({
      [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: token,
      [STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP]: Date.now(),
      // A production build offers production only; a local build keeps staging.
      [STORAGE_KEYS.MYPEAK_TOKEN_ENVIRONMENT]:
        target === 'local' ? 'staging' : 'production',
      [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: 'staging',
    });
    vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', {
      tpAthleteId: '4100001',
      planMyPeakAthleteId: ATHLETE_ID,
      planMyPeakActivityId: ACTIVITY_ID,
    });
    const fetchMock = vi.fn(
      async () =>
        new Response('{"code":"not_found"}', {
          status: 404,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    const { handleMessage } = await import('@/background/messageHandler');
    return { response: await handleMessage(MESSAGE, panelSender), fetchMock };
  }

  it('should name the mocked activity in a local-target build', async () => {
    const { response, fetchMock } = await resolveIn('local');

    expect(response).toEqual({
      success: true,
      data: { status: 'resolved', activityId: ACTIVITY_ID, source: 'override' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should ask the real lookup in a production build, even when a mock is present', async () => {
    const { response, fetchMock } = await resolveIn('production');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      `/activities/lookup/training-peaks/9000001`
    );
    expect(response).toEqual({
      success: true,
      data: { status: 'not_available' },
    });
  });
});
