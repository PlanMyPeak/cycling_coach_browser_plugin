import { afterEach, describe, expect, it, vi } from 'vitest';

const PMP_ID = '00000000-0000-4000-8000-000000000001';
const PAIR = { tpAthleteId: '4100001', planMyPeakAthleteId: PMP_ID };
const ATHLETE = {
  tpAthleteId: '4100001',
  tpEnvironment: 'production',
} as const;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function loadBuild(
  target: 'local' | 'production',
  environment: 'local' | 'staging' | 'production',
  pair: unknown = PAIR
): Promise<typeof import('@/services/athleteLookupMock')> {
  vi.resetModules();
  vi.stubEnv('DEV', target === 'local');
  vi.stubEnv('VITE_PLANMYPEAK_TARGET', target);
  vi.stubGlobal('__ATHLETE_LOOKUP_MOCK__', pair);
  const constants = await import('@/utils/constants');
  await chrome.storage.local.set({
    [constants.STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: environment,
  });
  return await import('@/services/athleteLookupMock');
}

describe('athleteLookupMock', () => {
  describe.each(['staging', 'local'] as const)(
    'local-target build on %s',
    (environment) => {
      it('should resolve the mocked athlete', async () => {
        const mock = await loadBuild('local', environment);

        expect(await mock.mockAthleteLookup(ATHLETE)).toEqual({
          status: 'resolved',
          athleteId: PMP_ID,
        });
      });

      it('should not find any other athlete', async () => {
        const mock = await loadBuild('local', environment);

        expect(
          await mock.mockAthleteLookup({ ...ATHLETE, tpAthleteId: '4100002' })
        ).toEqual({ status: 'not_found' });
      });
    }
  );

  it('should not find a sandbox athlete with the same number', async () => {
    const mock = await loadBuild('local', 'staging');

    expect(
      await mock.mockAthleteLookup({ ...ATHLETE, tpEnvironment: 'sandbox' })
    ).toEqual({ status: 'not_found' });
  });

  it('should match the sandbox when the pair names it', async () => {
    const mock = await loadBuild('local', 'staging', {
      ...PAIR,
      tpEnvironment: 'sandbox',
    });

    expect(
      await mock.mockAthleteLookup({ ...ATHLETE, tpEnvironment: 'sandbox' })
    ).toEqual({ status: 'resolved', athleteId: PMP_ID });
    expect(await mock.mockAthleteLookup(ATHLETE)).toEqual({
      status: 'not_found',
    });
  });

  it('should be off on production PlanMyPeak', async () => {
    const mock = await loadBuild('local', 'production');

    expect(await mock.mockAthleteLookup(ATHLETE)).toEqual({ status: 'off' });
  });

  it('should be off in a distribution build even when handed a pair', async () => {
    const mock = await loadBuild('production', 'staging');
    const constants = await import('@/utils/constants');

    expect(constants.ATHLETE_LOOKUP_OVERRIDE_AVAILABLE).toBe(false);
    expect(await mock.mockAthleteLookup(ATHLETE)).toEqual({ status: 'off' });
  });

  it('should be off when the build was given no pair', async () => {
    const mock = await loadBuild('local', 'staging', null);

    expect(await mock.mockAthleteLookup(ATHLETE)).toEqual({ status: 'off' });
  });

  it('should be off when the build constant does not exist at all', async () => {
    const mock = await loadBuild('local', 'staging');
    vi.unstubAllGlobals();

    expect(await mock.mockAthleteLookup(ATHLETE)).toEqual({ status: 'off' });
  });

  describe('parseAthleteLookupMock', () => {
    it.each([
      ['nothing', null],
      ['a string', 'x'],
      ['a non-numeric TrainingPeaks id', { ...PAIR, tpAthleteId: '41a' }],
      ['an unknown environment', { ...PAIR, tpEnvironment: 'uat' }],
      [
        'an id that is not a path segment',
        { ...PAIR, planMyPeakAthleteId: '../coaches/me' },
      ],
      ['no PlanMyPeak id', { tpAthleteId: '4100001' }],
    ])('should reject %s', async (_name, value) => {
      const mock = await loadBuild('local', 'staging');

      expect(mock.parseAthleteLookupMock(value)).toBeNull();
    });

    it('should default the TrainingPeaks environment to production', async () => {
      const mock = await loadBuild('local', 'staging');

      expect(mock.parseAthleteLookupMock(PAIR)).toEqual({
        tpAthleteId: '4100001',
        tpEnvironment: 'production',
        mockedPlanMyPeakAthleteId: PMP_ID,
        mockedPlanMyPeakActivityId: null,
        mockedTpWorkoutId: null,
      });
    });

    it('should ignore an activity id or workout id that is not well formed', async () => {
      const mock = await loadBuild('local', 'staging');

      expect(
        mock.parseAthleteLookupMock({
          ...PAIR,
          planMyPeakActivityId: 'not-an-id',
          tpWorkoutId: 'abc',
        })
      ).toMatchObject({
        mockedPlanMyPeakActivityId: null,
        mockedTpWorkoutId: null,
      });
    });
  });

  describe('mockActivityLookup', () => {
    const ACTIVITY_ID = '00000000-0000-4000-8000-0000000000a1';
    const WITH_ACTIVITY = { ...PAIR, planMyPeakActivityId: ACTIVITY_ID };
    const WORKOUT = { ...ATHLETE, tpWorkoutId: '9000001' };

    it('should give the mocked activity for any workout of the mocked athlete', async () => {
      const mock = await loadBuild('local', 'staging', WITH_ACTIVITY);

      expect(await mock.mockActivityLookup(WORKOUT)).toEqual({
        status: 'resolved',
        activityId: ACTIVITY_ID,
      });
      expect(
        await mock.mockActivityLookup({ ...WORKOUT, tpWorkoutId: '9000002' })
      ).toEqual({ status: 'resolved', activityId: ACTIVITY_ID });
    });

    it('should give it for the named workout only when the file names one', async () => {
      const mock = await loadBuild('local', 'staging', {
        ...WITH_ACTIVITY,
        tpWorkoutId: '9000001',
      });

      expect(await mock.mockActivityLookup(WORKOUT)).toMatchObject({
        status: 'resolved',
      });
      expect(
        await mock.mockActivityLookup({ ...WORKOUT, tpWorkoutId: '9000002' })
      ).toEqual({ status: 'off' });
    });

    it.each([
      ['another athlete', { ...WORKOUT, tpAthleteId: '4100002' }],
      ['the sandbox', { ...WORKOUT, tpEnvironment: 'sandbox' as const }],
    ])('should give nothing for a workout of %s', async (_label, target) => {
      const mock = await loadBuild('local', 'staging', WITH_ACTIVITY);

      expect(await mock.mockActivityLookup(target)).toEqual({ status: 'off' });
    });

    it('should give nothing when the file names no activity', async () => {
      const mock = await loadBuild('local', 'staging');

      expect(await mock.mockActivityLookup(WORKOUT)).toEqual({ status: 'off' });
    });

    it('should give nothing on production PlanMyPeak', async () => {
      const mock = await loadBuild('local', 'production', WITH_ACTIVITY);

      expect(await mock.mockActivityLookup(WORKOUT)).toEqual({ status: 'off' });
    });

    it('should give nothing in a distribution build', async () => {
      const mock = await loadBuild('production', 'staging', WITH_ACTIVITY);

      expect(await mock.mockActivityLookup(WORKOUT)).toEqual({ status: 'off' });
    });
  });
});
