import { describe, expect, it } from 'vitest';

import {
  PlanMyPeakAthleteLookupResponseSchema,
  PlanMyPeakTrainingLoadResponseSchema,
  PlanMyPeakWeeklySummaryResponseSchema,
  readPlanMyPeakSessionAthleteId,
} from '@/schemas/planMyPeakAthlete.schema';

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';

const DAY = {
  date: '2026-12-15',
  tss: 80,
  ctl: 61.234,
  atl: 70.5,
  tsb: -9.266,
  warmUp: false,
  projected: false,
};

const TOTALS = {
  activityCount: 3,
  durationSeconds: 14400,
  tss: 210.5,
  distanceMeters: 120000,
  elevationGainMeters: 900,
  energyKilojoules: 2500,
};
const PANEL_TOTALS = {
  activityCount: 3,
  durationSeconds: 14400,
  tss: 210.5,
  distanceMeters: 120000,
  energyKilojoules: 2500,
};

describe('PlanMyPeakAthleteLookupResponseSchema', () => {
  it('should accept an athlete id with a display name', () => {
    expect(
      PlanMyPeakAthleteLookupResponseSchema.parse({
        athleteId: ATHLETE_ID,
        displayName: 'Example Athlete',
      })
    ).toEqual({ athleteId: ATHLETE_ID, displayName: 'Example Athlete' });
  });

  it('should ignore extra fields', () => {
    expect(
      PlanMyPeakAthleteLookupResponseSchema.parse({
        athleteId: ATHLETE_ID,
        displayName: 'Example Athlete',
        email: 'athlete@example.com',
      })
    ).toEqual({ athleteId: ATHLETE_ID, displayName: 'Example Athlete' });
  });

  it.each([
    { displayName: 'Example Athlete' },
    { athleteId: '', displayName: 'Example Athlete' },
    { athleteId: 12, displayName: 'Example Athlete' },
    { athleteId: '../coaches/me', displayName: 'Example Athlete' },
    { athleteId: ATHLETE_ID },
    null,
  ])('should reject the answer %j', (value) => {
    expect(PlanMyPeakAthleteLookupResponseSchema.safeParse(value).success).toBe(
      false
    );
  });
});

describe('PlanMyPeakTrainingLoadResponseSchema', () => {
  it('should accept an available series and ignore fields it does not use', () => {
    const parsed = PlanMyPeakTrainingLoadResponseSchema.parse({
      athleteId: ATHLETE_ID,
      startDate: '2026-12-15',
      endDate: '2026-12-17',
      available: true,
      days: [DAY, { ...DAY, date: '2026-12-16', projected: true }],
      weeks: [{ isoWeek: '2026-W51', rampRate: null }],
    });

    expect(parsed).toEqual({
      available: true,
      days: [
        {
          date: '2026-12-15',
          ctl: 61.234,
          atl: 70.5,
          tsb: -9.266,
          warmUp: false,
          projected: false,
        },
        {
          date: '2026-12-16',
          ctl: 61.234,
          atl: 70.5,
          tsb: -9.266,
          warmUp: false,
          projected: true,
        },
      ],
    });
  });

  it('should accept an unavailable series with its reason', () => {
    expect(
      PlanMyPeakTrainingLoadResponseSchema.parse({
        athleteId: ATHLETE_ID,
        startDate: '2026-12-15',
        endDate: '2026-12-17',
        available: false,
        reason: 'no_seed',
      })
    ).toEqual({ available: false, reason: 'no_seed' });
  });

  it.each([
    { available: true },
    { available: true, days: [{ ...DAY, ctl: '61' }] },
    { available: true, days: [{ ...DAY, projected: undefined }] },
    { available: true, days: [{ ...DAY, date: '15/12/2026' }] },
    { available: false },
    { days: [DAY] },
  ])('should reject the answer %j', (value) => {
    expect(PlanMyPeakTrainingLoadResponseSchema.safeParse(value).success).toBe(
      false
    );
  });
});

describe('PlanMyPeakWeeklySummaryResponseSchema', () => {
  it('should read only the fields the panel shows', () => {
    const parsed = PlanMyPeakWeeklySummaryResponseSchema.parse({
      version: 3,
      athleteId: ATHLETE_ID,
      weeks: [
        {
          isoWeek: '2026-W51',
          totals: TOTALS,
          cycling: TOTALS,
          plannedTss: 300,
          plannedTotals: TOTALS,
          bySport: [],
          fitness: { available: false, reason: 'not_available' },
          compliance: null,
        },
      ],
    });

    expect(parsed).toEqual({
      weeks: [
        {
          isoWeek: '2026-W51',
          totals: PANEL_TOTALS,
          plannedTss: 300,
          plannedTotals: {
            tss: 210.5,
            durationSeconds: 14400,
            activityCount: 3,
          },
        },
      ],
    });
  });

  it('should accept a week without planned totals', () => {
    const parsed = PlanMyPeakWeeklySummaryResponseSchema.parse({
      weeks: [{ isoWeek: '2026-W51', totals: TOTALS, plannedTss: 0 }],
    });

    expect(parsed.weeks[0].plannedTotals).toBeUndefined();
  });

  it.each([
    {},
    { weeks: 'none' },
    { weeks: [{ isoWeek: '2026-W51', plannedTss: 0 }] },
    { weeks: [{ isoWeek: '2026-W51', totals: { tss: 1 }, plannedTss: 0 }] },
    { weeks: [{ isoWeek: '2026-W51', totals: TOTALS }] },
  ])('should reject the answer %j', (value) => {
    expect(PlanMyPeakWeeklySummaryResponseSchema.safeParse(value).success).toBe(
      false
    );
  });
});

describe('readPlanMyPeakSessionAthleteId', () => {
  const ATHLETE_SESSION = {
    userId: '00000000-0000-4000-8000-0000000000ff',
    roles: ['athlete'],
    athlete: {
      id: ATHLETE_ID,
      firstName: 'Example',
      email: 'athlete@example.com',
      coach: { firstName: 'Example', lastName: 'Coach' },
    },
    coach: null,
  };

  it("should read an athlete session's PlanMyPeak id and nothing else", () => {
    expect(readPlanMyPeakSessionAthleteId(ATHLETE_SESSION)).toBe(ATHLETE_ID);
  });

  it('should read the athlete profile of a coach who is also an athlete', () => {
    expect(
      readPlanMyPeakSessionAthleteId({
        roles: ['coach', 'athlete'],
        coach: { id: 'coach-1' },
        athlete: { id: ATHLETE_ID },
      })
    ).toBe(ATHLETE_ID);
    expect(
      readPlanMyPeakSessionAthleteId({ athlete: { id: ATHLETE_ID } })
    ).toBe(ATHLETE_ID);
  });

  it.each([
    ['a coach-only session', { coach: { id: 'coach-1' } }],
    [
      'a coach with a null athlete',
      { coach: { id: 'coach-1' }, athlete: null },
    ],
    ['no athlete profile', { coach: null }],
    ['a null athlete', { coach: null, athlete: null }],
    ['a malformed id', { coach: null, athlete: { id: 'not/an id' } }],
    ['a numeric id', { coach: null, athlete: { id: 42 } }],
    ['no body', null],
    ['a string', 'athlete'],
  ])('should be null for %s', (_label, body) => {
    expect(readPlanMyPeakSessionAthleteId(body)).toBeNull();
  });
});
