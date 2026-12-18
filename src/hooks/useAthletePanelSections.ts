import { useCallback, useEffect, useState } from 'react';

import {
  athletePanelSectionVisibility,
  parseHiddenAthletePanelSections,
  type AthletePanelSectionKey,
  type AthletePanelSectionVisibility,
} from '@/utils/athletePanelSections';
import { STORAGE_KEYS } from '@/utils/constants';
import { logger } from '@/utils/logger';

interface AthletePanelSections {
  /** False until the stored choice has been read. */
  isLoaded: boolean;
  /** The coach's choice per section, before parent sections are applied. */
  visibility: AthletePanelSectionVisibility;
  setVisible: (key: AthletePanelSectionKey, visible: boolean) => Promise<void>;
  /** Show or hide several sections in one write (a view's Show/Hide all). */
  setManyVisible: (
    keys: readonly AthletePanelSectionKey[],
    visible: boolean
  ) => Promise<void>;
}

const KEY = STORAGE_KEYS.ATHLETE_PANEL_HIDDEN_SECTIONS;

/**
 * The coach's choice of what the athlete side panel shows. Shared by the
 * Settings card that edits it and the panel that follows it; the panel
 * updates as soon as a box is ticked, without being reopened.
 */
export function useAthletePanelSections(): AthletePanelSections {
  const [hidden, setHidden] = useState<AthletePanelSectionKey[] | null>(null);

  useEffect(() => {
    let cancelled = false;

    chrome.storage.local
      .get([KEY])
      .then((data) => {
        if (!cancelled) {
          setHidden(parseHiddenAthletePanelSections(data[KEY]));
        }
      })
      .catch((error: unknown) => {
        logger.error('Failed to load the athlete panel sections:', error);
        if (!cancelled) {
          setHidden([]);
        }
      });

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ): void => {
      const change = changes[KEY];
      if (areaName === 'local' && change) {
        setHidden(parseHiddenAthletePanelSections(change.newValue));
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const setManyVisible = useCallback(
    async (
      keys: readonly AthletePanelSectionKey[],
      visible: boolean
    ): Promise<void> => {
      // Read-modify-write on the stored value, so two open surfaces cannot
      // overwrite each other's change with a stale copy.
      const stored = await chrome.storage.local.get([KEY]);
      const current = parseHiddenAthletePanelSections(stored[KEY]);
      const next = visible
        ? current.filter((entry) => !keys.includes(entry))
        : parseHiddenAthletePanelSections([...current, ...keys]);
      await chrome.storage.local.set({ [KEY]: next });
      setHidden(next);
    },
    []
  );

  const setVisible = useCallback(
    (key: AthletePanelSectionKey, visible: boolean): Promise<void> =>
      setManyVisible([key], visible),
    [setManyVisible]
  );

  return {
    isLoaded: hidden !== null,
    visibility: athletePanelSectionVisibility(hidden ?? []),
    setVisible,
    setManyVisible,
  };
}
