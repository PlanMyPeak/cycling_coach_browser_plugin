import { useCallback, useEffect, useState } from 'react';
import { TELEMETRY_CONFIG } from '@/config/telemetry';
import { isTelemetryEnabledValue } from '@/services/telemetryService';
import { STORAGE_KEYS } from '@/utils/constants';
import { logger } from '@/utils/logger';

interface TelemetrySetting {
  /** False when this build cannot report at all (no key, dev, local target). */
  isAvailable: boolean;
  isEnabled: boolean;
  setEnabled: (enabled: boolean) => Promise<void>;
}

/**
 * The health-telemetry opt-out. The popup only writes the flag; the
 * background reads it before every capture.
 */
export function useTelemetrySetting(): TelemetrySetting {
  const [isEnabled, setIsEnabled] = useState(true);

  useEffect(() => {
    let cancelled = false;

    chrome.storage.local
      .get([STORAGE_KEYS.TELEMETRY_ENABLED])
      .then((data) => {
        if (!cancelled) {
          setIsEnabled(
            isTelemetryEnabledValue(data[STORAGE_KEYS.TELEMETRY_ENABLED])
          );
        }
      })
      .catch((error: unknown) => {
        logger.error('Failed to load telemetry setting:', error);
      });

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ): void => {
      if (areaName === 'local' && changes[STORAGE_KEYS.TELEMETRY_ENABLED]) {
        setIsEnabled(
          isTelemetryEnabledValue(
            changes[STORAGE_KEYS.TELEMETRY_ENABLED].newValue
          )
        );
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const setEnabled = useCallback(async (enabled: boolean): Promise<void> => {
    await chrome.storage.local.set({
      [STORAGE_KEYS.TELEMETRY_ENABLED]: enabled,
    });
    setIsEnabled(enabled);
  }, []);

  return { isAvailable: TELEMETRY_CONFIG !== null, isEnabled, setEnabled };
}
