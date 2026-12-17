/**
 * Where the athlete side panel is available and how it is opened.
 *
 * Rules — do not weaken these:
 *
 * - **TrainingPeaks tabs only.** The manifest declares no default panel path,
 *   which would offer the panel on every site. It is enabled per tab, with a
 *   path that carries the tab id, and disabled on every other tab.
 * - **Opened only on a user gesture.** `sidePanel.open()` is called from the
 *   chip click, the popup entry or the keyboard command, and always in the
 *   same tick as the event: nothing is awaited first, or the gesture is lost.
 *   The panel is never opened by navigation.
 * - **The toolbar icon keeps opening the popup.** `setPanelBehavior` is never
 *   called.
 * - **The tab is the sender's.** A message cannot name the tab to open the
 *   panel for.
 * - **No per-tab state here.** Which athlete a tab shows is read by the panel
 *   from its own tab, so a worker restart loses nothing.
 * - **Quiet without support.** On a browser with no `chrome.sidePanel` every
 *   function is a no-op and the stored support flag is false, which keeps the
 *   chip and the popup entry hidden.
 */

import {
  STORAGE_KEYS,
  originFromUrl,
  trainingPeaksEnvironmentForAppOrigin,
} from '@/utils/constants';
import { logger } from '@/utils/logger';

/** The built panel page, relative to the extension root. */
export const ATHLETE_PANEL_PAGE = 'src/sidepanel/index.html';

/** The `commands` entry in the manifest. */
export const ATHLETE_PANEL_COMMAND = 'open-athlete-panel';

/** Sent by the chip; carries nothing. Handled ahead of the async router. */
export const OPEN_ATHLETE_PANEL_MESSAGE = 'OPEN_ATHLETE_PANEL';

interface SidePanelApi {
  setOptions: (options: {
    tabId: number;
    path?: string;
    enabled: boolean;
  }) => Promise<void>;
  open: (options: { tabId: number }) => Promise<void>;
  /** Newer browsers only. */
  close?: (options: { tabId: number }) => Promise<void>;
}

function sidePanelApi(): SidePanelApi | null {
  const api = (globalThis.chrome as { sidePanel?: SidePanelApi } | undefined)
    ?.sidePanel;
  return api && typeof api.setOptions === 'function' ? api : null;
}

export function isAthletePanelSupported(): boolean {
  return sidePanelApi() !== null;
}

export function isTrainingPeaksAppUrl(url: string | null | undefined): boolean {
  return trainingPeaksEnvironmentForAppOrigin(originFromUrl(url)) !== null;
}

/**
 * Whether the panel is offered on a tab.
 *
 * TrainingPeaks tabs only.
 */
export function isAthletePanelTabUrl(url: string | null | undefined): boolean {
  return isTrainingPeaksAppUrl(url);
}

function swallow(action: string, promise: Promise<unknown>): void {
  promise.catch((error: unknown) => {
    logger.debug(`Athlete panel: ${action} failed`, error);
  });
}

/** The panel page URL for a tab; the page reads its tab from it. */
function athletePanelPath(tabId: number): string {
  return `${ATHLETE_PANEL_PAGE}?tabId=${tabId}`;
}

/** Enable the panel for a TrainingPeaks tab, disable it for any other. */
export function configureAthletePanelForTab(
  tabId: number,
  url: string | null | undefined
): void {
  const api = sidePanelApi();
  if (!api) {
    return;
  }

  swallow(
    'setOptions',
    isAthletePanelTabUrl(url)
      ? api.setOptions({
          tabId,
          path: athletePanelPath(tabId),
          enabled: true,
        })
      : api.setOptions({ tabId, enabled: false })
  );
}

/**
 * Open the panel for a tab. Synchronous up to the `open()` call: callers
 * invoke it directly from the event that carries the user gesture.
 */
export function openAthletePanelForTab(tabId: number): void {
  const api = sidePanelApi();
  if (!api) {
    return;
  }

  try {
    swallow('open', api.open({ tabId }));
  } catch (error) {
    logger.debug('Athlete panel: open threw', error);
  }
}

/**
 * Whether the panel page is open for a tab. Read from the extension's own
 * open contexts, which carry the tab id in the page URL; nothing is stored.
 * False when it cannot be told.
 */
