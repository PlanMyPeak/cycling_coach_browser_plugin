import { QueryClient } from '@tanstack/react-query';

import { QUERY_CLIENT_DEFAULT_OPTIONS } from '@/config/queryClient';

/**
 * The side panel's own QueryClient: the popup's defaults, in memory only.
 * Nothing it holds is persisted, so closing the panel or restarting the
 * browser leaves no athlete data behind.
 */
export function createSidePanelQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: QUERY_CLIENT_DEFAULT_OPTIONS });
}
