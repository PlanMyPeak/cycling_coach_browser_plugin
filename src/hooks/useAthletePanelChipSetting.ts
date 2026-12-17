import { useCallback, useEffect, useState } from 'react';

import { isAthletePanelSupported } from '@/services/athletePanelService';
import { STORAGE_KEYS } from '@/utils/constants';
import { logger } from '@/utils/logger';

interface AthletePanelChipSetting {
  /** False when this browser has no side panel: there is nothing to toggle. */
  isAvailable: boolean;
  /** Whether the chip is shown on TrainingPeaks. On unless dismissed. */
  isShown: boolean;
  setShown: (shown: boolean) => Promise<void>;
}

/**
 * The TrainingPeaks chip's on/off setting. The stored value is a boolean
 * ("dismissed") and nothing else; the chip itself reads it.
 */
export function useAthletePanelChipSetting(): AthletePanelChipSetting {
  const [isShown, setIsShown] = useState(true);

  useEffect(() => {
    let cancelled = false;

    chrome.storage.local
      .get([STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED])
      .then((data) => {
        if (!cancelled) {
          setIsShown(data[STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED] !== true);
        }
      })
      .catch((error: unknown) => {
        logger.error('Failed to load the athlete panel chip setting:', error);
      });

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ): void => {
      const change = changes[STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED];
      if (areaName === 'local' && change) {
        setIsShown(change.newValue !== true);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const setShown = useCallback(async (shown: boolean): Promise<void> => {
    await chrome.storage.local.set({
      [STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED]: !shown,
    });
    setIsShown(shown);
  }, []);

  return { isAvailable: isAthletePanelSupported(), isShown, setShown };
}
