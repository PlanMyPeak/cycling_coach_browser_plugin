import type { ReactElement } from 'react';

import { useAthletePanelSections } from '@/hooks/useAthletePanelSections';
import { isAthletePanelSupported } from '@/services/athletePanelService';
import {
  ATHLETE_PANEL_SECTIONS,
  ATHLETE_PANEL_SECTION_LABELS,
  ATHLETE_PANEL_SECTION_PARENT,
} from '@/utils/athletePanelSections';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

/**
 * Lets the coach choose what the athlete side panel shows. A hidden section
 * is not requested from PlanMyPeak either. Hidden in a browser without a
 * side panel.
 */
export function AthletePanelSectionsCard(): ReactElement | null {
  const { isLoaded, visibility, setVisible } = useAthletePanelSections();

  if (!isAthletePanelSupported()) {
    return null;
  }

  return (
    <fieldset
      disabled={!isLoaded}
      className="rounded-lg border border-gray-200 bg-white p-3"
    >
      <legend className="sr-only">
        {ATHLETE_PANEL_STRINGS.SECTIONS_SETTING_TITLE}
      </legend>
      <p className="text-sm font-semibold text-gray-800">
        {ATHLETE_PANEL_STRINGS.SECTIONS_SETTING_TITLE}
      </p>
      <p className="text-xs text-gray-600">
        {ATHLETE_PANEL_STRINGS.SECTIONS_SETTING_DESCRIPTION}
      </p>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
        {ATHLETE_PANEL_SECTIONS.map((key) => {
          const parent = ATHLETE_PANEL_SECTION_PARENT[key];
          const parentHidden = parent !== undefined && !visibility[parent];
          return (
            <li key={key}>
              <label
                className={`inline-flex items-center gap-2 text-xs font-medium ${
                  parentHidden
                    ? 'cursor-not-allowed text-gray-400'
                    : 'cursor-pointer text-gray-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={visibility[key]}
                  disabled={parentHidden}
                  onChange={(event) => {
                    void setVisible(key, event.target.checked);
                  }}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span>{ATHLETE_PANEL_SECTION_LABELS[key]}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
