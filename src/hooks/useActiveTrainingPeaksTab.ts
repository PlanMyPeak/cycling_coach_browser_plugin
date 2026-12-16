/**
 * The id of the active tab when it is a TrainingPeaks tab and this browser
 * has a side panel; otherwise null.
 *
 * Resolved when the popup renders, so the click that opens the panel already
 * knows the tab and needs no `await` before `sidePanel.open()`.
 */

import { useEffect, useState } from 'react';

import {
  isAthletePanelSupported,
  isTrainingPeaksAppUrl,
} from '@/services/athletePanelService';

export function useActiveTrainingPeaksTab(): number | null {
  const [tabId, setTabId] = useState<number | null>(null);

  useEffect(() => {
    if (!isAthletePanelSupported()) {
      return;
    }

    let active = true;
    chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => {
        if (active && tab?.id !== undefined && isTrainingPeaksAppUrl(tab.url)) {
          setTabId(tab.id);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  return tabId;
}
