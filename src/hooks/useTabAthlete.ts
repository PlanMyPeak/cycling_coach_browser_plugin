/**
 * Which TrainingPeaks athlete a given tab is showing, kept current as the tab
 * navigates. The rule is `resolveTabAthlete`: the coach route needs only the
 * URL; an athlete's own `#calendar` also needs the signed-in accounts
 * confirmed as that athlete (`RESOLVE_PLANMYPEAK_SELF_ACCOUNT`), which is
 * asked only while the tab is at that route.
 *
 * The side panel reads its own tab instead of being told by the background:
 * TrainingPeaks routes are fragment based, a fragment change reaches
 * `tabs.onUpdated` with the new URL, and an extension page may read it. No
 * "current athlete" is held in the service worker, so a worker restart loses
 * nothing.
 */

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  ATHLETE_PANEL_QUERY_KEY,
  PANEL_STALE_MS,
} from '@/hooks/athletePanelQueryKeys';
import type { PlanMyPeakSelfAccount } from '@/schemas/planMyPeakAthlete.schema';
import type { ResolvePlanMyPeakSelfAccountMessage } from '@/types';
import type { ApiResponse } from '@/types/api.types';
import { parseTrainingPeaksAthleteRoute } from '@/utils/trainingPeaksAthleteRoute';
import {
  parseTrainingPeaksSelfCalendar,
  resolveTabAthlete,
  type ConfirmedAthleteAccount,
  type TabAthlete,
} from '@/utils/trainingPeaksTabAthlete';

export const SELF_ACCOUNT_QUERY_KEY = [
  ATHLETE_PANEL_QUERY_KEY,
  'selfAccount',
] as const;

/** The confirmed athlete account, or null for any other answer or failure. */
async function readSelfAccount(): Promise<ConfirmedAthleteAccount | null> {
  const response = await chrome.runtime.sendMessage<
    ResolvePlanMyPeakSelfAccountMessage,
    ApiResponse<PlanMyPeakSelfAccount>
  >({ type: 'RESOLVE_PLANMYPEAK_SELF_ACCOUNT' });
  if (!response?.success || response.data.kind !== 'athlete') {
    return null;
  }
  return {
    ownAthleteId: response.data.tpAthleteId,
    tpEnvironment: response.data.tpEnvironment,
    planMyPeakAthlete: {
      athleteId: response.data.athleteId,
      displayName: response.data.displayName,
    },
  };
}

export interface UseTabAthleteResult {
  /** Null when the tab shows no athlete, or is not a TrainingPeaks tab. */
  athlete: TabAthlete | null;
  /** True until the tab's URL has been read once. */
  isLoading: boolean;
}

interface TabAthleteState {
  /** The tab this URL was read for; a state for another tab is ignored. */
  tabId: number;
  url: string | null;
}

/**
 * @param options.athleteSession PlanMyPeak is signed in as an athlete (no
 *   coach profile): the account is then confirmed on every TrainingPeaks
 *   calendar, and a route needs it (see `resolveTabAthlete`).
 */
export function useTabAthlete(
  tabId: number | null,
  options: { athleteSession?: boolean } = {}
): UseTabAthleteResult {
  const athleteSession = options.athleteSession === true;
  const [state, setState] = useState<TabAthleteState | null>(null);

  const url = state !== null && state.tabId === tabId ? state.url : null;
  const atSelfCalendar = parseTrainingPeaksSelfCalendar(url) !== null;
  const atAthleteRoute = parseTrainingPeaksAthleteRoute(url) !== null;
  // Where the confirmed account decides the answer.
  const needsAccount = atSelfCalendar || (athleteSession && atAthleteRoute);
  const account = useQuery<ConfirmedAthleteAccount | null, Error>({
    queryKey: SELF_ACCOUNT_QUERY_KEY,
    queryFn: readSelfAccount,
    enabled: tabId !== null && needsAccount,
    staleTime: PANEL_STALE_MS,
    retry: false,
  });

  useEffect(() => {
    if (tabId === null) {
      return;
    }

    let active = true;
    // A navigation seen before the first read answers is newer than it.
    let navigated = false;

    const handleUpdated = (
      updatedTabId: number,
      changeInfo: { url?: string }
    ): void => {
      if (updatedTabId !== tabId || changeInfo.url === undefined) {
        return;
      }
      navigated = true;
      setState({ tabId, url: changeInfo.url });
    };
    chrome.tabs.onUpdated.addListener(handleUpdated);

    chrome.tabs
      .get(tabId)
      .then((tab) => tab.url ?? null)
      .catch(() => null)
      .then((url) => {
        if (active && !navigated) {
          setState({ tabId, url });
        }
      });

    return () => {
      active = false;
      chrome.tabs.onUpdated.removeListener(handleUpdated);
    };
  }, [tabId]);

  if (tabId === null) {
    return { athlete: null, isLoading: false };
  }

  // Nothing read yet for this tab: a state left from another tab is not shown.
  if (state === null || state.tabId !== tabId) {
    return { athlete: null, isLoading: true };
  }

  // The account is waited for only where it decides the answer.
  if (needsAccount && account.isPending && account.fetchStatus !== 'idle') {
    return { athlete: null, isLoading: true };
  }

  return {
    athlete: resolveTabAthlete(state.url, account.data ?? null, {
      athleteSession,
    }),
    isLoading: false,
  };
}
