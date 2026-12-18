/**
 * The activity view's messages: extension pages only, an activity resolved
 * only by an answer that names it, refused when it is another athlete's, and
 * health events that carry no athlete or activity information.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/telemetryService', () => ({
  captureTelemetry: vi.fn(),
}));
vi.mock('@/services/authRefreshService', () => ({
  refreshProviderAuth: vi.fn(),
}));

import { handleMessage } from '@/background/messageHandler';
import { clearSessionAthleteCache } from '@/background/athletePanel/sessionAthlete';
import { captureTelemetry } from '@/services/telemetryService';
import { STORAGE_KEYS } from '@/utils/constants';
import type { RuntimeMessage } from '@/types';

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_ATHLETE_ID = '00000000-0000-4000-8000-000000000002';
const ACTIVITY_ID = '00000000-0000-4000-8000-0000000000a1';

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
  type: 'RESOLVE_PLANMYPEAK_ACTIVITY',
  athleteId: ATHLETE_ID,
  tpAthleteId: '4100001',
  tpEnvironment: 'production',
  tpWorkoutId: '9000001',
};
const REVIEW: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ACTIVITY_REVIEW',
  activityId: ACTIVITY_ID,
  athleteId: ATHLETE_ID,
};
const EFFORTS: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ACTIVITY_EFFORTS',
  activityId: ACTIVITY_ID,
  athleteId: ATHLETE_ID,
};
const COMPARISON: RuntimeMessage = {
  type: 'GET_PLANMYPEAK_ACTIVITY_COMPARISON',
  activityId: ACTIVITY_ID,
  athleteId: ATHLETE_ID,
};

const fetchMock = vi.fn();

/** A coach with no athlete profile: every read goes to the coach routes. */
const COACH_ONLY_SESSION = { coach: { id: 'coach-1' }, athlete: null };
let sessionBody: unknown = COACH_ONLY_SESSION;
let meRequests = 0;

/**
 * The session's `/me` read, answered and counted outside `fetchMock` so the
 * reads under test keep their own request lists.
 */
