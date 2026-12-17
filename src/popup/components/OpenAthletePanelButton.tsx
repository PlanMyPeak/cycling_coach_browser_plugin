import type { ReactElement } from 'react';

import { useActiveTrainingPeaksTab } from '@/hooks/useActiveTrainingPeaksTab';
import { useAthletePanelOpen } from '@/hooks/useAthletePanelOpen';
import {
  closeAthletePanelForTab,
  openAthletePanelForTab,
} from '@/services/athletePanelService';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

/**
 * Popup toggle for the athlete side panel of the active TrainingPeaks tab:
 * opens it, or closes it when it is already open. Rendered only on a
 * TrainingPeaks tab in a browser with a side panel.
 */
export function OpenAthletePanelButton(): ReactElement | null {
  const tabId = useActiveTrainingPeaksTab();
  const isOpen = useAthletePanelOpen(tabId);

  if (tabId === null) {
    return null;
  }

  return (
    <button
      type="button"
      aria-pressed={isOpen}
      onClick={() => {
        // Nothing may be awaited before open(): it needs the click.
        if (isOpen) {
          closeAthletePanelForTab(tabId);
        } else {
          openAthletePanelForTab(tabId);
        }
        window.close();
      }}
      className="mb-3 w-full rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-left text-sm font-medium text-blue-800 hover:bg-blue-100"
    >
      {isOpen ? ATHLETE_PANEL_STRINGS.CLOSE : ATHLETE_PANEL_STRINGS.OPEN}
      <span className="block text-xs font-normal text-blue-700">
        {isOpen
          ? ATHLETE_PANEL_STRINGS.CLOSE_DESCRIPTION
          : ATHLETE_PANEL_STRINGS.OPEN_DESCRIPTION}
      </span>
    </button>
  );
}
