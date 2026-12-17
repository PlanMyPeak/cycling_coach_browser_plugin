/**
 * Whether the athlete side panel is open for a tab, read when the popup
 * renders so the toggle's click needs no `await` before `sidePanel.open()`.
 */

import { useEffect, useState } from 'react';

import { isAthletePanelOpenForTab } from '@/services/athletePanelService';

export function useAthletePanelOpen(tabId: number | null): boolean {
  // Keyed by tab, so an answer for another tab never counts.
  const [openTabId, setOpenTabId] = useState<number | null>(null);

  useEffect(() => {
    if (tabId === null) {
      return;
    }

    let active = true;
    void isAthletePanelOpenForTab(tabId).then((open) => {
      if (active) {
        setOpenTabId(open ? tabId : null);
      }
    });

    return () => {
      active = false;
    };
  }, [tabId]);

  return tabId !== null && openTabId === tabId;
}
