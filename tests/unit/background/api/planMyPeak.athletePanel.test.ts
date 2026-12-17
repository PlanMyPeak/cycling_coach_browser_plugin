/**
 * The three PlanMyPeak reads behind the athlete side panel.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchPlanMyPeakAthleteFatigueResistance,
  fetchPlanMyPeakAthleteLoadCheck,
  fetchPlanMyPeakAthletePeakPower,
  fetchPlanMyPeakAthletePowerModel,
  fetchPlanMyPeakAthleteProfile,
  fetchPlanMyPeakAthleteTrainingLoad,
  fetchPlanMyPeakAthleteWeek,
  fetchPlanMyPeakAthleteWellness,
  lookupPlanMyPeakAthlete,
} from '@/background/api/planMyPeak';
import { resetPlanMyPeakAuthRecovery } from '@/background/api/planMyPeakAuthRecovery';
import { refreshProviderAuth } from '@/services/authRefreshService';
import {
  PLANMYPEAK_ATHLETE_LOOKUP_PATH,
  PLANMYPEAK_COACH_ATHLETE_LOOKUP_PATH,
  STORAGE_KEYS,
} from '@/utils/constants';

vi.mock('@/services/authRefreshService', () => ({
  refreshProviderAuth: vi.fn(),
}));

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';
const API = 'https://portal.planmypeak.com/api';
const PERFORMANCE = 'https://portal.planmypeak.com/performance/api';
const RANGE = { start: '2026-09-18', end: '2026-12-16' };

function base64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function jwt(expiresInSeconds: number, subject: string): string {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return [
    base64Url('{"alg":"HS256"}'),
    base64Url(JSON.stringify({ sub: subject, exp })),
    'sig',
  ].join('.');
}

async function storeCredential(token: string): Promise<void> {
  await chrome.storage.local.set({
    [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: token,
    [STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP]: Date.now(),
    [STORAGE_KEYS.MYPEAK_TOKEN_ENVIRONMENT]: 'production',
  });
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function day(
  date: string,
  ctl: number,
  flags: { projected?: boolean; warmUp?: boolean } = {}
): Record<string, unknown> {
  return {
    date,
    tss: 50,
    ctl,
    atl: ctl + 5,
    tsb: -5,
    warmUp: flags.warmUp ?? false,
    projected: flags.projected ?? false,
  };
}

describe('PlanMyPeak athlete panel reads', () => {
  const fetchMock = vi.fn();

  beforeEach(async () => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({
      [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: 'production',
    });
    resetPlanMyPeakAuthRecovery();
    vi.mocked(refreshProviderAuth).mockReset();
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    await storeCredential(jwt(3600, 'coach'));
  });

  describe('lookupPlanMyPeakAthlete', () => {
    it('should resolve a linked athlete through the lookup path constant', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          athleteId: ATHLETE_ID,
          displayName: 'Example Athlete',
        })
      );

      const result = await lookupPlanMyPeakAthlete('4100001');

      expect(result).toEqual({
        success: true,
        data: {
          status: 'resolved',
          athleteId: ATHLETE_ID,
          displayName: 'Example Athlete',
        },
      });
      expect(fetchMock.mock.calls[0][0]).toBe(
        `${API}${PLANMYPEAK_ATHLETE_LOOKUP_PATH('4100001')}`
      );
      expect(
        (fetchMock.mock.calls[0][1] as RequestInit).method
      ).toBeUndefined();
    });

    it('should fall back to the coach lookup while the role-neutral one does not resolve', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(404, { error: 'Not found' }))
        .mockResolvedValueOnce(
          jsonResponse(200, {
            athleteId: ATHLETE_ID,
            displayName: 'Example Athlete',
          })
        );

      const result = await lookupPlanMyPeakAthlete('4100001');

      expect(result).toMatchObject({
        success: true,
        data: { status: 'resolved', athleteId: ATHLETE_ID },
      });
      expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
        `${API}${PLANMYPEAK_ATHLETE_LOOKUP_PATH('4100001')}`,
        `${API}${PLANMYPEAK_COACH_ATHLETE_LOOKUP_PATH('4100001')}`,
      ]);
    });

    it('should not ask the coach lookup when the role-neutral one resolves', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          athleteId: ATHLETE_ID,
          displayName: 'Example Athlete',
        })
      );

      await lookupPlanMyPeakAthlete('4100001');

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should report "not linked" when PlanMyPeak answers 404', async () => {
      fetchMock.mockResolvedValue(jsonResponse(404, { error: 'Not found' }));

      const result = await lookupPlanMyPeakAthlete('4100001');

      expect(result).toEqual({ success: true, data: { status: 'not_linked' } });
    });

    it('should fail when the lookup answers with a server error', async () => {
      fetchMock.mockResolvedValue(jsonResponse(500, { error: 'boom' }));

      const result = await lookupPlanMyPeakAthlete('4100001');

      expect(result).toMatchObject({ success: false, error: { status: 500 } });
    });

    it('should fail when the request cannot be sent', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      const result = await lookupPlanMyPeakAthlete('4100001');

      expect(result.success).toBe(false);
    });

    it('should fail when the answer has no athlete id', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, { displayName: 'Example Athlete' })
      );

      const result = await lookupPlanMyPeakAthlete('4100001');

      expect(result).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
    });

    it('should refuse an id that is not digits without sending anything', async () => {
      const result = await lookupPlanMyPeakAthlete('41/../me');

      expect(result.success).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('fetchPlanMyPeakAthleteTrainingLoad', () => {
    it('should ask for 45 days of history through tomorrow in UTC', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, { available: true, days: [day('2026-12-16', 60)] })
      );

      await fetchPlanMyPeakAthleteTrainingLoad(
        ATHLETE_ID,
        new Date('2026-12-16T23:30:00Z')
      );

      expect(fetchMock.mock.calls[0][0]).toBe(
        `${API}/backend/athletes/${ATHLETE_ID}/training-load?startDate=2026-11-01&endDate=2026-12-17`
      );
    });

    it('should return the completed days oldest first, at full precision, without projections', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          available: true,
          days: [
            day('2026-12-16', 61.987, { warmUp: true }),
            day('2026-12-15', 60.111),
            day('2026-12-17', 62.5, { projected: true }),
          ],
        })
      );

      const result = await fetchPlanMyPeakAthleteTrainingLoad(ATHLETE_ID);

      expect(result).toMatchObject({
        success: true,
        data: {
          available: true,
          days: [
            { date: '2026-12-15', ctl: 60.111, warmUp: false },
            { date: '2026-12-16', ctl: 61.987, warmUp: true },
          ],
        },
      });
      const days =
        result.success && result.data.available ? result.data.days : [];
      expect(days).toHaveLength(2);
      expect(days[0]).not.toHaveProperty('projected');
    });

    it('should report unavailable when the athlete has no series', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, { available: false, reason: 'no_seed' })
      );

      const result = await fetchPlanMyPeakAthleteTrainingLoad(ATHLETE_ID);

      expect(result).toEqual({ success: true, data: { available: false } });
    });

    it('should report unavailable when every returned day is projected', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          available: true,
          days: [day('2026-12-17', 62, { projected: true })],
        })
      );

      const result = await fetchPlanMyPeakAthleteTrainingLoad(ATHLETE_ID);

      expect(result).toEqual({ success: true, data: { available: false } });
    });

    it('should refuse a malformed athlete id without sending anything', async () => {
      const result = await fetchPlanMyPeakAthleteTrainingLoad('../me');

      expect(result.success).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('fetchPlanMyPeakAthleteWeek', () => {
    it('should return five weeks oldest first, with planned figures and totals', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          weeks: [
            {
              isoWeek: '2026-W51',
              totals: {
                activityCount: 2,
                durationSeconds: 9120,
                tss: 146.4,
                distanceMeters: 73912,
                energyKilojoules: 1300.4,
              },
              plannedTss: 60,
              plannedTotals: {
                tss: 66,
                durationSeconds: 5640,
                activityCount: 2,
              },
            },
            {
              isoWeek: '2026-W50',
              totals: { activityCount: 3, durationSeconds: 14400, tss: 210.5 },
              plannedTss: 300,
            },
          ],
        })
      );

      const result = await fetchPlanMyPeakAthleteWeek(ATHLETE_ID);

      expect(fetchMock.mock.calls[0][0]).toBe(
        `${API}/backend/athletes/${ATHLETE_ID}/weekly-summary?weeks=5`
      );
      expect(result).toEqual({
        success: true,
        data: {
          weeks: [
            {
              isoWeek: '2026-W50',
              completedTss: 210.5,
              plannedTss: 300,
              durationSeconds: 14400,
              plannedDurationSeconds: null,
              activityCount: 3,
              plannedActivityCount: null,
              distanceMeters: null,
              energyKilojoules: null,
            },
            {
              isoWeek: '2026-W51',
              completedTss: 146.4,
              plannedTss: 66,
              durationSeconds: 9120,
              plannedDurationSeconds: 5640,
              activityCount: 2,
              plannedActivityCount: 2,
              distanceMeters: 73912,
              energyKilojoules: 1300.4,
            },
          ],
        },
      });
    });

    it('should return zeros for an empty week, not an error', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          weeks: [
            {
              isoWeek: '2026-W51',
              totals: { activityCount: 0, durationSeconds: 0, tss: 0 },
              plannedTss: 0,
            },
          ],
        })
      );

      const result = await fetchPlanMyPeakAthleteWeek(ATHLETE_ID);

      expect(result).toMatchObject({
        success: true,
        data: {
          weeks: [{ completedTss: 0, plannedTss: 0, activityCount: 0 }],
        },
      });
    });

    it('should fail as a validation error when no week is returned', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, { weeks: [] }));

      const result = await fetchPlanMyPeakAthleteWeek(ATHLETE_ID);

      expect(result).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
    });
  });

  describe('fetchPlanMyPeakAthleteProfile', () => {
    it('should read only the name and time zone of the athlete record', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          athlete: {
            id: ATHLETE_ID,
            firstName: ' Example ',
            lastName: 'Athlete',
            email: 'athlete@example.com',
            timeZone: 'Australia/Sydney',
          },
          assignedCoach: { id: 'coach-1' },
        })
      );

      const result = await fetchPlanMyPeakAthleteProfile(ATHLETE_ID);

      expect(fetchMock.mock.calls[0][0]).toBe(
        `${API}/backend/athletes/${ATHLETE_ID}`
      );
      expect(result).toEqual({
        success: true,
        data: { timeZone: 'Australia/Sydney' },
      });
    });

    it('should accept an athlete with no time zone', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, { athlete: { firstName: 'Example' } })
      );

      const result = await fetchPlanMyPeakAthleteProfile(ATHLETE_ID);

      expect(result).toEqual({ success: true, data: { timeZone: null } });
    });

    it.each([['no athlete', {}]])(
      'should fail as a validation error for %s',
      async (_name, body) => {
        fetchMock.mockResolvedValue(jsonResponse(200, body));

        const result = await fetchPlanMyPeakAthleteProfile(ATHLETE_ID);

        expect(result).toMatchObject({
          success: false,
          error: { code: 'VALIDATION_ERROR' },
        });
      }
    );

    it('should refuse a malformed athlete id without sending anything', async () => {
      const result = await fetchPlanMyPeakAthleteProfile('../me');

      expect(result.success).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('fetchPlanMyPeakAthleteWellness', () => {
    it('should ask for 30 days through tomorrow in UTC and return days oldest first', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          from: '2026-11-16',
          to: '2026-12-17',
          days: [
            {
              date: '2026-12-16',
              restingHeartRateBpm: 46.2,
              sleepHours: 8.083,
            },
            { date: '2026-12-15', restingHeartRateBpm: null, sleepHours: 7 },
          ],
        })
      );

      const result = await fetchPlanMyPeakAthleteWellness(
        ATHLETE_ID,
        new Date('2026-12-16T23:30:00Z')
      );

      expect(fetchMock.mock.calls[0][0]).toBe(
        `${API}/backend/athletes/${ATHLETE_ID}/daily-wellness?from=2026-11-16&to=2026-12-17`
      );
      expect(result).toEqual({
        success: true,
        data: {
          days: [
            { date: '2026-12-15', restingHeartRateBpm: null, sleepHours: 7 },
            {
              date: '2026-12-16',
              restingHeartRateBpm: 46.2,
              sleepHours: 8.083,
            },
          ],
        },
      });
    });

    it('should fail as a validation error for a malformed day', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          days: [{ date: 'yesterday', restingHeartRateBpm: 46, sleepHours: 8 }],
        })
      );

      const result = await fetchPlanMyPeakAthleteWellness(ATHLETE_ID);

      expect(result).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
    });

    it('should refuse a malformed athlete id without sending anything', async () => {
      const result = await fetchPlanMyPeakAthleteWellness('../me');

      expect(result.success).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('fetchPlanMyPeakAthleteLoadCheck', () => {
    it('should read the score and the first line of evidence for the week', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          isoWeek: '2026-W51',
          components: {
            loadProgression: {
              available: true,
              score: 82.4,
              evidence: [' Next week is a sensible step. ', 'More detail'],
            },
            sleep: { available: false, suppressedReason: 'no_wellness_data' },
          },
        })
      );

      const result = await fetchPlanMyPeakAthleteLoadCheck(
        ATHLETE_ID,
        '2026-W51'
      );

      expect(fetchMock.mock.calls[0][0]).toBe(
        `${API}/backend/athletes/${ATHLETE_ID}/weeks/2026-W51/absorption`
      );
      expect((fetchMock.mock.calls[0][1] as RequestInit).method ?? 'GET').toBe(
        'GET'
      );
      expect(result).toEqual({
        success: true,
        data: {
          available: true,
          score: 82.4,
          headline: 'Next week is a sensible step.',
        },
      });
    });

    it.each([
      ['insufficient_chronic_history', 'insufficient_history'],
      ['no_planned_next_week', 'no_planned_next_week'],
      ['not_implemented', 'other'],
      ['something_new', 'other'],
    ])('should map the reason %s to %s', async (suppressedReason, reason) => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          components: {
            loadProgression: { available: false, suppressedReason },
          },
        })
      );

      const result = await fetchPlanMyPeakAthleteLoadCheck(
        ATHLETE_ID,
        '2026-W51'
      );

      expect(result).toEqual({
        success: true,
        data: { available: false, reason },
      });
    });

    it('should accept a score without evidence', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          components: { loadProgression: { available: true, score: 40 } },
        })
      );

      const result = await fetchPlanMyPeakAthleteLoadCheck(
        ATHLETE_ID,
        '2026-W51'
      );

      expect(result).toEqual({
        success: true,
        data: { available: true, score: 40, headline: null },
      });
    });

    it('should fail as a validation error without the component', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, { components: {} }));

      const result = await fetchPlanMyPeakAthleteLoadCheck(
        ATHLETE_ID,
        '2026-W51'
      );

      expect(result).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
    });

    it.each([
      ['../me', '2026-W51'],
      [ATHLETE_ID, '../2026-W51'],
      [ATHLETE_ID, '2026-51'],
    ])(
      'should refuse athlete %s and week %s without sending anything',
      async (athleteId, isoWeek) => {
        const result = await fetchPlanMyPeakAthleteLoadCheck(
          athleteId,
          isoWeek
        );

        expect(result.success).toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();
      }
    );
  });

  describe('power analysis reads', () => {
    const PEAK_BODY = {
      range: RANGE,
      today: '2026-12-16',
      workoutsWithPower: 2,
      coverage: { ignored: true },
      recentBests: {
        windows: [],
        allTime: {
          range: RANGE,
          peaks: [{ durationSeconds: 300, watts: 320 }],
        },
      },
      newBests: { points: [] },
      days: [
        { date: '2026-11-02', values: { power300: 290.4, power1200: null } },
        { date: '2026-10-01', values: { power300: 301.6 } },
      ],
    };

    it('should read peak power from the analysis path, oldest day first', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, PEAK_BODY));

      const result = await fetchPlanMyPeakAthletePeakPower(
        ATHLETE_ID,
        RANGE,
        '2026-12-16'
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(
        `${PERFORMANCE}/athletes/${ATHLETE_ID}/performance?start=2026-09-18&end=2026-12-16&today=2026-12-16`
      );
      const init = fetchMock.mock.calls[0][1] as RequestInit;
      expect(init.method).toBeUndefined();
      expect(init.body).toBeUndefined();
      expect(result).toEqual({
        success: true,
        data: {
          range: RANGE,
          workoutsWithPower: 2,
          allTime: [{ durationSeconds: 300, watts: 320 }],
          days: [
            { date: '2026-10-01', values: { power300: 301.6 } },
            {
              date: '2026-11-02',
              values: { power300: 290.4, power1200: null },
            },
          ],
        },
      });
    });

    it('should keep only what the panel draws of the power model', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          range: RANGE,
          workoutsWithPower: 12,
          coverage: {},
          points: [
            { durationSeconds: 60, watts: 410 },
            { durationSeconds: 5, watts: 900 },
          ],
          model: {
            parameters: { ftp: 251.4, anaerobicCapacity: 18000 },
            standardErrors: { ftp: 3 },
            maxPower: 1010.2,
            levels: [
              {
                key: 'neuromuscular',
                minPower: 800,
                maxPower: null,
                minFtpFraction: null,
                maxFtpFraction: null,
                minDurationSeconds: null,
                maxDurationSeconds: 10,
              },
            ],
            curve: [
              { durationSeconds: 60, power: 400, anaerobic: 150, aerobic: 250 },
              { durationSeconds: 5, power: 880, anaerobic: 700, aerobic: 180 },
            ],
          },
        })
      );

      const result = await fetchPlanMyPeakAthletePowerModel(ATHLETE_ID, RANGE);

      expect(fetchMock.mock.calls[0][0]).toBe(
        `${PERFORMANCE}/athletes/${ATHLETE_ID}/power-duration-model?start=2026-09-18&end=2026-12-16`
      );
      expect(result).toEqual({
        success: true,
        data: {
          range: RANGE,
          workoutsWithPower: 12,
          points: [
            { durationSeconds: 5, watts: 900 },
            { durationSeconds: 60, watts: 410 },
          ],
          model: {
            ftp: 251.4,
            maxPower: 1010.2,
            levels: [
              {
                key: 'neuromuscular',
                minPower: 800,
                maxPower: null,
                minDurationSeconds: null,
                maxDurationSeconds: 10,
              },
            ],
            curve: [
              { durationSeconds: 5, watts: 880 },
              { durationSeconds: 60, watts: 400 },
            ],
          },
        },
      });
    });

    it('should leave out a point with no duration instead of failing', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          range: RANGE,
          workoutsWithPower: 1,
          points: [
            { durationSeconds: 0, watts: 0 },
            { durationSeconds: 5, watts: 900 },
          ],
          model: {
            parameters: { ftp: 250 },
            maxPower: 1000,
            levels: [],
            curve: [
              { durationSeconds: 0, power: 1000 },
              { durationSeconds: 5, power: 880 },
            ],
          },
        })
      );

      const result = await fetchPlanMyPeakAthletePowerModel(ATHLETE_ID, RANGE);

      expect(result).toMatchObject({
        success: true,
        data: {
          points: [{ durationSeconds: 5, watts: 900 }],
          model: { curve: [{ durationSeconds: 5, watts: 880 }] },
        },
      });
    });

    it('should accept a range with no model', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          range: RANGE,
          workoutsWithPower: 0,
          points: [],
          model: null,
        })
      );

      expect(await fetchPlanMyPeakAthletePowerModel(ATHLETE_ID, RANGE)).toEqual(
        {
          success: true,
          data: { range: RANGE, workoutsWithPower: 0, points: [], model: null },
        }
      );
    });

    it('should read fatigue resistance with the rating as sent, lowest threshold first', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          range: RANGE,
          workoutsWithPower: 9,
          fresh: {
            points: [],
            modelCurve: null,
            peaks: [{ durationSeconds: 300, watts: 320 }],
          },
          afterWork: [
            {
              thresholdKj: 1500,
              workoutsPastThreshold: 0,
              points: [],
              modelCurve: null,
              loss: [],
              peaks: [
                { durationSeconds: 300, watts: 0, decline: -1, rating: 'bad' },
              ],
            },
            {
              thresholdKj: 1000,
              workoutsPastThreshold: 4,
              points: [],
              modelCurve: null,
              loss: [],
              peaks: [
                {
                  durationSeconds: 300,
                  watts: 296,
                  decline: -0.075,
                  rating: 'good',
                },
              ],
            },
          ],
        })
      );

      const result = await fetchPlanMyPeakAthleteFatigueResistance(
        ATHLETE_ID,
        RANGE
      );

      expect(fetchMock.mock.calls[0][0]).toBe(
        `${PERFORMANCE}/athletes/${ATHLETE_ID}/fatigue-resistance?start=2026-09-18&end=2026-12-16`
      );
      expect(result).toEqual({
        success: true,
        data: {
          range: RANGE,
          workoutsWithPower: 9,
          freshPeaks: [{ durationSeconds: 300, watts: 320 }],
          afterWork: [
            {
              thresholdKj: 1000,
              workoutsPastThreshold: 4,
              peaks: [
                {
                  durationSeconds: 300,
                  watts: 296,
                  decline: -0.075,
                  rating: 'good',
                },
              ],
            },
            {
              thresholdKj: 1500,
              workoutsPastThreshold: 0,
              peaks: [
                { durationSeconds: 300, watts: 0, decline: -1, rating: 'bad' },
              ],
            },
          ],
        },
      });
    });

    it('should fail as a validation error for a malformed answer', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, { ...PEAK_BODY, days: [{ date: 'yesterday' }] })
      );

      expect(
        await fetchPlanMyPeakAthletePeakPower(ATHLETE_ID, RANGE, '2026-12-16')
      ).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    });

    it('should fail for an athlete the analysis does not know, without trying another id', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(404, { code: 'not_found', message: 'No such athlete' })
      );

      const result = await fetchPlanMyPeakAthletePowerModel(ATHLETE_ID, RANGE);

      expect(result).toMatchObject({ success: false, error: { status: 404 } });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should refuse a malformed athlete id or dates without sending anything', async () => {
      const results = await Promise.all([
        fetchPlanMyPeakAthletePeakPower('../coaches', RANGE, '2026-12-16'),
        fetchPlanMyPeakAthletePeakPower(ATHLETE_ID, RANGE, 'today'),
        fetchPlanMyPeakAthletePowerModel(ATHLETE_ID, {
          start: '2026-12-16',
          end: '2026-09-18',
        }),
        fetchPlanMyPeakAthleteFatigueResistance(ATHLETE_ID, {
          start: '2026-09-18&x=1',
          end: '2026-12-16',
        }),
      ]);

      for (const result of results) {
        expect(result).toMatchObject({
          success: false,
          error: { code: 'VALIDATION_ERROR' },
        });
      }
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('should send nothing without a usable session and open no sign-in tab', async () => {
      await storeCredential(jwt(-60, 'expired'));

      const result = await fetchPlanMyPeakAthleteFatigueResistance(
        ATHLETE_ID,
        RANGE
      );

      expect(result).toMatchObject({
        success: false,
        error: { code: 'NO_TOKEN' },
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(refreshProviderAuth).not.toHaveBeenCalled();
      expect(chrome.tabs.create).not.toHaveBeenCalled();
    });

    it('should keep the stored session when the analysis rejects it', async () => {
      const token = jwt(3600, 'coach');
      await storeCredential(token);
      fetchMock.mockResolvedValue(
        jsonResponse(401, { code: 'unauthenticated' })
      );

      const result = await fetchPlanMyPeakAthletePowerModel(ATHLETE_ID, RANGE);

      expect(result).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED', status: 401 },
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const stored = await chrome.storage.local.get([
        STORAGE_KEYS.MYPEAK_AUTH_TOKEN,
      ]);
      expect(stored[STORAGE_KEYS.MYPEAK_AUTH_TOKEN]).toBe(token);
    });
  });

  describe('credential policy', () => {
    it('should return NO_TOKEN without a request or a sign-in tab when nothing usable is stored', async () => {
      await storeCredential(jwt(-60, 'expired'));

      const results = await Promise.all([
        lookupPlanMyPeakAthlete('4100001'),
        fetchPlanMyPeakAthleteTrainingLoad(ATHLETE_ID),
        fetchPlanMyPeakAthleteWeek(ATHLETE_ID),
        fetchPlanMyPeakAthleteProfile(ATHLETE_ID),
        fetchPlanMyPeakAthleteWellness(ATHLETE_ID),
      ]);

      for (const result of results) {
        expect(result).toMatchObject({
          success: false,
          error: { code: 'NO_TOKEN' },
        });
      }
      expect(fetchMock).not.toHaveBeenCalled();
      expect(refreshProviderAuth).not.toHaveBeenCalled();
      expect(chrome.tabs.create).not.toHaveBeenCalled();
    });

    it('should remove only the rejected token on a 401 and not retry', async () => {
      const rejected = jwt(3600, 'stale');
      await storeCredential(rejected);
      fetchMock.mockResolvedValue(jsonResponse(401, {}));

      const result = await fetchPlanMyPeakAthleteWeek(ATHLETE_ID);

      expect(result).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED', status: 401 },
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(refreshProviderAuth).not.toHaveBeenCalled();
      const stored = await chrome.storage.local.get([
        STORAGE_KEYS.MYPEAK_AUTH_TOKEN,
      ]);
      expect(stored[STORAGE_KEYS.MYPEAK_AUTH_TOKEN]).toBeUndefined();
    });

    it('should leave a newer token in place when an older one is rejected', async () => {
      const rejected = jwt(3600, 'stale');
      const newer = jwt(3600, 'newer');
      await storeCredential(rejected);
      fetchMock.mockImplementation(async () => {
        await storeCredential(newer);
        return jsonResponse(401, {});
      });

      await fetchPlanMyPeakAthleteWeek(ATHLETE_ID);

      const stored = await chrome.storage.local.get([
        STORAGE_KEYS.MYPEAK_AUTH_TOKEN,
      ]);
      expect(stored[STORAGE_KEYS.MYPEAK_AUTH_TOKEN]).toBe(newer);
    });
  });
});
