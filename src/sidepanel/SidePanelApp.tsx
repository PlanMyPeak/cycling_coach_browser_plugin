import type { ReactElement } from 'react';

import { useAthletePanelChipLink } from '@/hooks/useAthletePanelChipLink';
import { ErrorBoundary } from '@/popup/components/ErrorBoundary';
import { AthletePanel } from '@/sidepanel/AthletePanel';
import { readPanelTabId } from '@/sidepanel/panelTabId';

interface SidePanelAppProps {
  search: string;
}

export function SidePanelApp({ search }: SidePanelAppProps): ReactElement {
  const tabId = readPanelTabId(search);
  useAthletePanelChipLink(tabId);

  return (
    <ErrorBoundary surface="side-panel">
      <AthletePanel tabId={tabId} />
    </ErrorBoundary>
  );
}
