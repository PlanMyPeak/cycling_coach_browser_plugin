import type { ReactElement } from 'react';

import { ErrorBoundary } from '@/popup/components/ErrorBoundary';
import { AthletePanel } from '@/sidepanel/AthletePanel';
import { readPanelTabId } from '@/sidepanel/panelTabId';

interface SidePanelAppProps {
  search: string;
}

export function SidePanelApp({ search }: SidePanelAppProps): ReactElement {
  return (
    <ErrorBoundary surface="side-panel">
      <AthletePanel tabId={readPanelTabId(search)} />
    </ErrorBoundary>
  );
}
