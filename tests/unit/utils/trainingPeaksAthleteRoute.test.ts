import { describe, expect, it } from 'vitest';

import { parseTrainingPeaksAthleteRoute } from '@/utils/trainingPeaksAthleteRoute';

describe('parseTrainingPeaksAthleteRoute', () => {
  it('should recognise an athlete calendar URL', () => {
    expect(
      parseTrainingPeaksAthleteRoute(
        'https://app.trainingpeaks.com/#calendar/athletes/4100001'
      )
    ).toEqual({ tpAthleteId: '4100001', tpEnvironment: 'production' });
  });

  it('should ignore further fragment segments after the id', () => {
    expect(
      parseTrainingPeaksAthleteRoute(
        'https://app.trainingpeaks.com/#calendar/athletes/4100001/2026-12-14'
      )
    ).toEqual({ tpAthleteId: '4100001', tpEnvironment: 'production' });
  });

  it('should accept another view name before the athlete segment', () => {
    expect(
      parseTrainingPeaksAthleteRoute(
        'https://app.trainingpeaks.com/#dashboard/athletes/4100001'
      )
    ).toEqual({ tpAthleteId: '4100001', tpEnvironment: 'production' });
  });

  it('should report the sandbox environment for the sandbox origin', () => {
    expect(
      parseTrainingPeaksAthleteRoute(
        'https://app.sandbox.trainingpeaks.com/#calendar/athletes/4100001'
      )
    ).toEqual({ tpAthleteId: '4100001', tpEnvironment: 'sandbox' });
  });

  it.each([
    'https://app.trainingpeaks.com/',
    'https://app.trainingpeaks.com/#home',
    'https://app.trainingpeaks.com/#calendar',
    'https://app.trainingpeaks.com/#calendar/blank',
    'https://app.trainingpeaks.com/#calendar/athletes',
    'https://app.trainingpeaks.com/#calendar/athletes/',
    'https://app.trainingpeaks.com/#athletes/4100001',
    'https://app.trainingpeaks.com/#/athletes/4100001',
    'https://app.trainingpeaks.com/#a/b/athletes/4100001',
  ])('should find no athlete in %s', (url) => {
    expect(parseTrainingPeaksAthleteRoute(url)).toBeNull();
  });

  it.each([
    'https://app.trainingpeaks.com/#calendar/athletes/4100001abc',
    'https://app.trainingpeaks.com/#calendar/athletes/undefined',
    'https://app.trainingpeaks.com/#calendar/athletes/-1',
    'https://app.trainingpeaks.com/#calendar/athletes/41.5',
    'https://app.trainingpeaks.com/#calendar/athletes/4100001?x=1',
  ])('should reject the non-numeric id in %s', (url) => {
    expect(parseTrainingPeaksAthleteRoute(url)).toBeNull();
  });

  it.each([
    'https://example.com/#calendar/athletes/4100001',
    'https://app.trainingpeaks.com.evil.test/#calendar/athletes/4100001',
    'http://app.trainingpeaks.com/#calendar/athletes/4100001',
    'https://portal.planmypeak.com/#calendar/athletes/4100001',
  ])('should find no athlete on the foreign origin %s', (url) => {
    expect(parseTrainingPeaksAthleteRoute(url)).toBeNull();
  });

  it.each([undefined, null, '', 'not a url'])(
    'should return null for the unusable value %s',
    (url) => {
      expect(parseTrainingPeaksAthleteRoute(url)).toBeNull();
    }
  );
});
