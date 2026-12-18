import type { ReactElement } from 'react';

import { AthletePanelChipSettingCard } from './AthletePanelChipSettingCard';
import { AthletePanelSectionsCard } from './AthletePanelSectionsCard';
import { OpenAthletePanelButton } from './OpenAthletePanelButton';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

export interface AthleteAccountViewProps {
  onOpenSettings: () => void;
}

/**
 * Main screen for a PlanMyPeak athlete account. Imports need a coach
 * account, so the import tabs are replaced by the side panel controls.
 */
export function AthleteAccountView({
  onOpenSettings,
}: AthleteAccountViewProps): ReactElement {
  return (
    <div className="space-y-3">
      <div
        role="status"
        className="truncate rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900"
      >
        {ATHLETE_PANEL_STRINGS.ATHLETE_ACCOUNT_NOTICE}{' '}
        <button
          type="button"
          onClick={onOpenSettings}
          className="font-medium underline hover:text-blue-950"
        >
          Settings
        </button>
      </div>

      <OpenAthletePanelButton />
      <AthletePanelChipSettingCard />
      <AthletePanelSectionsCard />
    </div>
  );
}
