import type { ReactElement } from 'react';
import { useTelemetrySetting } from '@/hooks/useTelemetrySetting';
import { SETTINGS_STRINGS } from '@/utils/uiStrings';

/**
 * Opt-out for anonymous health reports. Rendered only in builds that can
 * actually report, so the toggle never claims something that is not happening.
 */
export function TelemetrySettingCard(): ReactElement | null {
  const { isAvailable, isEnabled, setEnabled } = useTelemetrySetting();

  if (!isAvailable) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-gray-800">
            {SETTINGS_STRINGS.TELEMETRY_TITLE}
          </p>
          <p className="text-xs text-gray-600">
            {SETTINGS_STRINGS.TELEMETRY_DESCRIPTION}
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(event) => {
              void setEnabled(event.target.checked);
            }}
            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <span>
            {isEnabled ? SETTINGS_STRINGS.ENABLED : SETTINGS_STRINGS.DISABLED}
          </span>
        </label>
      </div>
    </div>
  );
}
