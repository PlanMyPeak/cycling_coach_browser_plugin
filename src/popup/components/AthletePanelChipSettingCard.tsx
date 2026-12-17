import type { ReactElement } from 'react';

import { useAthletePanelChipSetting } from '@/hooks/useAthletePanelChipSetting';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

/**
 * Turns the TrainingPeaks chip on or off with a switch. This is also how a
 * dismissed chip is brought back. Hidden in a browser without a side panel.
 */
export function AthletePanelChipSettingCard(): ReactElement | null {
  const { isAvailable, isShown, setShown } = useAthletePanelChipSetting();

  if (!isAvailable) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <label className="flex cursor-pointer items-center justify-between gap-4">
        <span>
          <span className="block text-sm font-semibold text-gray-800">
            {ATHLETE_PANEL_STRINGS.CHIP_SETTING_TITLE}
          </span>
          <span className="block text-xs text-gray-600">
            {ATHLETE_PANEL_STRINGS.CHIP_SETTING_DESCRIPTION}
          </span>
        </span>
        <span className="relative inline-flex shrink-0 items-center">
          <input
            type="checkbox"
            checked={isShown}
            onChange={(event) => {
              void setShown(event.target.checked);
            }}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="h-5 w-9 rounded-full bg-gray-300 transition-colors peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 motion-reduce:transition-none"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4 motion-reduce:transition-none"
          />
        </span>
      </label>
    </div>
  );
}
