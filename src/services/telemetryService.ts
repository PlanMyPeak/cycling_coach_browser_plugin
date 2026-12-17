/**
 * Health telemetry — the single owner of what leaves the extension for
 * PostHog.
 *
 * Purpose: notice when the extension is broken in the field (sign-in that no
 * longer validates, a provider API that changed shape, uploads that all fail)
 * instead of learning it from a user weeks later. It is not product
 * analytics.
 *
 * Rules — do not weaken these when adding an event:
 *
 * - **Background only.** Content scripts never import this module, and a page
 *   can never trigger a capture: no site-control request maps to one.
 * - **Typed events only.** `TelemetryEvent` has no free-text field. Raw error
 *   text is used solely to pick an allowlisted failure code, upstream.
 * - **Anonymous.** The distinct id is a random per-install UUID, never linked
 *   to a TrainingPeaks or PlanMyPeak account, and events opt out of person
 *   profiles.
 * - **Never affects the caller.** `captureTelemetry` returns immediately and
 *   swallows every failure.
 * - **Off unless the build and the user both allow it.** No key at build
 *   time, a development or local-target build, or the Settings toggle off
 *   each make capture a no-op.
 */

import { TELEMETRY_CONFIG } from '@/config/telemetry';
import type { TelemetryConfig } from '@/config/telemetry';
import { STORAGE_KEYS } from '@/utils/constants';
import type {
  TelemetryEvent,
  TelemetryPropertyValue,
} from '@/types/telemetry.types';

/** Repeating health signals are reported at most once per install per day. */
export const TELEMETRY_THROTTLE_MS = 24 * 60 * 60 * 1000;

/**
 * A send that has not answered by now is abandoned. Chrome terminates a
 * service worker whose `fetch()` takes more than 30 seconds to answer, so an
 * unbounded send could take an upload in progress down with it.
 */
export const TELEMETRY_SEND_TIMEOUT_MS = 5000;

/**
 * After a send fails, nothing is attempted for this long. Without it, an
 * unreachable or rejecting endpoint would be retried on every provider
 * request the page makes, since an undelivered signal is never marked sent.
 */
export const TELEMETRY_FAILURE_COOLDOWN_MS = 5 * 60 * 1000;

const CAPTURE_PATH = '/i/v0/e/';

const THROTTLED_EVENTS: ReadonlySet<TelemetryEvent['name']> = new Set([
  'extension_active',
  'extension_token_captured',
  'extension_auth_validation',
  'extension_api_request_failed',
  'extension_ui_error',
  'extension_athlete_panel_read_failed',
]);

type TelemetryProperties = Record<string, TelemetryPropertyValue>;

/** Missing or malformed means enabled; only an explicit `false` opts out. */
export function isTelemetryEnabledValue(value: unknown): boolean {
  return value !== false;
}

function httpStatusProperty(status: number | undefined): TelemetryProperties {
  return typeof status === 'number' &&
    Number.isInteger(status) &&
    status >= 100 &&
    status <= 599
    ? { http_status: status }
    : {};
}

function countProperty(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

/** The only place event fields become wire properties. */
export function buildTelemetryProperties(
  event: TelemetryEvent
): TelemetryProperties {
  switch (event.name) {
    case 'extension_active':
      return {};
    case 'extension_token_captured':
      return { provider: event.provider };
    case 'extension_auth_validation':
      return {
        provider: event.provider,
        outcome: event.outcome,
        ...httpStatusProperty(event.httpStatus),
        ...(event.failureCode ? { failure_code: event.failureCode } : {}),
      };
    case 'extension_api_request_failed':
      return {
        provider: event.provider,
        operation: event.operation,
        failure_code: event.failureCode,
        ...httpStatusProperty(event.httpStatus),
      };
    case 'extension_upload_finished':
      return {
        destination: event.destination,
        source: event.source,
        outcome: event.outcome,
        total: countProperty(event.total),
        failed: countProperty(event.failed),
        ...(event.failureCode ? { failure_code: event.failureCode } : {}),
      };
    case 'extension_plan_import_start':
      return {
        outcome: event.outcome,
        ...httpStatusProperty(event.httpStatus),
        ...(event.failureCode ? { failure_code: event.failureCode } : {}),
      };
    case 'extension_ui_error':
      return { surface: event.surface };
    case 'extension_athlete_panel_read_failed':
      return {
        operation: event.operation,
        failure_code: event.failureCode,
        ...httpStatusProperty(event.httpStatus),
      };
  }
}

function getExtensionVersion(): string {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return 'unknown';
  }
}

