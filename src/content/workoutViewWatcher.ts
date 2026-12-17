/**
 * Which workout the coach has open on the TrainingPeaks calendar.
 *
 * TrainingPeaks opens a workout in a dialog without changing the URL, so the
 * side panel cannot learn it from the tab. Two signals are combined here:
 *
 * - **The page asks for one workout.** The main-world interceptor reports the
 *   athlete id and workout id of `GET …/athletes/{id}/workouts/{id}`.
 * - **The dialog is on screen.** TrainingPeaks renders it inside
 *   `.quickViewContainer`, which is empty while nothing is open. Closing it
 *   sends no request, so this is the only sign that it closed.
 *
 * Rules — do not weaken these:
 *
 * - **A workout is open only while both agree.** A request with no dialog is
 *   a background read; a dialog with no fresh request is an unknown workout.
 *   Either way nothing is reported: the panel showing no activity costs
 *   little, the panel showing the wrong one is the failure to avoid.
 * - **Ids only, outward only.** Two TrainingPeaks ids go to the side panel.
 *   Nothing from PlanMyPeak comes into this page, nothing is stored, and the
 *   background is not involved: the panel connects to this tab directly.
 * - **Extension pages only.** A port is served only when it was opened by
 *   this extension from a page that is not a tab's content.
 * - **It imports nothing**, so the build emits it directly with no module to
 *   fetch at runtime.
 * - **It never affects the page.** It reads the DOM and adds nothing to it;
 *   every failure is swallowed.
 */

// Mirrored in src/hooks/useTabWorkoutView.ts; a test checks the two agree.
const PORT_NAME = 'planmypeak-workout-view';
const STATE_MESSAGE = 'TP_WORKOUT_VIEW';

const MAIN_WORLD_SOURCE = 'trainingpeaks-extension-main';
const VIEWED_MESSAGE = 'TP_WORKOUT_VIEWED';

/** Where TrainingPeaks renders the workout dialog; empty while closed. */
const CONTAINER_SELECTOR = '.quickViewContainer';
/** The dialog itself, for a layout where the container is not found. */
const DIALOG_ID = 'workOutQuickView';

/**
 * How long before the dialog appears its request may have been sent. The
 * request and the dialog arrive together; anything older is another read.
 */
const PAIR_WINDOW_MS = 3000;
/** How often the container is searched for while the page has none. */
const CONTAINER_SEARCH_MS = 500;

interface OpenWorkout {
  athleteId: string;
  workoutId: string;
}

interface StatePort {
  name: string;
  sender?: { id?: string; tab?: unknown };
  postMessage: (message: unknown) => void;
  onDisconnect: { addListener: (listener: () => void) => void };
}

const ports = new Set<StatePort>();
let lastViewed: (OpenWorkout & { at: number }) | null = null;
let dialogOpen = false;
let current: OpenWorkout | null = null;

let container: Element | null = null;
let lastContainerSearch = Number.NEGATIVE_INFINITY;

function send(port: StatePort): void {
  try {
    port.postMessage({ type: STATE_MESSAGE, workout: current });
  } catch {
    ports.delete(port);
  }
}

function setCurrent(next: OpenWorkout | null): void {
  if (
    current?.athleteId === next?.athleteId &&
    current?.workoutId === next?.workoutId
  ) {
    return;
  }
  current = next;
  for (const port of [...ports]) {
    send(port);
  }
}

function isDialogOpen(): boolean {
  if (!container?.isConnected) {
    container = null;
    const now = Date.now();
    if (now - lastContainerSearch >= CONTAINER_SEARCH_MS) {
      lastContainerSearch = now;
      container = document.querySelector(CONTAINER_SELECTOR);
    }
  }
  return container
    ? container.childElementCount > 0
    : document.getElementById(DIALOG_ID) !== null;
}

function checkDialog(): void {
  const open = isDialogOpen();
  if (open === dialogOpen) {
    return;
  }
  dialogOpen = open;

  if (!open) {
    lastViewed = null;
    setCurrent(null);
    return;
  }
  const fresh =
    lastViewed !== null && Date.now() - lastViewed.at <= PAIR_WINDOW_MS;
  setCurrent(
    fresh && lastViewed
      ? { athleteId: lastViewed.athleteId, workoutId: lastViewed.workoutId }
      : null
  );
}

function isDigits(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,20}$/.test(value);
}

function handlePageMessage(event: MessageEvent): void {
  if (event.source !== window) {
    return;
  }
  const data = event.data as {
    source?: unknown;
    type?: unknown;
    athleteId?: unknown;
    workoutId?: unknown;
  } | null;
  if (
    data?.source !== MAIN_WORLD_SOURCE ||
    data.type !== VIEWED_MESSAGE ||
    !isDigits(data.athleteId) ||
    !isDigits(data.workoutId)
  ) {
    return;
  }

  const viewed = { athleteId: data.athleteId, workoutId: data.workoutId };
  lastViewed = { ...viewed, at: Date.now() };
  // With the dialog up this is the workout it shows: the first one, or the
  // next one reached with the dialog's own arrows.
  checkDialog();
  if (dialogOpen) {
    setCurrent(viewed);
  }
}

function handleConnect(port: StatePort): void {
  if (
    port.name !== PORT_NAME ||
    port.sender?.id !== chrome.runtime.id ||
    port.sender.tab !== undefined
  ) {
    return;
  }
  ports.add(port);
  port.onDisconnect.addListener(() => {
    ports.delete(port);
  });
  checkDialog();
  send(port);
}

function start(): void {
  try {
    window.addEventListener('message', handlePageMessage);
    chrome.runtime.onConnect.addListener(handleConnect as never);

    const observe = (): void => {
      new MutationObserver(() => {
        try {
          checkDialog();
        } catch {
          // Never surfaces in the page.
        }
      }).observe(document.documentElement, { childList: true, subtree: true });
      checkDialog();
    };
    if (document.documentElement) {
      observe();
    } else {
      document.addEventListener('DOMContentLoaded', observe, { once: true });
    }
  } catch {
    // No extension context: nothing is reported.
  }
}

start();

export {};
