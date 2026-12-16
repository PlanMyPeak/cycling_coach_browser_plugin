import type { ReactElement } from 'react';

import { useAthletePanelChipSetting } from '@/hooks/useAthletePanelChipSetting';
import { ATHLETE_PANEL_STRINGS, SETTINGS_STRINGS } from '@/utils/uiStrings';

/**
 * Turns the TrainingPeaks chip on or off. This is also how a dismissed chip
 * is brought back. Hidden in a browser without a side panel.
 */
export function AthletePanelChipSettingCard(): ReactElement | null {
  const { isAvailable, isShown, setShown } = useAthletePanelChipSetting();

  if (!isAvailable) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-gray-800">
            {ATHLETE_PANEL_STRINGS.CHIP_SETTING_TITLE}
          </p>
          <p className="text-xs text-gray-600">
            {ATHLETE_PANEL_STRINGS.CHIP_SETTING_DESCRIPTION}
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700">
          <input
            type="checkbox"
            checked={isShown}
            onChange={(event) => {
              void setShown(event.target.checked);
            }}
            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <span>
            {isShown ? SETTINGS_STRINGS.ENABLED : SETTINGS_STRINGS.DISABLED}
          </span>
        </label>
      </div>
    </div>
  );
}
