import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadBuild(development: boolean, target: 'local' | 'production') {
  vi.resetModules();
  vi.stubEnv('DEV', development);
  vi.stubEnv('VITE_PLANMYPEAK_TARGET', target);
  const constants = await import('@/utils/constants');
  const tp = await import('@/services/trainingPeaksConfigService');
  const pmp = await import('@/services/planMyPeakConfigService');
  return { constants, tp, pmp };
}

describe('distribution connections', () => {
  it('offers production only and ignores saved sandbox/staging selections', async () => {
    const { constants, tp, pmp } = await loadBuild(false, 'production');
    expect(constants.AVAILABLE_TRAININGPEAKS_ENVIRONMENTS).toEqual([
      'production',
    ]);
    expect(constants.AVAILABLE_PLANMYPEAK_ENVIRONMENTS).toEqual(['production']);
    await chrome.storage.local.set({
      [constants.STORAGE_KEYS.TRAININGPEAKS_ENVIRONMENT]: 'sandbox',
      [constants.STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: 'staging',
    });
    expect(await tp.getTrainingPeaksAppUrl()).toBe(
      'https://app.trainingpeaks.com'
    );
    expect(await pmp.getPlanMyPeakAppUrl()).toBe(
      'https://portal.planmypeak.com'
    );
    await expect(tp.setTrainingPeaksEnvironment('sandbox')).rejects.toThrow(
      'not available'
    );
    await expect(pmp.setPlanMyPeakEnvironment('staging')).rejects.toThrow(
      'not available'
    );
    await expect(pmp.setPlanMyPeakEnvironment('local')).rejects.toThrow(
      'not available'
    );
  });

  it.each([true, false])(
    'keeps test environments available in local builds (DEV=%s)',
    async (development) => {
      const { constants, tp, pmp } = await loadBuild(development, 'local');
      expect(constants.AVAILABLE_TRAININGPEAKS_ENVIRONMENTS).toContain(
        'sandbox'
      );
      expect(constants.AVAILABLE_PLANMYPEAK_ENVIRONMENTS).toEqual([
        'local',
        'staging',
        'production',
      ]);
      await tp.setTrainingPeaksEnvironment('sandbox');
      await pmp.setPlanMyPeakEnvironment('staging');
      expect(await tp.getTrainingPeaksEnvironment()).toBe('sandbox');
      expect(await pmp.getPlanMyPeakEnvironment()).toBe('staging');
    }
  );
});
