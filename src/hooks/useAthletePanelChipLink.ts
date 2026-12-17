/**
 * Tells the TrainingPeaks chip that this tab's panel is open, and closes the
 * panel when the chip asks.
 *
 * The panel page holds a port to the chip (`src/content/athletePanelChip.ts`)
 * for as long as it lives. The chip reads "open" from the port being there,
 * which works in every browser, and asks for a close over it; the panel then
 * closes itself. Nothing passes through the service worker, nothing is
 * stored, and the port carries no data in either direction.
 */

import { useEffect } from 'react';

/** Mirrored in the chip, which imports nothing. */
export const PANEL_CHIP_PORT_NAME = 'planmypeak-panel-chip';
export const CLOSE_ATHLETE_PANEL_MESSAGE = 'CLOSE_ATHLETE_PANEL';

export function useAthletePanelChipLink(tabId: number | null): void {
  useEffect(() => {
    if (tabId === null) {
      return;
    }

    let active = true;
    let port: chrome.runtime.Port | null = null;

    const connect = (): void => {
      if (!active || port !== null) {
        return;
      }
      try {
        const opened = chrome.tabs.connect(tabId, {
          name: PANEL_CHIP_PORT_NAME,
        });
        port = opened;
        opened.onMessage.addListener((message: unknown) => {
          const type = (message as { type?: unknown } | null)?.type;
          if (active && type === CLOSE_ATHLETE_PANEL_MESSAGE) {
            window.close();
          }
        });
        opened.onDisconnect.addListener(() => {
          // Read so a tab with no chip is not logged as an unchecked error.
          void chrome.runtime.lastError;
          if (port === opened) {
            port = null;
          }
        });
      } catch {
        port = null;
      }
    };

    // The chip is gone while the tab loads; connect again once it is back.
    const handleUpdated = (
      updatedTabId: number,
      changeInfo: { status?: string }
    ): void => {
      if (updatedTabId === tabId && changeInfo.status === 'complete') {
        connect();
      }
    };
    chrome.tabs.onUpdated.addListener(handleUpdated);
    connect();

    return () => {
      active = false;
      chrome.tabs.onUpdated.removeListener(handleUpdated);
      try {
        port?.disconnect();
      } catch {
        // Already closed.
      }
      port = null;
    };
  }, [tabId]);
}
