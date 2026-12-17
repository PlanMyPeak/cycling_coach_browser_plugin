import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const configHolder = vi.hoisted(() => ({
  value: { key: 'phc_test', host: 'https://us.i.posthog.com' } as {
    key: string;
    host: string;
  } | null,
}));

vi.mock('@/config/telemetry', () => ({
  get TELEMETRY_CONFIG() {
    return configHolder.value;
  },
}));

import {
  TELEMETRY_FAILURE_COOLDOWN_MS,
  TELEMETRY_THROTTLE_MS,
  buildTelemetryProperties,
  captureTelemetry,
  flushTelemetry,
  resetTelemetryMemory,
} from '@/services/telemetryService';
import { STORAGE_KEYS } from '@/utils/constants';

interface CapturedBody {
  api_key: string;
  event: string;
  distinct_id: string;
  timestamp: string;
  properties: Record<string, unknown>;
}

const fetchMock = vi.fn();

function sentBodies(): CapturedBody[] {
  return fetchMock.mock.calls.map(
    ([, init]) =>
      JSON.parse((init as RequestInit).body as string) as CapturedBody
  );
}

describe('telemetryService', () => {
  beforeEach(() => {
    configHolder.value = { key: 'phc_test', host: 'https://us.i.posthog.com' };
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    resetTelemetryMemory();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe('captureTelemetry', () => {
    it('should post the event to the capture endpoint with an anonymous id', async () => {
      captureTelemetry({
        name: 'extension_upload_finished',
        destination: 'planmypeak',
        source: 'library',
        outcome: 'partial',
        total: 5,
        failed: 2,
        failureCode: 'network_request_failed',
      });
      await flushTelemetry();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://us.i.posthog.com/i/v0/e/');
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('omit');

      const [body] = sentBodies();
      expect(body.api_key).toBe('phc_test');
      expect(body.event).toBe('extension_upload_finished');
      expect(body.distinct_id).toMatch(/^[0-9a-f-]{36}$/);
      expect(body.properties).toEqual({
        destination: 'planmypeak',
        source: 'library',
        outcome: 'partial',
        total: 5,
        failed: 2,
        failure_code: 'network_request_failed',
        extension_version: '1.0.0',
        $lib: 'planmypeak-importer',
        $process_person_profile: false,
        $geoip_disable: true,
      });
    });

    it('should reuse one install id across events', async () => {
      captureTelemetry({
        name: 'extension_plan_import_start',
        outcome: 'started',
      });
      captureTelemetry({
        name: 'extension_plan_import_start',
        outcome: 'started',
      });
      await flushTelemetry();

      const [first, second] = sentBodies();
      expect(first.distinct_id).toBe(second.distinct_id);
    });

    it('should send a failed panel read with only its kind, code and status', async () => {
      captureTelemetry({
        name: 'extension_athlete_panel_read_failed',
        operation: 'training_load',
        failureCode: 'operation_failed',
        httpStatus: 500,
      });
      await flushTelemetry();

      const [body] = sentBodies();
      expect(body.event).toBe('extension_athlete_panel_read_failed');
      const { operation, failure_code, http_status } = body.properties;
      expect({ operation, failure_code, http_status }).toEqual({
        operation: 'training_load',
        failure_code: 'operation_failed',
        http_status: 500,
      });
    });

    it('should throttle a repeated failed panel read to one per day', async () => {
      const event = {
        name: 'extension_athlete_panel_read_failed',
        operation: 'lookup',
        failureCode: 'validation_failed',
      } as const;

      captureTelemetry(event);
      await flushTelemetry();
      captureTelemetry(event);
      await flushTelemetry();
      captureTelemetry({ ...event, operation: 'week' });
      await flushTelemetry();

      expect(sentBodies().map((body) => body.properties.operation)).toEqual([
        'lookup',
        'week',
      ]);
    });

    it('should send nothing when the build has no telemetry config', async () => {
      configHolder.value = null;

      captureTelemetry({ name: 'extension_active' });
      await flushTelemetry();

      expect(fetchMock).not.toHaveBeenCalled();
      expect(chrome.storage.local.get).not.toHaveBeenCalled();
    });

    it('should send nothing and mint no id when the user opted out', async () => {
      await chrome.storage.local.set({
        [STORAGE_KEYS.TELEMETRY_ENABLED]: false,
      });

      captureTelemetry({ name: 'extension_active' });
      await flushTelemetry();

      expect(fetchMock).not.toHaveBeenCalled();
      const stored = await chrome.storage.local.get([
        STORAGE_KEYS.TELEMETRY_INSTALL_ID,
      ]);
      expect(stored[STORAGE_KEYS.TELEMETRY_INSTALL_ID]).toBeUndefined();
    });

    it('should send a repeating signal once per day per distinct outcome', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

      const rejected = {
        name: 'extension_auth_validation',
        provider: 'planmypeak',
        outcome: 'rejected',
        httpStatus: 401,
      } as const;

      captureTelemetry(rejected);
      captureTelemetry(rejected);
      captureTelemetry({
        ...rejected,
        outcome: 'valid',
        httpStatus: undefined,
      });
      await flushTelemetry();
      expect(fetchMock).toHaveBeenCalledTimes(2);

      vi.setSystemTime(Date.now() + TELEMETRY_THROTTLE_MS + 1);
      captureTelemetry(rejected);
      await flushTelemetry();
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('should honour the stored throttle after a worker restart', async () => {
      captureTelemetry({ name: 'extension_active' });
      await flushTelemetry();
      resetTelemetryMemory();

      captureTelemetry({ name: 'extension_active' });
      await flushTelemetry();

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should back off after a failed send, then retry the undelivered signal', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      fetchMock.mockRejectedValueOnce(new Error('offline'));

      captureTelemetry({ name: 'extension_active' });
      captureTelemetry({ name: 'extension_active' });
      captureTelemetry({
        name: 'extension_plan_import_start',
        outcome: 'started',
      });
      await flushTelemetry();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      vi.setSystemTime(Date.now() + TELEMETRY_FAILURE_COOLDOWN_MS + 1);
      captureTelemetry({ name: 'extension_active' });
      await flushTelemetry();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should back off when the endpoint answers with an error status', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false });

      captureTelemetry({ name: 'extension_active' });
      captureTelemetry({ name: 'extension_active' });
      await flushTelemetry();

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should bound every send with an abort signal', async () => {
      captureTelemetry({ name: 'extension_active' });
      await flushTelemetry();

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it('should never throw to the caller when sending fails', async () => {
      fetchMock.mockRejectedValue(new Error('offline'));

      expect(() =>
        captureTelemetry({ name: 'extension_ui_error', surface: 'popup' })
      ).not.toThrow();
      await expect(flushTelemetry()).resolves.toBeUndefined();
    });

    it('should not throttle upload outcomes', async () => {
      const upload = {
        name: 'extension_upload_finished',
        destination: 'intervals',
        source: 'plan',
        outcome: 'completed',
        total: 3,
        failed: 0,
      } as const;

      captureTelemetry(upload);
      captureTelemetry(upload);
      await flushTelemetry();

      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('buildTelemetryProperties', () => {
    it('should drop an http status outside the valid range', () => {
      expect(
        buildTelemetryProperties({
          name: 'extension_auth_validation',
          provider: 'trainingpeaks',
          outcome: 'rejected',
          httpStatus: 99999,
        })
      ).toEqual({ provider: 'trainingpeaks', outcome: 'rejected' });
    });

    it('should clamp counts to non-negative integers', () => {
      expect(
        buildTelemetryProperties({
          name: 'extension_upload_finished',
          destination: 'planmypeak',
          source: 'captured',
          outcome: 'failed',
          total: 2.9,
          failed: -1,
        })
      ).toMatchObject({ total: 2, failed: 0 });
    });

    it('should only ever emit string, number or boolean values', () => {
      const properties = buildTelemetryProperties({
        name: 'extension_api_request_failed',
        provider: 'trainingpeaks',
        operation: 'trainingpeaks_libraries',
        failureCode: 'validation_failed',
        httpStatus: 200,
      });

      expect(properties).toEqual({
        provider: 'trainingpeaks',
        operation: 'trainingpeaks_libraries',
        failure_code: 'validation_failed',
        http_status: 200,
      });
    });
  });
});
