import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/services/telemetryService', () => ({
  captureTelemetry: vi.fn(),
}));

import { handleMessage } from '@/background/messageHandler';
import { captureTelemetry } from '@/services/telemetryService';
import { SITE_CONTROL_REQUEST_TYPES } from '@/types/siteControl.types';
import { STORAGE_KEYS } from '@/utils/constants';

const popupSender = { id: 'test-extension' } as chrome.runtime.MessageSender;
const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('messageHandler health telemetry', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('VALIDATE_MY_PEAK_TOKEN', () => {
    beforeEach(async () => {
      await chrome.storage.local.set({
        [STORAGE_KEYS.MYPEAK_AUTH_TOKEN]: 'stored-token',
      });
    });

    it('should report a rejected validation with only the status', async () => {
      fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'nope' }));

      await handleMessage({ type: 'VALIDATE_MY_PEAK_TOKEN' }, popupSender);

      expect(captureTelemetry).toHaveBeenCalledWith({
        name: 'extension_auth_validation',
        provider: 'planmypeak',
        outcome: 'rejected',
        httpStatus: 401,
      });
    });

    it('should report a contract change as a validation error', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, 'not an object'));

      await handleMessage({ type: 'VALIDATE_MY_PEAK_TOKEN' }, popupSender);

      expect(captureTelemetry).toHaveBeenCalledWith({
        name: 'extension_auth_validation',
        provider: 'planmypeak',
        outcome: 'error',
        failureCode: 'validation_failed',
      });
    });

    it('should report nothing for an athlete session, which is normal use', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, { roles: ['athlete'], coach: null })
      );

      await handleMessage({ type: 'VALIDATE_MY_PEAK_TOKEN' }, popupSender);

      expect(captureTelemetry).not.toHaveBeenCalled();
    });

    it('should report nothing when there is no token to validate', async () => {
      await chrome.storage.local.remove(STORAGE_KEYS.MYPEAK_AUTH_TOKEN);

      await handleMessage({ type: 'VALIDATE_MY_PEAK_TOKEN' }, popupSender);

      expect(captureTelemetry).not.toHaveBeenCalled();
    });
  });

  describe('VALIDATE_TOKEN', () => {
    beforeEach(async () => {
      await chrome.storage.local.set({ auth_token: 'tp-token' });
    });

    it('should report a valid TrainingPeaks token', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, { user: { userId: 1 } }));

      await handleMessage({ type: 'VALIDATE_TOKEN' }, popupSender);

      expect(captureTelemetry).toHaveBeenCalledWith({
        name: 'extension_auth_validation',
        provider: 'trainingpeaks',
        outcome: 'valid',
      });
    });

    it('should report a network failure as an error', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await handleMessage({ type: 'VALIDATE_TOKEN' }, popupSender);

      expect(captureTelemetry).toHaveBeenCalledWith({
        name: 'extension_auth_validation',
        provider: 'trainingpeaks',
        outcome: 'error',
        failureCode: 'network_request_failed',
      });
    });
  });

  describe('REPORT_UI_ERROR', () => {
    it('should report a popup crash with no detail', async () => {
      const response = await handleMessage(
        { type: 'REPORT_UI_ERROR', surface: 'popup' },
        popupSender
      );

      expect(response).toEqual({ success: true });
      expect(captureTelemetry).toHaveBeenCalledWith({
        name: 'extension_ui_error',
        surface: 'popup',
      });
    });

    it('should report a side panel crash with the surface only', async () => {
      const response = await handleMessage(
        {
          type: 'REPORT_UI_ERROR',
          surface: 'side-panel',
          // Anything beyond the surface must be dropped, never forwarded.
          detail: 'Example Athlete',
        } as never,
        popupSender
      );

      expect(response).toEqual({ success: true });
      expect(captureTelemetry).toHaveBeenCalledTimes(1);
      expect(captureTelemetry).toHaveBeenCalledWith({
        name: 'extension_ui_error',
        surface: 'side-panel',
      });
    });

    it.each(['overlay', 'Example Athlete', '', undefined, 7])(
      'should ignore the unknown surface %j',
      async (surface) => {
        const response = await handleMessage(
          { type: 'REPORT_UI_ERROR', surface } as never,
          popupSender
        );

        expect(response).toEqual({ success: true });
        expect(captureTelemetry).not.toHaveBeenCalled();
      }
    );

    it('should not be reachable from a page through site control', () => {
      expect(SITE_CONTROL_REQUEST_TYPES).not.toContain('REPORT_UI_ERROR');
    });
  });
});
