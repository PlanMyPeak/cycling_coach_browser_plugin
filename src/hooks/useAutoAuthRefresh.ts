import { useEffect, useRef } from 'react';

import { getProvidersNeedingAutoRefresh } from '@/services/autoAuthRefreshService';
import { logger } from '@/utils/logger';
import type {
  AuthRefreshMode,
  AuthRefreshProvider,
  AuthRefreshResult,
} from '@/types';

type RefreshFn = (mode?: AuthRefreshMode) => Promise<AuthRefreshResult>;

/**
 * Once per popup open: refresh each provider that looks signed out, if the
 * setting is on. Runs the given refreshers in `auto` mode so their status
 * lines show progress; `onRefreshed` runs after a provider's token landed.
 */
export function useAutoAuthRefresh(
  refreshers: Record<AuthRefreshProvider, RefreshFn>,
  onRefreshed: (provider: AuthRefreshProvider) => void
): void {
  const started = useRef(false);
  const latest = useRef({ refreshers, onRefreshed });
  useEffect(() => {
    latest.current = { refreshers, onRefreshed };
  });

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;

    void (async () => {
      try {
        const providers = await getProvidersNeedingAutoRefresh();
        await Promise.all(
          providers.map(async (provider) => {
            const result = await latest.current.refreshers[provider]('auto');
            if (result.outcome === 'refreshed') {
              latest.current.onRefreshed(provider);
            }
          })
        );
      } catch (error) {
        logger.debug('Automatic sign-in refresh failed to start', error);
      }
    })();
  }, []);
}
