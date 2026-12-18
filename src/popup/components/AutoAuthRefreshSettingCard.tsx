import type { ReactElement } from 'react';

import { useAutoAuthRefreshSetting } from '@/hooks/useAutoAuthRefreshSetting';
import { SETTINGS_STRINGS } from '@/utils/uiStrings';

/** Turns the popup's automatic sign-in refresh on or off. */
export function AutoAuthRefreshSettingCard(): ReactElement {
  const { isEnabled, setEnabled } = useAutoAuthRefreshSetting();

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(event) => {
            void setEnabled(event.target.checked);
          }}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        <span>
          <span className="block text-sm font-semibold text-gray-800">
            {SETTINGS_STRINGS.AUTO_AUTH_REFRESH_TITLE}
          </span>
          <span className="block text-xs text-gray-600">
            {SETTINGS_STRINGS.AUTO_AUTH_REFRESH_DESCRIPTION}
          </span>
        </span>
      </label>
    </div>
  );
}