export async function isAthletePanelOpenForTab(
  tabId: number
): Promise<boolean> {
  const getContexts = (
    globalThis.chrome?.runtime as
      | { getContexts?: typeof chrome.runtime.getContexts }
      | undefined
  )?.getContexts;
  if (!sidePanelApi() || typeof getContexts !== 'function') {
    return false;
  }

  try {
    const contexts = await getContexts({ contextTypes: ['SIDE_PANEL'] });
    return contexts.some((context) => {
      if (!context.documentUrl) {
        return false;
      }
      try {
        const url = new URL(context.documentUrl);
        return url.searchParams.get('tabId') === String(tabId);
      } catch {
        return false;
      }
    });
  } catch (error) {
    logger.debug('Athlete panel: could not read open contexts', error);
    return false;
  }
}

/**
 * Close the panel for a tab. Uses `sidePanel.close()` where the browser has
 * it; elsewhere disabling the panel for the tab closes it, and it is enabled
 * again at once so the chip and popup can reopen it.
 */
export function closeAthletePanelForTab(tabId: number): void {
  const api = sidePanelApi();
  if (!api) {
    return;
  }

  if (typeof api.close === 'function') {
    swallow('close', api.close({ tabId }));
    return;
  }

  swallow(
    'close',
    api
      .setOptions({ tabId, enabled: false })
      .then(() =>
        api.setOptions({ tabId, path: athletePanelPath(tabId), enabled: true })
      )
  );
}

/**
 * Handle the chip's OPEN_ATHLETE_PANEL in the same tick as the listener.
 *
 * Returns true when the message was this one (opened or deliberately
 * ignored), so the caller does not pass it to the async router. Accepted only
 * from a tab on a TrainingPeaks app origin; the tab is the sender's own.
 */
export function openAthletePanelFromMessage(
  message: unknown,
  sender: chrome.runtime.MessageSender
): boolean {
  const type = (message as { type?: unknown } | undefined)?.type;
  if (type !== OPEN_ATHLETE_PANEL_MESSAGE) {
    return false;
  }

  const tabId = sender.tab?.id;
  const tabOrigin = originFromUrl(sender.tab?.url);
  const senderOrigin = sender.origin ?? tabOrigin;
  if (
    tabId === undefined ||
    senderOrigin !== tabOrigin ||
    trainingPeaksEnvironmentForAppOrigin(tabOrigin) === null
  ) {
    logger.warn('Ignored OPEN_ATHLETE_PANEL from a non-TrainingPeaks sender');
    return true;
  }

  openAthletePanelForTab(tabId);
  return true;
}

/** Keyboard command: open the panel for the active tab if it is TrainingPeaks. */
export function handleAthletePanelCommand(
  command: string,
  tab?: chrome.tabs.Tab
): void {
  if (command !== ATHLETE_PANEL_COMMAND || tab?.id === undefined) {
    return;
  }
  if (!isTrainingPeaksAppUrl(tab.url)) {
    return;
  }
  openAthletePanelForTab(tab.id);
}

/**
 * Register panel availability. Called once per service-worker start, which
 * also covers install, update and browser start.
 */
export async function registerAthletePanel(): Promise<void> {
  const api = sidePanelApi();

  // The chip is a content script and cannot see `chrome.sidePanel`; it reads
  // this flag instead.
  try {
    await chrome.storage.local.set({
      [STORAGE_KEYS.ATHLETE_PANEL_SUPPORTED]: api !== null,
    });
  } catch (error) {
    logger.debug('Athlete panel: could not record support', error);
  }

  if (!api) {
    return;
  }

  // Only a real page load reconfigures the tab. A fragment change stays on
  // the same origin, and re-setting the options then would disturb an open
  // panel for nothing.
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'loading') {
      configureAthletePanelForTab(tabId, changeInfo.url ?? tab.url);
    }
  });

  const commands = (
    chrome as {
      commands?: {
        onCommand?: { addListener: (listener: unknown) => void };
      };
    }
  ).commands;
  commands?.onCommand?.addListener(handleAthletePanelCommand);

  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id !== undefined) {
        configureAthletePanelForTab(tab.id, tab.url);
      }
    }
  } catch (error) {
    logger.debug('Athlete panel: startup sweep failed', error);
  }
}