function createInstallId(): string {
  return crypto.randomUUID();
}

function readThrottleMap(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }

  const result: Record<string, number> = {};
  for (const [signature, sentAt] of Object.entries(value)) {
    if (typeof sentAt === 'number') {
      result[signature] = sentAt;
    }
  }
  return result;
}

// Spares a storage read for signals that repeat many times a minute (a token
// is observed on every provider request). Storage stays the source of truth
// across worker restarts.
const recentlySent = new Map<string, number>();

let cooldownUntil = 0;

function isFresh(sentAt: number | undefined, now: number): boolean {
  return sentAt !== undefined && now - sentAt < TELEMETRY_THROTTLE_MS;
}

async function send(event: TelemetryEvent): Promise<void> {
  const config = TELEMETRY_CONFIG;
  if (!config) {
    return;
  }

  const properties = buildTelemetryProperties(event);
  const throttled = THROTTLED_EVENTS.has(event.name);
  const signature = `${event.name}:${JSON.stringify(properties)}`;
  const now = Date.now();

  if (now < cooldownUntil) {
    return;
  }

  if (throttled && isFresh(recentlySent.get(signature), now)) {
    return;
  }

  const stored = await chrome.storage.local.get([
    STORAGE_KEYS.TELEMETRY_ENABLED,
    STORAGE_KEYS.TELEMETRY_INSTALL_ID,
    STORAGE_KEYS.TELEMETRY_THROTTLE,
  ]);

  if (!isTelemetryEnabledValue(stored[STORAGE_KEYS.TELEMETRY_ENABLED])) {
    return;
  }

  const throttleMap = readThrottleMap(stored[STORAGE_KEYS.TELEMETRY_THROTTLE]);
  if (throttled && isFresh(throttleMap[signature], now)) {
    recentlySent.set(signature, throttleMap[signature]);
    return;
  }

  const storedId = stored[STORAGE_KEYS.TELEMETRY_INSTALL_ID];
  const installId =
    typeof storedId === 'string' && storedId ? storedId : createInstallId();
  if (installId !== storedId) {
    await chrome.storage.local.set({
      [STORAGE_KEYS.TELEMETRY_INSTALL_ID]: installId,
    });
  }

  let delivered = false;
  try {
    delivered = await post(config, event.name, installId, now, properties);
  } finally {
    if (!delivered) {
      cooldownUntil = now + TELEMETRY_FAILURE_COOLDOWN_MS;
    }
  }

  // Marked only once delivered, so an undelivered signal is sent again after
  // the cooldown.
  if (throttled && delivered) {
    recentlySent.set(signature, now);
    const pruned = Object.fromEntries(
      Object.entries(throttleMap).filter(([, sentAt]) => isFresh(sentAt, now))
    );
    await chrome.storage.local.set({
      [STORAGE_KEYS.TELEMETRY_THROTTLE]: { ...pruned, [signature]: now },
    });
  }
}

async function post(
  config: TelemetryConfig,
  eventName: TelemetryEvent['name'],
  installId: string,
  now: number,
  properties: TelemetryProperties
): Promise<boolean> {
  const response = await fetch(`${config.host}${CAPTURE_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    keepalive: true,
    signal: AbortSignal.timeout(TELEMETRY_SEND_TIMEOUT_MS),
    body: JSON.stringify({
      api_key: config.key,
      event: eventName,
      distinct_id: installId,
      timestamp: new Date(now).toISOString(),
      properties: {
        ...properties,
        extension_version: getExtensionVersion(),
        $lib: 'planmypeak-importer',
        $process_person_profile: false,
        $geoip_disable: true,
      },
    }),
  });

  return response.ok;
}

let queue: Promise<void> = Promise.resolve();

/**
 * Report a health event. Fire-and-forget: returns at once, never throws, and
 * serializes sends so the throttle map is not written concurrently.
 */
export function captureTelemetry(event: TelemetryEvent): void {
  if (!TELEMETRY_CONFIG) {
    return;
  }

  queue = queue.then(() => send(event)).catch(() => undefined);
}

/** Resolves when every capture queued so far has settled. For tests. */
export function flushTelemetry(): Promise<void> {
  return queue;
}

/** Forget the in-memory throttle. For tests. */
export function resetTelemetryMemory(): void {
  recentlySent.clear();
  cooldownUntil = 0;
}
