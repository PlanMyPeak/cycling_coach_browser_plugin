/**
 * A distribution build has no lookup override: a typed id left in session
 * storage is ignored and the real lookup is called.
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
  it('should call the real lookup even with a stale typed id in storage', async () => {
    vi.resetModules();
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_PLANMYPEAK_TARGET', 'production');
    const { STORAGE_KEYS } = await import('@/utils/constants');
    const { ATHLETE_LOOKUP_OVERRIDE_SESSION_KEY } =
      await import('@/services/athleteLookupOverride');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `${btoa('{"alg":"HS256"}')}.${btoa(JSON.stringify({ sub: 'c', exp })).replace(/=+$/, '')}.sig`;
    await chrome.storage.local.set({
      [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: token,
      [STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP]: Date.now(),
      [STORAGE_KEYS.MYPEAK_TOKEN_ENVIRONMENT]: 'production',
      // Ignored by a production build, which offers production only.
      [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: 'staging',
    });
    await chrome.storage.session.set({
      [ATHLETE_LOOKUP_OVERRIDE_SESSION_KEY]: {
        'production:production:4100001': ATHLETE_ID,
        'staging:production:4100001': ATHLETE_ID,
        'local:production:4100001': ATHLETE_ID,
      },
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
