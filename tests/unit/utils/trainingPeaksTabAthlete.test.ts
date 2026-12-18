import { describe, expect, it } from 'vitest';

import {
  parseTrainingPeaksSelfCalendar,
  resolveTabAthlete,
  type ConfirmedAthleteAccount,
} from '@/utils/trainingPeaksTabAthlete';

const PROD = 'https://app.trainingpeaks.com/';
const SANDBOX = 'https://app.sandbox.trainingpeaks.com/';
const ATHLETE: ConfirmedAthleteAccount = {
  ownAthleteId: '4100001',
  tpEnvironment: 'production',
  planMyPeakAthlete: {
    athleteId: '00000000-0000-4000-8000-00000000000a',
    displayName: 'Example Athlete',
  },
};

describe('resolveTabAthlete', () => {
  describe('route source', () => {
    it('should resolve a coach view of an athlete calendar', () => {
      expect(
        resolveTabAthlete(`${PROD}#calendar/athletes/4100001`, null)
      ).toEqual({
        tpAthleteId: '4100001',
        tpEnvironment: 'production',
        source: 'route',
      });
    });

    it('should ignore trailing segments', () => {
      expect(
        resolveTabAthlete(`${PROD}#calendar/athletes/4100001/2026-12-14`, null)
          ?.tpAthleteId
      ).toBe('4100001');
    });

    it('should resolve no route for an athlete session without a confirmed account', () => {
      expect(
        resolveTabAthlete(`${PROD}#calendar/athletes/4100001`, null, {
          athleteSession: true,
        })
      ).toBeNull();
      expect(
        resolveTabAthlete(`${PROD}#calendar/athletes/4100001`, ATHLETE, {
          athleteSession: true,
        })
      ).toMatchObject({ tpAthleteId: '4100001', source: 'route' });
    });

    it('should resolve the athlete route of an athlete account only for its own id', () => {
      expect(
        resolveTabAthlete(`${PROD}#calendar/athletes/4100001`, ATHLETE)
      ).toMatchObject({ tpAthleteId: '4100001', source: 'route' });
      expect(
        resolveTabAthlete(`${PROD}#calendar/athletes/4100002`, ATHLETE)
      ).toBeNull();
      expect(
        resolveTabAthlete(`${SANDBOX}#calendar/athletes/4100001`, ATHLETE)
      ).toBeNull();
    });

    it('should have no athlete for a non-numeric id', () => {
      expect(
        resolveTabAthlete(`${PROD}#calendar/athletes/4100001abc`, null)
      ).toBeNull();
    });
  });

  describe('self source', () => {
    it("should resolve an athlete's own calendar to the account's own id", () => {
      expect(resolveTabAthlete(`${PROD}#calendar`, ATHLETE)).toEqual({
        tpAthleteId: '4100001',
        tpEnvironment: 'production',
        source: 'self',
        planMyPeakAthlete: ATHLETE.planMyPeakAthlete,
      });
    });

    it('should have no athlete on the bare calendar without a confirmed athlete account', () => {
      expect(resolveTabAthlete(`${PROD}#calendar`, null)).toBeNull();
    });

    it('should have no athlete on a calendar of another environment than the account', () => {
      expect(resolveTabAthlete(`${SANDBOX}#calendar`, ATHLETE)).toBeNull();
    });

    it.each([
      '#calendar/blank',
      '#calendar/2026-12-14',
      '#home',
      '',
      '#calendar/',
    ])('should have no athlete at %s', (fragment) => {
      expect(resolveTabAthlete(`${PROD}${fragment}`, ATHLETE)).toBeNull();
    });
  });

  it('should have no athlete on another site', () => {
    for (const fragment of ['#calendar', '#calendar/athletes/4100001']) {
      expect(
        resolveTabAthlete(`https://example.com/${fragment}`, ATHLETE)
      ).toBeNull();
    }
  });

  it('should have no athlete without a URL', () => {
    expect(resolveTabAthlete(null, ATHLETE)).toBeNull();
    expect(resolveTabAthlete('not a url', ATHLETE)).toBeNull();
  });
});

describe('parseTrainingPeaksSelfCalendar', () => {
  it('should read the environment of a bare calendar tab', () => {
    expect(parseTrainingPeaksSelfCalendar(`${PROD}#calendar`)).toBe(
      'production'
    );
    expect(parseTrainingPeaksSelfCalendar(`${SANDBOX}#calendar`)).toBe(
      'sandbox'
    );
  });

  it('should be null for anything else', () => {
    expect(
      parseTrainingPeaksSelfCalendar(`${PROD}#calendar/athletes/4100001`)
    ).toBeNull();
    expect(
      parseTrainingPeaksSelfCalendar('https://example.com/#calendar')
    ).toBeNull();
    expect(parseTrainingPeaksSelfCalendar(undefined)).toBeNull();
  });
});
