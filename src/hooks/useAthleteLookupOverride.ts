/**
 * The side panel's access to the dev-only athlete lookup override.
 *
 * `offered` is false in every distribution build and on production
 * PlanMyPeak; the panel then renders no field. Saving re-resolves the athlete
 * so the typed id takes effect at once.
 */

import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { ATHLETE_PANEL_QUERY_KEY } from '@/hooks/useAthletePanel';
import {
  isAthleteLookupOverrideOffered,
  setAthleteLookupOverride,
} from '@/services/athleteLookupOverride';
import {
  ATHLETE_LOOKUP_OVERRIDE_AVAILABLE,
  type PlanMyPeakEnvironment,
} from '@/utils/constants';
import type { TrainingPeaksAthleteRoute } from '@/utils/trainingPeaksAthleteRoute';

export interface UseAthleteLookupOverrideResult {
  offered: boolean;
  /** Save the id typed for the tab's athlete; an empty string clears it. */
  save: (athleteId: string) => Promise<void>;
}

export function useAthleteLookupOverride(
  tabAthlete: TrainingPeaksAthleteRoute | null,
  environment: PlanMyPeakEnvironment
): UseAthleteLookupOverrideResult {
  const queryClient = useQueryClient();
  const [offeredFor, setOfferedFor] = useState<PlanMyPeakEnvironment | null>(
    null
  );

  useEffect(() => {
    if (!ATHLETE_LOOKUP_OVERRIDE_AVAILABLE) {
      return;
    }
    let active = true;
    void isAthleteLookupOverrideOffered()
      .then((offered) => {
        if (active) {
          setOfferedFor(offered ? environment : null);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [environment]);

  const tpAthleteId = tabAthlete?.tpAthleteId ?? null;
  const tpEnvironment = tabAthlete?.tpEnvironment ?? null;

  const save = useCallback(
    async (athleteId: string): Promise<void> => {
      if (!ATHLETE_LOOKUP_OVERRIDE_AVAILABLE) {
        return;
      }
      if (tpAthleteId === null || tpEnvironment === null) {
        throw new Error('No athlete is open in this tab');
      }
      await setAthleteLookupOverride({ tpAthleteId, tpEnvironment }, athleteId);
      await queryClient.invalidateQueries({
        queryKey: [ATHLETE_PANEL_QUERY_KEY],
      });
    },
    [queryClient, tpAthleteId, tpEnvironment]
  );

  return {
    offered: ATHLETE_LOOKUP_OVERRIDE_AVAILABLE && offeredFor === environment,
    save,
  };
}
