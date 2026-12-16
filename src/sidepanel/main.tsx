import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';

import { SidePanelApp } from '@/sidepanel/SidePanelApp';
import { createSidePanelQueryClient } from '@/sidepanel/queryClient';
import '@/styles/globals.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={createSidePanelQueryClient()}>
      <SidePanelApp search={window.location.search} />
    </QueryClientProvider>
  </StrictMode>
);
