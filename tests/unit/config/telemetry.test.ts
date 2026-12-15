import { describe, it, expect } from 'vitest';
import {
  DEFAULT_TELEMETRY_HOST,
  resolveTelemetryConfig,
} from '@/config/telemetry';

describe('telemetry config', () => {
  describe('resolveTelemetryConfig', () => {
    const production = {
      key: 'phc_test',
      host: undefined,
      isDevelopment: false,
      target: 'production' as const,
    };

    it('should enable with the US host by default when a key is present', () => {
      expect(resolveTelemetryConfig(production)).toEqual({
        key: 'phc_test',
        host: DEFAULT_TELEMETRY_HOST,
      });
    });

    it('should be disabled when no key was provided at build time', () => {
      expect(
        resolveTelemetryConfig({ ...production, key: undefined })
      ).toBeNull();
      expect(resolveTelemetryConfig({ ...production, key: '  ' })).toBeNull();
    });

    it('should be disabled in development and local-target builds', () => {
      expect(
        resolveTelemetryConfig({ ...production, isDevelopment: true })
      ).toBeNull();
      expect(
        resolveTelemetryConfig({ ...production, target: 'local' })
      ).toBeNull();
    });

    it('should accept an https host override and reduce it to its origin', () => {
      expect(
        resolveTelemetryConfig({
          ...production,
          host: 'https://eu.i.posthog.com/some/path',
        })?.host
      ).toBe('https://eu.i.posthog.com');
    });

    it('should fall back to the default host when the override is not https', () => {
      expect(
        resolveTelemetryConfig({ ...production, host: 'http://example.com' })
          ?.host
      ).toBe(DEFAULT_TELEMETRY_HOST);
      expect(
        resolveTelemetryConfig({ ...production, host: 'not a url' })?.host
      ).toBe(DEFAULT_TELEMETRY_HOST);
    });
  });
});
