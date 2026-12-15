/**
 * Build-time configuration for health telemetry.
 *
 * The project key and host are injected when the bundle is built
 * (`VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`); nothing is committed. A build
 * without a key, a development server and a local-target build all resolve to
 * `null`, which makes every capture a no-op.
 */

import { IS_DEVELOPMENT, PLANMYPEAK_TARGET } from '@/utils/constants';
import type { PlanMyPeakTarget } from '@/utils/constants';

export const DEFAULT_TELEMETRY_HOST = 'https://us.i.posthog.com';

export interface TelemetryConfig {
  key: string;
  host: string;
}

interface TelemetryConfigInput {
  key: string | undefined;
  host: string | undefined;
  isDevelopment: boolean;
  target: PlanMyPeakTarget;
}

function normalizeHost(host: string | undefined): string {
  const trimmed = host?.trim();
  if (!trimmed) {
    return DEFAULT_TELEMETRY_HOST;
  }

  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' ? url.origin : DEFAULT_TELEMETRY_HOST;
  } catch {
    return DEFAULT_TELEMETRY_HOST;
  }
}

export function resolveTelemetryConfig(
  input: TelemetryConfigInput
): TelemetryConfig | null {
  const key = input.key?.trim();

  if (!key || input.isDevelopment || input.target !== 'production') {
    return null;
  }

  return { key, host: normalizeHost(input.host) };
}

export const TELEMETRY_CONFIG: TelemetryConfig | null = resolveTelemetryConfig({
  key: import.meta.env.VITE_POSTHOG_KEY,
  host: import.meta.env.VITE_POSTHOG_HOST,
  isDevelopment: IS_DEVELOPMENT,
  target: PLANMYPEAK_TARGET,
});
