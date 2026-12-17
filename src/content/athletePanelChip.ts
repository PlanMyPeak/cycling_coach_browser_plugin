/**
 * The TrainingPeaks chip: a small button that opens and closes the PlanMyPeak
 * athlete side panel while the tab may show an athlete: a coach's view of an
 * athlete, or the bare `#calendar` an athlete sees as their own. The chip
 * cannot tell an athlete's own calendar from a coach's, and must not try: on
 * `#calendar` it shows for everyone and the panel decides.
 *
 * Rules — do not weaken these:
 *
 * - **It carries no data.** A fixed label, a dismiss control, nothing else:
 *   no PlanMyPeak data, no athlete name, no athlete id. It never asks the
 *   background for any, and the two messages it sends have no payload.
 * - **It imports nothing**, so the build emits it directly with no module to
 *   fetch at runtime. The route tests below are therefore copies of the rules
 *   in `src/utils/trainingPeaksAthleteRoute.ts` and
 *   `src/utils/trainingPeaksTabAthlete.ts`; a test checks they agree.
 * - **The origin gate is the manifest's.** It is registered for TrainingPeaks
 *   app origins only and carries no second copy of that list.
 * - **It never opens the panel itself.** It reports the click; the background
 *   opens the panel for the sending tab while the gesture is still in effect.
 * - **The panel says it is open, and closes itself.** The panel page of this
 *   tab holds a port to the chip for as long as it is open; that port is how
 *   the chip knows, in every browser. A click then asks the panel to close
 *   over the same port. Only this extension's own pages are served.
 * - **It never affects the page.** One fixed-position element in a closed
 *   shadow root; every failure is swallowed.
 */

// Mirrors STORAGE_KEYS and the message names in athletePanelService.
const SUPPORTED_KEY = 'athlete_panel_supported';
const DISMISSED_KEY = 'athlete_panel_chip_dismissed';
const OPEN_MESSAGE = 'OPEN_ATHLETE_PANEL';
// Mirrored in src/hooks/useAthletePanelChipLink.ts; a test checks they agree.
const PORT_NAME = 'planmypeak-panel-chip';
const CLOSE_MESSAGE = 'CLOSE_ATHLETE_PANEL';

const HOST_ID = 'planmypeak-athlete-panel-chip';
const LABEL = 'PlanMyPeak panel';
const CLOSE_LABEL = 'Close PlanMyPeak panel';
const STALE_LABEL = 'Reload this page to use the PlanMyPeak panel';

/** `{view}/athletes/{digits}` with optional further segments. */
const ATHLETE_FRAGMENT = /^[^/]+\/athletes\/(\d+)(?:\/.*)?$/;
/** An athlete's own calendar. */
const SELF_CALENDAR_FRAGMENT = /^calendar$/;

interface PanelPort {
  name: string;
  sender?: { id?: string; tab?: unknown };
  postMessage: (message: unknown) => void;
  onDisconnect: { addListener: (listener: () => void) => void };
}

const chipState = {
  supported: false,
  dismissed: false,
  stale: false,
};

/** One per open panel page of this tab. */
const panelPorts = new Set<PanelPort>();

let chipHost: HTMLElement | null = null;
let openButton: HTMLButtonElement | null = null;

function askPanelToClose(): void {
  for (const port of [...panelPorts]) {
    try {
      port.postMessage({ type: CLOSE_MESSAGE });
    } catch {
      panelPorts.delete(port);
    }
  }
  render();
}

function showsAthlete(): boolean {
  const fragment = window.location.hash.slice(1);
  return (
    ATHLETE_FRAGMENT.test(fragment) || SELF_CALENDAR_FRAGMENT.test(fragment)
  );
}

function ensureHost(): HTMLElement | null {
  if (chipHost?.isConnected) {
    return chipHost;
  }
  const parent = document.body ?? document.documentElement;
  if (!parent) {
    return null;
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.hidden = true;
  host.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:2147483646;';
  const root = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent =
    ':host([hidden]){display:none}' +
    '.chip{display:flex;align-items:center;font:600 12px/1 system-ui,sans-serif;' +
    'background:#f8b830;color:#10108c;border-radius:999px;' +
    'box-shadow:0 2px 8px rgba(0,0,0,.25);overflow:hidden}' +
    'button{all:unset;cursor:pointer;padding:8px 12px}' +
    'button:hover,button:focus-visible{background:#f0a418}' +
    '.dismiss{padding:8px 10px 8px 6px;opacity:.7}';

  const chip = document.createElement('div');
  chip.className = 'chip';

  const open = document.createElement('button');
  open.type = 'button';
  open.textContent = LABEL;
  open.addEventListener('click', () => {
    if (panelPorts.size > 0) {
      askPanelToClose();
      return;
    }
    try {
      void Promise.resolve(
        chrome.runtime.sendMessage({ type: OPEN_MESSAGE })
      ).catch(() => undefined);
    } catch {
      // The extension was reloaded or updated under this page: this copy of
      // the script can no longer reach it, and only a page reload brings a
      // working one. Say so instead of doing nothing on every click.
      chipState.stale = true;
      render();
    }
  });

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'dismiss';
  dismiss.setAttribute('aria-label', 'Hide this button');
  dismiss.title = 'Hide (turn back on in the extension Settings)';
  dismiss.textContent = '×';
  dismiss.addEventListener('click', () => {
    chipState.dismissed = true;
    render();
    try {
      void Promise.resolve(
        chrome.storage.local.set({ [DISMISSED_KEY]: true })
      ).catch(() => undefined);
    } catch {
      // Hidden for this page either way.
    }
  });

  chip.append(open, dismiss);
  root.append(style, chip);
  parent.appendChild(host);
  // The closed root is kept here only; tests reach it through this property.
  Object.defineProperty(host, 'shadowRoot', { value: root });
  chipHost = host;
  openButton = open;
  return host;
}

function render(): void {
  const visible = chipState.supported && !chipState.dismissed && showsAthlete();

  if (!visible && !chipHost) {
    return;
  }
  const host = ensureHost();
  if (host) {
    host.hidden = !visible;
  }
  if (openButton) {
    openButton.textContent = chipState.stale
      ? STALE_LABEL
      : panelPorts.size > 0
        ? CLOSE_LABEL
        : LABEL;
  }
}

function start(): void {
  window.addEventListener('hashchange', render);
  window.addEventListener('popstate', render);

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') {
        return;
      }
      if (changes[SUPPORTED_KEY]) {
        chipState.supported = changes[SUPPORTED_KEY].newValue === true;
      }
      if (changes[DISMISSED_KEY]) {
        chipState.dismissed = changes[DISMISSED_KEY].newValue === true;
      }
      render();
    });

    chrome.runtime.onConnect?.addListener(((port: PanelPort) => {
      if (
        port.name !== PORT_NAME ||
        port.sender?.id !== chrome.runtime.id ||
        port.sender.tab !== undefined
      ) {
        return;
      }
      panelPorts.add(port);
      port.onDisconnect.addListener(() => {
        panelPorts.delete(port);
        render();
      });
      render();
    }) as never);

    void Promise.resolve(
      chrome.storage.local.get([SUPPORTED_KEY, DISMISSED_KEY])
    )
      .then((stored) => {
        chipState.supported = stored[SUPPORTED_KEY] === true;
        chipState.dismissed = stored[DISMISSED_KEY] === true;
        render();
      })
      .catch(() => undefined);
  } catch {
    // No extension context: the chip stays hidden.
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
  start();
}

export {};
