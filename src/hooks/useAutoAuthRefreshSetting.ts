import { useCallback, useEffect, useState } from 'react';

import {
  isAutoAuthRefreshEnabledValue,
  setAutoAuthRefreshEnabled,
} from '@/services/autoAuthRefreshService';
import { STORAGE_KEYS } from '@/utils/constants';
import { logger } from '@/utils/logger';

interface AutoAuthRefreshSetting {
  isEnabled: boolean;
  setEnabled: (enabled: boolean) => Promise<void>;
}

const KEY = STORAGE_KEYS.AUTH_AUTO_REFRESH;

/** The "Refresh sign-in automatically" setting, live across open surfaces. */
export function useAutoAuthRefreshSetting(): AutoAuthRefreshSetting {
  const [isEnabled, setIsEnabled] = useState(true);

  useEffect(() => {
    let cancelled = false;

    chrome.storage.local
      .get([KEY])
      .then((data) => {
        if (!cancelled) {
          setIsEnabled(isAutoAuthRefreshEnabledValue(data[KEY]));
        }
      })
      .catch((error: unknown) => {
        logger.error('Failed to load the auto sign-in refresh setting:', error);
      });

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ): void => {
      if (areaName === 'local' && changes[KEY]) {
        setIsEnabled(isAutoAuthRefreshEnabledValue(changes[KEY].newValue));
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const setEnabled = useCallback(async (enabled: boolean): Promise<void> => {
    await setAutoAuthRefreshEnabled(enabled);
    setIsEnabled(enabled);
  }, []);

  return { isEnabled, setEnabled };
}
