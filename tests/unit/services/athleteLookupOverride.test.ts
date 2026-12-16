import { afterEach, describe, expect, it, vi } from 'vitest';

const SESSION_KEY = 'athlete_lookup_override';
const ATHLETE = {
  tpAthleteId: '4100001',
  tpEnvironment: 'production',
} as const;
const PMP_ID = '00000000-0000-4000-8000-000000000001';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadBuild(
  target: 'local' | 'production',
  environment: 'local' | 'staging' | 'production'
) {
  vi.resetModules();
  vi.stubEnv('DEV', target === 'local');
  vi.stubEnv('VITE_PLANMYPEAK_TARGET', target);
  const constants = await import('@/utils/constants');
  await chrome.storage.local.set({
    [constants.STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: environment,
  });
  return await import('@/services/athleteLookupOverride');
}

describe('athleteLookupOverride', () => {
  describe.each(['staging', 'local'] as const)(
    'local-target build on %s',
    (environment) => {
      it('should be offered', async () => {
        const override = await loadBuild('local', environment);

        expect(await override.isAthleteLookupOverrideOffered()).toBe(true);
      });

      it('should save a typed id and return it for that athlete', async () => {
        const override = await loadBuild('local', environment);

        await override.setAthleteLookupOverride(ATHLETE, ` ${PMP_ID} `);

        expect(await override.getAthleteLookupOverride(ATHLETE)).toBe(PMP_ID);
      });
    }
  );

  it('should keep athletes and both environments apart', async () => {
    const override = await loadBuild('local', 'staging');
    await override.setAthleteLookupOverride(ATHLETE, PMP_ID);

    expect(
      await override.getAthleteLookupOverride({
        ...ATHLETE,
        tpAthleteId: '4100002',
      })
    ).toBeNull();
    expect(
      await override.getAthleteLookupOverride({
        ...ATHLETE,
        tpEnvironment: 'sandbox',
      })
    ).toBeNull();

    const onLocal = await loadBuild('local', 'local');
    expect(await onLocal.getAthleteLookupOverride(ATHLETE)).toBeNull();
  });

  it('should remove the mapping when an empty id is saved', async () => {
    const override = await loadBuild('local', 'staging');
    await override.setAthleteLookupOverride(ATHLETE, PMP_ID);

    await override.setAthleteLookupOverride(ATHLETE, '  ');

    expect(await override.getAthleteLookupOverride(ATHLETE)).toBeNull();
  });

  it.each(['a/b', '../me', 'has space', 'x'.repeat(65), 'id?x=1'])(
    'should refuse the invalid id %s and save nothing',
    async (value) => {
      const override = await loadBuild('local', 'staging');

      await expect(
        override.setAthleteLookupOverride(ATHLETE, value)
      ).rejects.toThrow('letters, digits and hyphens');
      expect(await override.getAthleteLookupOverride(ATHLETE)).toBeNull();
    }
  );

  it('should refuse a TrainingPeaks id that is not digits', async () => {
    const override = await loadBuild('local', 'staging');

    await expect(
      override.setAthleteLookupOverride(
        { tpAthleteId: 'abc', tpEnvironment: 'production' },
        PMP_ID
      )
    ).rejects.toThrow();
  });

  it('should write only to session storage', async () => {
    const override = await loadBuild('local', 'staging');
    vi.mocked(chrome.storage.local.set).mockClear();

    await override.setAthleteLookupOverride(ATHLETE, PMP_ID);

    expect(chrome.storage.local.set).not.toHaveBeenCalled();
    expect(chrome.storage.session.set).toHaveBeenCalledWith({
      [SESSION_KEY]: { 'staging:production:4100001': PMP_ID },
    });
  });

  it('should ignore a stored value that is not a map of valid ids', async () => {
    const override = await loadBuild('local', 'staging');
    await chrome.storage.session.set({
      [SESSION_KEY]: { 'staging:production:4100001': '../me' },
    });
    expect(await override.getAthleteLookupOverride(ATHLETE)).toBeNull();

    await chrome.storage.session.set({ [SESSION_KEY]: 'nonsense' });
    expect(await override.getAthleteLookupOverride(ATHLETE)).toBeNull();
  });

  it('should not be offered on production, even in a local-target build', async () => {
    const onStaging = await loadBuild('local', 'staging');
    await onStaging.setAthleteLookupOverride(ATHLETE, PMP_ID);
    // A mapping typed under the production key by hand must not apply either.
    await chrome.storage.session.set({
      [SESSION_KEY]: { 'production:production:4100001': PMP_ID },
    });

    const override = await loadBuild('local', 'production');

    expect(await override.isAthleteLookupOverrideOffered()).toBe(false);
    expect(await override.getAthleteLookupOverride(ATHLETE)).toBeNull();
    await expect(
      override.setAthleteLookupOverride(ATHLETE, PMP_ID)
    ).rejects.toThrow('not available');
  });

  it('should not exist in a production build, whatever storage holds', async () => {
    await chrome.storage.session.set({
      [SESSION_KEY]: {
        'production:production:4100001': PMP_ID,
        'staging:production:4100001': PMP_ID,
        'local:production:4100001': PMP_ID,
      },
    });
    vi.mocked(chrome.storage.session.set).mockClear();

    const override = await loadBuild('production', 'staging');
    const constants = await import('@/utils/constants');

    expect(constants.ATHLETE_LOOKUP_OVERRIDE_AVAILABLE).toBe(false);
    expect(await override.isAthleteLookupOverrideOffered()).toBe(false);
    expect(await override.getAthleteLookupOverride(ATHLETE)).toBeNull();
    await expect(
      override.setAthleteLookupOverride(ATHLETE, PMP_ID)
    ).rejects.toThrow('not available');
    expect(chrome.storage.session.set).not.toHaveBeenCalled();
  });
});
