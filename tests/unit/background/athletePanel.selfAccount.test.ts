/**
 * RESOLVE_PLANMYPEAK_SELF_ACCOUNT: an athlete's own calendar resolves only
 * when PlanMyPeak's athlete session and the signed-in TrainingPeaks user are
 * confirmed to be the same person.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/telemetryService', () => ({
  captureTelemetry: vi.fn(),
}));
vi.mock('@/services/authRefreshService', () => ({
  refreshProviderAuth: vi.fn(),
}));
vi.mock('@/services/trainingPeaksConfigService', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@/services/trainingPeaksConfigService')
    >();
  return { ...actual, getTrainingPeaksEnvironment: vi.fn() };
});

import { handleMessage } from '@/background/messageHandler';
import { captureTelemetry } from '@/services/telemetryService';
import { getTrainingPeaksEnvironment } from '@/services/trainingPeaksConfigService';
import { STORAGE_KEYS } from '@/utils/constants';
import type { RuntimeMessage } from '@/types';

const OWN_ATHLETE = '00000000-0000-4000-8000-00000000000a';
const OTHER_ATHLETE = '00000000-0000-4000-8000-00000000000b';
const TP_USER = 4100001;

const MESSAGE: RuntimeMessage = { type: 'RESOLVE_PLANMYPEAK_SELF_ACCOUNT' };
const panelSender = {
  id: 'test-extension',
  url: 'chrome-extension://test-extension/src/sidepanel/index.html?tabId=7',
} as chrome.runtime.MessageSender;
const trainingPeaksTab = {
  id: 'test-extension',
  tab: { id: 7, url: 'https://app.trainingpeaks.com/#calendar' },
  origin: 'https://app.trainingpeaks.com',
} as chrome.runtime.MessageSender;

const ATHLETE_SESSION = {
  userId: '00000000-0000-4000-8000-0000000000ff',
  roles: ['athlete'],
  athlete: {
    id: OWN_ATHLETE,
    firstName: 'Example',
    lastName: 'Athlete',
    email: 'athlete@example.com',
    coach: { firstName: 'Example', lastName: 'Coach' },
  },
  coach: null,
};
const COACH_SESSION = {
  coach: { id: 'coach-1', firstName: 'Example', lastName: 'Coach' },
};
const TP_USER_BODY = {
  user: {
    userId: TP_USER,
    email: 'athlete@example.com',
    firstName: 'Example',
    lastName: 'Athlete',
    timeZone: 'UTC',
  },
};

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function jwt(): string {
  const encode = (value: string): string =>
    btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return [
    encode('{"alg":"HS256"}'),
    encode(JSON.stringify({ sub: 'athlete', exp })),
    'sig',
  ].join('.');
}

interface Routes {
  me: Response;
  tpUser?: Response;
  selfLookup?: Response;
}

function route(routes: Routes): void {
  fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/backend/me')) return routes.me;
    if (url.endsWith('/users/v3/user') && routes.tpUser) return routes.tpUser;
    if (
      url.includes('/api/backend/me/lookup/training-peaks/') &&
      routes.selfLookup
    ) {
      return routes.selfLookup;
    }
    throw new Error(`Unexpected request: ${url}`);
  });
}

function requested(fragment: string): string[] {
  return fetchMock.mock.calls
    .map((call) => String(call[0]))
    .filter((url) => url.includes(fragment));
}

describe('RESOLVE_PLANMYPEAK_SELF_ACCOUNT', () => {
  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(getTrainingPeaksEnvironment).mockResolvedValue('production');
    await chrome.storage.local.set({
      [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: 'production',
      [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: jwt(),
      [STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP]: Date.now(),
      [STORAGE_KEYS.MYPEAK_TOKEN_ENVIRONMENT]: 'production',
      [STORAGE_KEYS.AUTH_TOKEN]: 'tp-token',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should refuse a sender with a tab without calling anything', async () => {
    const response = await handleMessage(MESSAGE, trainingPeaksTab);

    expect(response).toMatchObject({ success: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should answer without any request while TrainingPeaks is not signed in', async () => {
    await chrome.storage.local.remove(STORAGE_KEYS.AUTH_TOKEN);

    expect(await handleMessage(MESSAGE, panelSender)).toMatchObject({
      success: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(captureTelemetry).not.toHaveBeenCalled();
  });

  it('should confirm the athlete when the self-lookup names the session athlete', async () => {
    route({
      me: jsonResponse(200, ATHLETE_SESSION),
      tpUser: jsonResponse(200, TP_USER_BODY),
      selfLookup: jsonResponse(200, {
        athleteId: OWN_ATHLETE,
        displayName: 'Example Athlete',
      }),
    });

    expect(await handleMessage(MESSAGE, panelSender)).toEqual({
      success: true,
      data: {
        kind: 'athlete',
        tpAthleteId: String(TP_USER),
        tpEnvironment: 'production',
        athleteId: OWN_ATHLETE,
        displayName: 'Example Athlete',
      },
    });
    expect(requested('/lookup/training-peaks/')).toEqual([
      `https://portal.planmypeak.com/api/backend/me/lookup/training-peaks/${TP_USER}`,
    ]);
  });

  it('should not confirm when the lookup names another athlete, such as one the user coaches', async () => {
    route({
      me: jsonResponse(200, ATHLETE_SESSION),
      tpUser: jsonResponse(200, TP_USER_BODY),
      selfLookup: jsonResponse(200, {
        athleteId: OTHER_ATHLETE,
        displayName: 'Someone Else',
      }),
    });

    expect(await handleMessage(MESSAGE, panelSender)).toEqual({
      success: true,
      data: { kind: 'unconfirmed' },
    });
  });

  it('should not confirm when the TrainingPeaks user is not linked to the athlete', async () => {
    route({
      me: jsonResponse(200, ATHLETE_SESSION),
      tpUser: jsonResponse(200, TP_USER_BODY),
      selfLookup: jsonResponse(404, { code: 'not_found' }),
    });

    expect(await handleMessage(MESSAGE, panelSender)).toEqual({
      success: true,
      data: { kind: 'unconfirmed' },
    });
  });

  it('should return a refused self-lookup as a failure without reporting it', async () => {
    route({
      me: jsonResponse(200, ATHLETE_SESSION),
      tpUser: jsonResponse(200, TP_USER_BODY),
      selfLookup: jsonResponse(403, { code: 'forbidden' }),
    });

    expect(await handleMessage(MESSAGE, panelSender)).toMatchObject({
      success: false,
    });
    expect(captureTelemetry).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: 'extension_athlete_panel_read_failed' })
    );
  });

  it('should confirm a coach who is also an athlete on their own calendar', async () => {
    route({
      me: jsonResponse(200, {
        ...ATHLETE_SESSION,
        roles: ['coach', 'athlete'],
        coach: COACH_SESSION.coach,
      }),
      tpUser: jsonResponse(200, TP_USER_BODY),
      selfLookup: jsonResponse(200, {
        athleteId: OWN_ATHLETE,
        displayName: 'Example Athlete',
      }),
    });

    expect(await handleMessage(MESSAGE, panelSender)).toMatchObject({
      success: true,
      data: { kind: 'athlete', athleteId: OWN_ATHLETE },
    });
  });

  it('should not fall back to the coach lookup on the own-calendar path', async () => {
    route({
      me: jsonResponse(200, ATHLETE_SESSION),
      tpUser: jsonResponse(200, TP_USER_BODY),
      selfLookup: jsonResponse(404, { code: 'not_found' }),
    });

    await handleMessage(MESSAGE, panelSender);

    expect(requested('/athletes/lookup/')).toEqual([]);
  });

  it('should answer not_athlete for a session without an athlete profile without asking TrainingPeaks', async () => {
    route({ me: jsonResponse(200, COACH_SESSION) });

    expect(await handleMessage(MESSAGE, panelSender)).toEqual({
      success: true,
      data: { kind: 'not_athlete' },
    });
    expect(requested('/users/v3/user')).toEqual([]);
    expect(requested('/lookup/')).toEqual([]);
  });

  it('should fail without a lookup when the TrainingPeaks user cannot be read', async () => {
    route({
      me: jsonResponse(200, ATHLETE_SESSION),
      tpUser: jsonResponse(500, {}),
    });

    expect(await handleMessage(MESSAGE, panelSender)).toMatchObject({
      success: false,
    });
    expect(requested('/lookup/')).toEqual([]);
  });

  it('should not look up a sandbox TrainingPeaks user against production', async () => {
    vi.mocked(getTrainingPeaksEnvironment).mockResolvedValue('sandbox');
    route({
      me: jsonResponse(200, ATHLETE_SESSION),
      tpUser: jsonResponse(200, TP_USER_BODY),
    });

    expect(await handleMessage(MESSAGE, panelSender)).toEqual({
      success: true,
      data: { kind: 'unconfirmed' },
    });
    expect(requested('/lookup/')).toEqual([]);
  });
});
