/**
 * The selected PlanMyPeak environment's web app URL, or null until known.
 * Resolved through the config service, so no host is spelled in a component.
 */

import { useEffect, useState } from 'react';

import { getPlanMyPeakAppUrl } from '@/services/planMyPeakConfigService';
import type { PlanMyPeakEnvironment } from '@/utils/constants';

export function usePlanMyPeakAppUrl(
  environment: PlanMyPeakEnvironment
): string | null {
  const [resolved, setResolved] = useState<{
    environment: PlanMyPeakEnvironment;
    url: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void getPlanMyPeakAppUrl()
      .then((url) => {
        if (active) {
          setResolved({ environment, url });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [environment]);

  // Never return the URL of a previously selected environment.
  return resolved?.environment === environment ? resolved.url : null;
}
