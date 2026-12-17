/**
 * Which workout the coach has open in a TrainingPeaks tab, kept current.
 *
 * TrainingPeaks opens a workout in a dialog without changing the URL, so the
 * tab's own content script (`src/content/workoutViewWatcher.ts`) works it out
 * and the side panel connects to that tab directly. Nothing passes through
 * the service worker and nothing is stored: the answer lives as long as the
 * port does.
 *
 * Fail closed: no port, a closed port or a malformed message all mean "no
 * workout open", which leaves the panel on the athlete view.
 */

import { useEffect, useState } from 'react';

/** Mirrored in the content script, which imports nothing. */
export const WORKOUT_VIEW_PORT_NAME = 'planmypeak-workout-view';
export const WORKOUT_VIEW_STATE_MESSAGE = 'TP_WORKOUT_VIEW';

export interface TabWorkoutView {
  /** Digits only. Identifiers, not quantities. */
  tpAthleteId: string;
  tpWorkoutId: string;
}

interface WorkoutViewState {
  /** The tab this was read for; a state for another tab is ignored. */
  tabId: number;
  workout: TabWorkoutView | null;
}

function isDigits(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,20}$/.test(value);
}

/** The open workout in a watcher message, or null for anything else. */
export function readWorkoutViewMessage(
  message: unknown
): TabWorkoutView | null {
  const candidate = message as {
    type?: unknown;
    workout?: { athleteId?: unknown; workoutId?: unknown } | null;
  } | null;
  if (
    candidate?.type !== WORKOUT_VIEW_STATE_MESSAGE ||
    !isDigits(candidate.workout?.athleteId) ||
    !isDigits(candidate.workout?.workoutId)
  ) {
    return null;
  }
  return {
    tpAthleteId: candidate.workout.athleteId,
    tpWorkoutId: candidate.workout.workoutId,
  };
}

export function useTabWorkoutView(tabId: number | null): TabWorkoutView | null {
  const [state, setState] = useState<WorkoutViewState | null>(null);

  useEffect(() => {
    if (tabId === null) {
      return;
    }

    let active = true;
    let port: chrome.runtime.Port | null = null;

    const connect = (): void => {
      if (!active || port !== null) {
        return;
      }
      try {
        const opened = chrome.tabs.connect(tabId, {
          name: WORKOUT_VIEW_PORT_NAME,
        });
        port = opened;
        opened.onMessage.addListener((message: unknown) => {
          if (active && port === opened) {
            setState({ tabId, workout: readWorkoutViewMessage(message) });
          }
        });
        opened.onDisconnect.addListener(() => {
          // Read so a tab with no watcher is not logged as an unchecked error.
          void chrome.runtime.lastError;
          if (port === opened) {
            port = null;
            if (active) {
              setState({ tabId, workout: null });
            }
          }
        });
      } catch {
        port = null;
      }
    };

    // The watcher is gone while the tab loads; connect again once it is back.
    const handleUpdated = (
      updatedTabId: number,
      changeInfo: { status?: string }
    ): void => {
      if (updatedTabId === tabId && changeInfo.status === 'complete') {
        connect();
      }
    };
    chrome.tabs.onUpdated.addListener(handleUpdated);
    connect();

    return () => {
      active = false;
      chrome.tabs.onUpdated.removeListener(handleUpdated);
      try {
        port?.disconnect();
      } catch {
        // Already closed.
      }
      port = null;
    };
  }, [tabId]);

  return state !== null && state.tabId === tabId ? state.workout : null;
}
