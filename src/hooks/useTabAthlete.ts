/**
 * Which TrainingPeaks athlete a given tab is showing, kept current as the tab
 * navigates.
 *
 * The side panel reads its own tab instead of being told by the background:
 * TrainingPeaks routes are fragment based, a fragment change reaches
 * `tabs.onUpdated` with the new URL, and an extension page may read it. No
 * "current athlete" is held in the service worker, so a worker restart loses
 * nothing.
 */

import { useEffect, useState } from 'react';

import {
  parseTrainingPeaksAthleteRoute,
  type TrainingPeaksAthleteRoute,
} from '@/utils/trainingPeaksAthleteRoute';

export interface UseTabAthleteResult {
  /** Null when the tab shows no athlete, or is not a TrainingPeaks tab. */
  athlete: TrainingPeaksAthleteRoute | null;
  /** True until the tab's URL has been read once. */
  isLoading: boolean;
}

interface TabAthleteState {
  /** The tab this URL was read for; a state for another tab is ignored. */
  tabId: number;
  url: string | null;
}

export function useTabAthlete(tabId: number | null): UseTabAthleteResult {
  const [state, setState] = useState<TabAthleteState | null>(null);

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

  return {
    athlete: parseTrainingPeaksAthleteRoute(state.url),
    isLoading: false,
  };
}