function fetchWithCoachSession(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  if (new URL(String(input)).pathname === '/api/backend/me') {
    meRequests += 1;
    return Promise.resolve(
      new Response(JSON.stringify(sessionBody), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
  }
  return fetchMock(input, init) as Promise<Response>;
}

function base64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function jwt(): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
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

function reviewBody(overrides: Record<string, unknown> = {}): unknown {
  return {
    activity: {
      id: ACTIVITY_ID,
      athleteId: ATHLETE_ID,
      title: 'Sweet spot 3 x 15',
      workoutDate: '2026-12-10',
      workoutType: 'bike',
      activitySubtype: 'bike:indoor',
      isCompleted: true,
      isAnalyzable: true,
      actual: { durationSeconds: 5400, tss: 80 },
      load: { tss: 84.6 },
      planned: { tss: 90 },
      plannedStructure: {
        availability: 'available',
        structure: {
          primaryIntensityMetric: 'percentOfFtp',
          primaryLengthMetric: 'duration',
          structure: [
            {
              type: 'repetition',
              length: { unit: 'repetition', value: 2 },
              steps: [
                {
                  name: 'Sweet spot',
                  intensityClass: 'active',
                  length: { unit: 'minute', value: 5 },
                  targets: [
                    {
                      type: 'power',
                      minValue: 100,
                      maxValue: 110,
                      unit: 'percentOfFtp',
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      details: {
        availability: 'available',
        samples: [
          {
            offsetMilliseconds: 0,
            values: { power_watts: 200, heart_rate_bpm: 120, speed_mps: 9 },
          },
          {
            offsetMilliseconds: 5000,
            values: {
              power_watts: 210,
              heart_rate_bpm: 124,
              speed_mps: 9,
              temperature_celsius: 18.5,
            },
          },
        ],
        zoneDefinitions: [
          { kind: 'heart_rate', unit: 'bpm', threshold: 170 },
          {
            kind: 'power',
            unit: 'watts',
            threshold: 249.6,
            zones: [
              { label: 'Endurance', minimum: 0, maximum: 199 },
              { label: 'Threshold', minimum: 200, maximum: null },
            ],
          },
        ],
      },
    },
    feedback: {
      generatedBy: 'model',
      narrative: 'Steady ride.',
      strengths: ['Even pacing'],
      areasForImprovement: [],
      actionItems: ['Fuel earlier'],
      segmentNotes: [{ segmentLabel: 'Rep 2', note: 'Faded late' }],
      overallCompliance: 7,
      detectedSegments: [
        {
          detectedSegmentId: 1,
          segmentType: 'work',
          startSeconds: 0,
          endSeconds: 5,
          plannedSegmentIds: [1],
          matchConfidence: 'high',
        },
        { detectedSegmentId: 'two', segmentType: 'work' },
      ],
      generatedAt: '2026-12-10T09:05:03Z',
    },
    feedbackStatus: 'ready',
    analysisKind: 'compliance',
    pythonAnalysis: {
      analysis: {
        segments: [
          {
            segment_index: 0,
            planned_duration_sec: 600,
            planned_power_low: 210,
            planned_power_high: 230,
            planned_zone: 4,
            planned_cadence_low: 85,
            planned_cadence_high: 95,
            actual_avg_power: 221,
          },
        ],
      },
      context: { athlete_ftp: 245 },
      power_stream: [200, 210],
    },
    athleteFtpWatts: 260,
    coachEditedMarkdown: null,
    complianceSummary: 'Held the targets until the last repeat.',
    derivedMetrics: {
      metrics: {
        aerobicDecoupling: {
          available: true,
          totalDecayPct: 3.24,
          firstHalfEf: 1.5,
          secondHalfEf: 1.45,
          direction: 'stable',
          confidence: 'high',
          smoothingWindowSec: 300,
          durationSec: 3600,
          segmentSource: 'planned',
        },
      },
    },
    suppressEmptyMetrics: true,
    hasComparableSessions: true,
    powerStream: null,
    ...overrides,
  };
}

function requestedPaths(): string[] {
  return fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname);
}

describe('activity view messages', () => {
  beforeEach(async () => {
    fetchMock.mockReset();
    vi.mocked(captureTelemetry).mockClear();
    clearSessionAthleteCache();
    sessionBody = COACH_ONLY_SESSION;
    meRequests = 0;
    vi.stubGlobal('fetch', fetchWithCoachSession);
    await chrome.storage.local.set({
      [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: 'production',
      [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: jwt(),
      [STORAGE_KEYS.MYPEAK_TOKEN_TIMESTAMP]: Date.now(),
      [STORAGE_KEYS.MYPEAK_TOKEN_ENVIRONMENT]: 'production',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('sender gate', () => {
    it.each([
      ['RESOLVE_PLANMYPEAK_ACTIVITY', RESOLVE],
      ['GET_PLANMYPEAK_ACTIVITY_REVIEW', REVIEW],
      ['GET_PLANMYPEAK_ACTIVITY_EFFORTS', EFFORTS],
      ['GET_PLANMYPEAK_ACTIVITY_COMPARISON', COMPARISON],
    ])(
      'should refuse %s from a tab without calling PlanMyPeak',
      async (_name, message) => {
        for (const sender of [trainingPeaksTab, planMyPeakTab]) {
          expect(await handleMessage(message, sender)).toMatchObject({
            success: false,
          });
        }
        expect(fetchMock).not.toHaveBeenCalled();
        expect(meRequests).toBe(0);
        expect(captureTelemetry).not.toHaveBeenCalled();
      }
    );
  });

  describe('RESOLVE_PLANMYPEAK_ACTIVITY', () => {
    const LOOKUP_PATH = `/api/backend/athletes/${ATHLETE_ID}/activities/lookup/training-peaks/9000001`;

    it('should name the activity PlanMyPeak looked up for this athlete and workout', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, { activityId: ACTIVITY_ID, extra: 'ignored' })
      );

      expect(await handleMessage(RESOLVE, panelSender)).toEqual({
        success: true,
        data: { status: 'resolved', activityId: ACTIVITY_ID },
      });
      expect(requestedPaths()).toEqual([LOOKUP_PATH]);
      expect(fetchMock.mock.calls[0][1]?.method ?? 'GET').toBe('GET');
      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should answer "not available" on a 404 and report nothing', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(404, {
          code: 'not_found',
          message: 'Activity not found.',
        })
      );

      expect(await handleMessage(RESOLVE, panelSender)).toEqual({
        success: true,
        data: { status: 'not_available' },
      });
      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should fail, not resolve, on a malformed answer', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, { activityId: 'not-a-uuid' })
      );

      expect(await handleMessage(RESOLVE, panelSender)).toMatchObject({
        success: false,
      });
    });

    it('should fail and report the lookup on any other error', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(503, { code: 'unavailable', message: 'x' })
      );

      expect(await handleMessage(RESOLVE, panelSender)).toMatchObject({
        success: false,
      });
      expect(vi.mocked(captureTelemetry).mock.calls[0][0]).toMatchObject({
        operation: 'activity_lookup',
        httpStatus: 503,
      });
    });

    it('should not look up a sandbox workout against production PlanMyPeak', async () => {
      expect(
        await handleMessage(
          { ...RESOLVE, tpEnvironment: 'sandbox' } as RuntimeMessage,
          panelSender
        )
      ).toEqual({ success: true, data: { status: 'not_available' } });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(meRequests).toBe(0);
    });

    it.each([
      ['a workout id that is not digits', { tpWorkoutId: '9000001/x' }],
      ['an athlete id that is not digits', { tpAthleteId: 'abc' }],
      ['an unknown environment', { tpEnvironment: 'elsewhere' }],
      ['a PlanMyPeak athlete id with a path in it', { athleteId: '../x' }],
      ['no PlanMyPeak athlete id', { athleteId: undefined }],
    ])('should refuse %s without calling PlanMyPeak', async (_label, patch) => {
      expect(
        await handleMessage(
          { ...RESOLVE, ...patch } as RuntimeMessage,
          panelSender
        )
      ).toMatchObject({ success: false });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(meRequests).toBe(0);
    });
  });

  describe('GET_PLANMYPEAK_ACTIVITY_REVIEW', () => {
    it('should return the few fields the panel shows and none of the streams', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, reviewBody()));

      const response = await handleMessage(REVIEW, panelSender);

      expect(requestedPaths()).toEqual([
        `/api/backend/activities/${ACTIVITY_ID}/review`,
      ]);
      expect(fetchMock.mock.calls[0][1]?.method ?? 'GET').toBe('GET');
      expect(response).toEqual({
        success: true,
        data: {
          activityId: ACTIVITY_ID,
          title: 'Sweet spot 3 x 15',
          date: '2026-12-10',
          sport: 'bike',
          kind: 'Indoor cycling',
          tss: 84.6,
          durationSeconds: 5400,
          isCompleted: true,
          isAnalyzable: true,
          feedback: {
            narrative: 'Steady ride.',
            strengths: ['Even pacing'],
            areasForImprovement: [],
            actionItems: ['Fuel earlier'],
            segmentNotes: [{ segmentLabel: 'Rep 2', note: 'Faded late' }],
          },
          feedbackStatus: 'ready',
          coachEditedMarkdown: null,
          decoupling: {
            available: true,
            totalDecayPct: 3.24,
            firstHalfEf: 1.5,
            secondHalfEf: 1.45,
            direction: 'stable',
            confidence: 'high',
            durationSec: 3600,
            segmentSource: 'planned',
            ftpUnverified: false,
          },
          suppressEmptyMetrics: true,
          hasComparableSessions: true,
          compliance: {
            score: 7,
            summary: 'Held the targets until the last repeat.',
            environment: 'indoor',
          },
          analyzedAt: '2026-12-10T09:05:03Z',
          profile: {
            bucketSeconds: 5,
            startSeconds: 0,
            durationSeconds: 10,
            power: [200, 210],
            heartRate: [120, 124],
            cadence: null,
            elevation: null,
            temperature: [null, 18.5],
            // The FTP the analysis scored the ride against.
            ftpWatts: 245,
            plannedSteps: [
              {
                durationSeconds: 600,
                ceilingWatts: 230,
                zone: 2,
                cadenceLow: 85,
                cadenceHigh: 95,
              },
            ],
            zoneLegend: [
              { zone: 1, name: 'Endurance' },
              { zone: 2, name: 'Threshold' },
            ],
            detectedSegments: [
              {
                id: 1,
                type: 'work',
                startSeconds: 0,
                endSeconds: 5,
                plannedStepIds: [1],
                confidence: 'high',
              },
            ],
            detectedSegmentsPlanned: true,
            plan: {
              steps: [
                {
                  number: 1,
                  name: 'Sweet spot',
                  startSeconds: 0,
                  endSeconds: 300,
                  targetWatts: 257.25,
                  zone: 2,
                },
                {
                  number: 2,
                  name: 'Sweet spot',
                  startSeconds: 300,
                  endSeconds: 600,
                  targetWatts: 257.25,
                  zone: 2,
                },
              ],
              repeats: [{ firstStep: 1, lastStep: 2, reps: 2 }],
            },
          },
        },
      });
      expect(JSON.stringify(response)).not.toContain('samples');
      expect(JSON.stringify(response)).not.toContain('offsetMilliseconds');
      expect(JSON.stringify(response)).not.toContain('speed');
      expect(JSON.stringify(response)).not.toContain('actual_avg_power');
      expect(JSON.stringify(response)).not.toContain('power_stream');
      expect(JSON.stringify(response)).not.toContain('generatedBy');
    });

    it('should refuse an activity PlanMyPeak says belongs to another athlete', async () => {
      const body = reviewBody() as { activity: Record<string, unknown> };
      body.activity.athleteId = OTHER_ATHLETE_ID;
      fetchMock.mockResolvedValueOnce(jsonResponse(200, body));

      const response = await handleMessage(REVIEW, panelSender);

      expect(response).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
      expect(JSON.stringify(response)).not.toContain('Sweet spot');
    });

    it('should send no profile when the samples are not available or in an unexpected shape', async () => {
      const pending = reviewBody() as { activity: Record<string, unknown> };
      pending.activity.details = { availability: 'pending', samples: [] };
      fetchMock.mockResolvedValueOnce(jsonResponse(200, pending));
      const odd = reviewBody() as { activity: Record<string, unknown> };
      odd.activity.details = { availability: 'available', samples: 'x' };
      fetchMock.mockResolvedValueOnce(jsonResponse(200, odd));

      for (let answer = 0; answer < 2; answer += 1) {
        expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
          success: true,
          data: { profile: null, title: 'Sweet spot 3 x 15' },
        });
      }
    });

    it('should take the FTP from the ride, then the athlete, and the athlete’s zones, without an analysis', async () => {
      const own = reviewBody({ pythonAnalysis: null }) as {
        activity: { details: { zoneDefinitions: unknown[] } };
      };
      fetchMock.mockResolvedValueOnce(jsonResponse(200, own));
      const bare = reviewBody({
        pythonAnalysis: null,
        athletePowerZones: [{ label: null, minimum: 0, maximum: null }],
      }) as { activity: { details: { zoneDefinitions: unknown[] } } };
      bare.activity.details.zoneDefinitions = [];
      fetchMock.mockResolvedValueOnce(jsonResponse(200, bare));

      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        data: {
          profile: {
            ftpWatts: 250,
            // Not analysed: the planned workout itself is drawn as bars.
            plannedSteps: [{ durationSeconds: 300 }, { durationSeconds: 300 }],
          },
        },
      });
      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        data: {
          profile: { ftpWatts: 260, zoneLegend: [{ zone: 1, name: null }] },
        },
      });
    });

    it('should refuse an answer for a different activity', async () => {
      const body = reviewBody() as { activity: Record<string, unknown> };
      body.activity.id = '00000000-0000-4000-8000-0000000000a2';
      fetchMock.mockResolvedValueOnce(jsonResponse(200, body));

      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        success: false,
      });
    });

    it('should keep the rest when one block is in an unexpected shape', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          200,
          reviewBody({
            feedback: 'not an object',
            feedbackStatus: 'something_new',
            suppressEmptyMetrics: undefined,
            hasComparableSessions: undefined,
          })
        )
      );

      const response = await handleMessage(REVIEW, panelSender);

      expect(response).toMatchObject({
        success: true,
        data: {
          feedback: null,
          feedbackStatus: 'none',
          decoupling: { available: true, totalDecayPct: 3.24 },
          // The summary alone still makes an assessment; the score went with the feedback.
          compliance: { score: null, environment: 'indoor' },
          analyzedAt: null,
          // Absent flags fail safe: hide empty metrics, nothing to compare.
          suppressEmptyMetrics: true,
          hasComparableSessions: false,
        },
      });
    });

    it('should leave compliance out when neither a score nor a summary was sent, and drop a score out of range', async () => {
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse(
            200,
            reviewBody({ complianceSummary: null, feedback: null })
          )
        )
        .mockResolvedValueOnce(
          jsonResponse(
            200,
            reviewBody({
              complianceSummary: '  ',
              feedback: { narrative: 'x', overallCompliance: 12 },
            })
          )
        );

      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        success: true,
        data: { compliance: null },
      });
      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        success: true,
        data: { compliance: null },
      });
    });

    it('should pass on a metric that could not be measured, and nothing when none was computed', async () => {
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse(
            200,
            reviewBody({
              derivedMetrics: {
                metrics: {
                  aerobicDecoupling: {
                    available: false,
                    suppressedReason: 'no_hr_stream',
                  },
                },
              },
            })
          )
        )
        .mockResolvedValueOnce(
          jsonResponse(200, reviewBody({ derivedMetrics: null }))
        );

      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        data: {
          decoupling: { available: false, suppressedReason: 'no_hr_stream' },
        },
      });
      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        data: { decoupling: null },
      });
    });

    it('should fail on a body without an identity', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { activity: {} }));

      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        success: false,
      });
    });

    it.each([
      ['an activity id that is not one', { activityId: '../athletes' }],
      ['an athlete id that is not one', { athleteId: '../me' }],
    ])('should refuse %s without calling PlanMyPeak', async (_label, patch) => {
      expect(
        await handleMessage(
          { ...REVIEW, ...patch } as RuntimeMessage,
          panelSender
        )
      ).toMatchObject({ success: false });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(meRequests).toBe(0);
    });

    it('should report a failed read with no activity or athlete information', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(500, { code: 'server_error', message: 'boom' })
      );

      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        success: false,
      });
      expect(captureTelemetry).toHaveBeenCalledTimes(1);
      const event = vi.mocked(captureTelemetry).mock.calls[0][0];
      expect(event).toMatchObject({
        name: 'extension_athlete_panel_read_failed',
        operation: 'activity_review',
        httpStatus: 500,
      });
      expect(JSON.stringify(event)).not.toContain(ACTIVITY_ID);
      expect(JSON.stringify(event)).not.toContain(ATHLETE_ID);
    });
  });

  describe('GET_PLANMYPEAK_ACTIVITY_EFFORTS', () => {
    const effort = {
      id: 'e1',
      athleteId: ATHLETE_ID,
      activityId: ACTIVITY_ID,
      startSeconds: 900,
      movingSeconds: 300,
      zonePosition: 4,
      avgPowerW: 250,
      normalizedPowerW: 255,
      avgHrBpm: 152,
      efficiency: 1.68,
      decouplingPct: 1.2,
      zoneLabel: 'Threshold',
    };

    it('should return the efforts in ride order with the fields the panel shows', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          activityId: ACTIVITY_ID,
          efforts: [
            effort,
            { ...effort, id: 'e0', startSeconds: 300, avgHrBpm: null },
          ],
        })
      );

      const response = await handleMessage(EFFORTS, panelSender);

      expect(requestedPaths()).toEqual([
        `/api/backend/activities/${ACTIVITY_ID}/efforts`,
      ]);
      expect(response).toEqual({
        success: true,
        data: {
          efforts: [
            {
              id: 'e0',
              startSeconds: 300,
              movingSeconds: 300,
              zonePosition: 4,
              avgPowerW: 250,
              normalizedPowerW: 255,
              avgHrBpm: null,
              efficiency: 1.68,
              decouplingPct: 1.2,
              maxHrBpm: null,
              pctFtp: null,
              avgCadenceRpm: null,
              powerCvPct: null,
              hrDrop60sBpm: null,
            },
            {
              id: 'e1',
              startSeconds: 900,
              movingSeconds: 300,
              zonePosition: 4,
              avgPowerW: 250,
              normalizedPowerW: 255,
              avgHrBpm: 152,
              efficiency: 1.68,
              decouplingPct: 1.2,
              maxHrBpm: null,
              pctFtp: null,
              avgCadenceRpm: null,
              powerCvPct: null,
              hrDrop60sBpm: null,
            },
          ],
        },
      });
    });

    it('should refuse efforts of another athlete', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          activityId: ACTIVITY_ID,
          efforts: [{ ...effort, athleteId: OTHER_ATHLETE_ID }],
        })
      );

      expect(await handleMessage(EFFORTS, panelSender)).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
    });

    it('should refuse an answer about a different activity', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          activityId: '00000000-0000-4000-8000-0000000000a2',
          efforts: [effort],
        })
      );

      expect(await handleMessage(EFFORTS, panelSender)).toMatchObject({
        success: false,
      });
    });

    it('should return an empty list for a ride with no efforts', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, { activityId: ACTIVITY_ID, efforts: [] })
      );

      expect(await handleMessage(EFFORTS, panelSender)).toEqual({
        success: true,
        data: { efforts: [] },
      });
    });
  });

  describe('GET_PLANMYPEAK_ACTIVITY_COMPARISON', () => {
    const earlier = {
      activityId: 'old',
      workoutDate: '2026-10-01',
      label: 'Sweet spot',
      isAnchor: false,
      durationSeconds: 5400,
      avgPowerWatts: 210,
      normalizedPowerWatts: 220,
      tss: 80,
      avgHeartRateBpm: 148,
      aerobicDecouplingPct: 4.1,
      timeInZonePct: { z2: 40 },
    };
    const anchor = {
      ...earlier,
      activityId: ACTIVITY_ID,
      workoutDate: '2026-12-10',
      isAnchor: true,
      avgPowerWatts: 225,
    };

    it('should return the written comparison with its own sessions, this ride last', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          activityId: ACTIVITY_ID,
          eligible: true,
          comparison: {
            activityId: ACTIVITY_ID,
            sessions: [anchor, earlier],
            feedback: {
              narrative: 'More power for the same heart rate.',
              strengths: ['Higher power'],
              areasForImprovement: ['Not shown'],
              actionItems: ['Repeat in two weeks'],
              segmentNotes: [],
            },
            verdict: { direction: 'improved', trainingPeaksNote: null },
            droppedMatches: [{ activityId: 'x', reason: 'not_completed' }],
          },
          sessions: [],
          droppedMatches: [],
        })
      );

      const response = await handleMessage(COMPARISON, panelSender);

      expect(requestedPaths()).toEqual([
        `/api/backend/activities/${ACTIVITY_ID}/comparison`,
      ]);
      expect(response).toMatchObject({
        success: true,
        data: {
          eligible: true,
          verdict: { direction: 'improved', trainingPeaksNote: null },
          narrative: 'More power for the same heart rate.',
          strengths: ['Higher power'],
          actionItems: ['Repeat in two weeks'],
          droppedCount: 1,
        },
      });
      const { data } = response as {
        data: { sessions: { activityId: string }[] };
      };
      expect(data.sessions.map((entry) => entry.activityId)).toEqual([
        'old',
        ACTIVITY_ID,
      ]);
      expect(JSON.stringify(response)).not.toContain('Not shown');
      expect(JSON.stringify(response)).not.toContain('timeInZonePct');
    });

    it('should list the rides it would compare before a comparison is written', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          activityId: ACTIVITY_ID,
          eligible: true,
          comparison: null,
          sessions: [earlier, anchor],
          droppedMatches: [],
        })
      );

      expect(await handleMessage(COMPARISON, panelSender)).toMatchObject({
        success: true,
        data: {
          verdict: null,
          narrative: null,
          sessions: [{ activityId: 'old' }, { activityId: ACTIVITY_ID }],
          droppedCount: 0,
        },
      });
    });

    it('should refuse an answer about a different activity', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          activityId: '00000000-0000-4000-8000-0000000000a2',
          eligible: true,
          comparison: null,
          sessions: [earlier, anchor],
          droppedMatches: [],
        })
      );

      const response = await handleMessage(COMPARISON, panelSender);

      expect(response).toMatchObject({ success: false });
      expect(JSON.stringify(response)).not.toContain('Sweet spot');
    });

    it('should report a failed read as the comparison', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(503, { code: 'analysis_unavailable', message: 'x' })
      );

      await handleMessage(COMPARISON, panelSender);

      expect(vi.mocked(captureTelemetry).mock.calls[0][0]).toMatchObject({
        operation: 'activity_comparison',
        httpStatus: 503,
      });
    });
  });

  describe("a person's own activity", () => {
    beforeEach(() => {
      sessionBody = {
        coach: null,
        athlete: { id: ATHLETE_ID, timeZone: 'UTC' },
      };
    });

    it('should read the own review from the athlete route, with feedback not yet released', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          200,
          reviewBody({ feedback: null, feedbackStatus: 'none' })
        )
      );

      const response = await handleMessage(REVIEW, panelSender);

      expect(requestedPaths()).toEqual([
        `/api/backend/athlete/me/activities/${ACTIVITY_ID}/review`,
      ]);
      expect(response).toMatchObject({ success: true });
    });

    it('should leave the coach-only compliance assessment out of an own review', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(200, reviewBody()));

      const response = await handleMessage(REVIEW, panelSender);

      expect(response).toMatchObject({
        success: true,
        data: { compliance: null },
      });
      expect(JSON.stringify(response)).not.toContain(
        'Held the targets until the last repeat.'
      );
    });

    it('should read the narrower athlete review and show its detected segments as sent', async () => {
      const body = reviewBody() as {
        feedback: Record<string, unknown>;
        pythonAnalysis: Record<string, unknown>;
      };
      const {
        overallCompliance: _score,
        generatedBy: _by,
        ...athleteFeedback
      } = body.feedback;
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          ...body,
          complianceSummary: null,
          feedback: athleteFeedback,
          pythonAnalysis: {
            ...body.pythonAnalysis,
            context: { athlete_ftp: 245 },
          },
        })
      );

      const response = await handleMessage(REVIEW, panelSender);

      expect(response).toMatchObject({
        success: true,
        data: {
          compliance: null,
          feedback: { narrative: 'Steady ride.' },
          profile: {
            ftpWatts: 245,
            detectedSegments: [{ id: 1, type: 'work' }],
          },
        },
      });
    });

    it('should keep the compliance assessment on a coached review', async () => {
      sessionBody = COACH_ONLY_SESSION;
      fetchMock.mockResolvedValueOnce(jsonResponse(200, reviewBody()));

      expect(await handleMessage(REVIEW, panelSender)).toMatchObject({
        success: true,
        data: {
          compliance: {
            score: 7,
            summary: 'Held the targets until the last repeat.',
          },
        },
      });
    });

    it('should still refuse an own review that names another athlete', async () => {
      const body = reviewBody({ feedback: null }) as {
        activity: Record<string, unknown>;
      };
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          ...body,
          activity: { ...body.activity, athleteId: OTHER_ATHLETE_ID },
        })
      );

      const response = await handleMessage(REVIEW, panelSender);

      expect(response).toMatchObject({ success: false });
      expect(JSON.stringify(response)).not.toContain('Sweet spot');
    });

    it('should read the own comparison before it is released', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, {
          activityId: ACTIVITY_ID,
          eligible: true,
          comparison: null,
          sessions: [],
          droppedMatches: [],
        })
      );

      expect(await handleMessage(COMPARISON, panelSender)).toMatchObject({
        success: true,
        data: { verdict: null, narrative: null },
      });
      expect(requestedPaths()).toEqual([
        `/api/backend/athlete/me/activities/${ACTIVITY_ID}/comparison`,
      ]);
    });

    const OWN_LOOKUP_PATH =
      '/api/backend/athlete/me/activities/lookup/training-peaks/9000001';

    it('should look up an own workout through the athlete route only', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, { activityId: ACTIVITY_ID })
      );

      expect(await handleMessage(RESOLVE, panelSender)).toEqual({
        success: true,
        data: { status: 'resolved', activityId: ACTIVITY_ID },
      });
      expect(requestedPaths()).toEqual([OWN_LOOKUP_PATH]);
    });

    it("should read PlanMyPeak's not_found answer as no activity", async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(404, { code: 'not_found', message: 'Activity not found.' })
      );

      expect(await handleMessage(RESOLVE, panelSender)).toEqual({
        success: true,
        data: { status: 'not_available' },
      });
      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should read a 404 from a route that is not served as not served yet, unreported', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(404, {
          message: 'Route GET:/x not found',
          error: 'Not Found',
          statusCode: 404,
        })
      );

      expect(await handleMessage(RESOLVE, panelSender)).toMatchObject({
        success: false,
        error: { code: 'NOT_SERVED' },
      });
      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should keep the meaning of a not_found answer to an own review', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(404, { code: 'not_found', message: 'Activity not found.' })
      );

      const response = await handleMessage(REVIEW, panelSender);

      expect(response).toMatchObject({
        success: false,
        error: { status: 404, code: 'NOT_FOUND' },
      });
    });
  });
});
