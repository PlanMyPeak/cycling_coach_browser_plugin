import type { ReactElement } from 'react';

import { useActiveTrainingPeaksTab } from '@/hooks/useActiveTrainingPeaksTab';
import { openAthletePanelForTab } from '@/services/athletePanelService';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

/**
 * Popup entry that opens the athlete side panel for the active TrainingPeaks
 * tab. Rendered only on a TrainingPeaks tab in a browser with a side panel.
 */
export function OpenAthletePanelButton(): ReactElement | null {
  const tabId = useActiveTrainingPeaksTab();

  if (tabId === null) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => {
        // Nothing may be awaited before this call: it needs the click.
        openAthletePanelForTab(tabId);
        window.close();
      }}
      className="mb-3 w-full rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-left text-sm font-medium text-blue-800 hover:bg-blue-100"
    >
      {ATHLETE_PANEL_STRINGS.OPEN}
      <span className="block text-xs font-normal text-blue-700">
        {ATHLETE_PANEL_STRINGS.OPEN_DESCRIPTION}
      </span>
    </button>
  );
}
