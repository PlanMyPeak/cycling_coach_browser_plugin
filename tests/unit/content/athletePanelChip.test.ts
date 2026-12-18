/**
 * The TrainingPeaks chip: a fixed-label button that proposes the side panel
 * and carries no PlanMyPeak data, no athlete name and no athlete id.
 *
 * @vitest-environment-options { "url": "https://app.trainingpeaks.com/" }
 */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@/utils/constants';
import {
  CLOSE_ATHLETE_PANEL_MESSAGE,
  PANEL_CHIP_PORT_NAME,
} from '@/hooks/useAthletePanelChipLink';
import { OPEN_ATHLETE_PANEL_MESSAGE } from '@/services/athletePanelService';
import { parseTrainingPeaksAthleteRoute } from '@/utils/trainingPeaksAthleteRoute';
import { parseTrainingPeaksSelfCalendar } from '@/utils/trainingPeaksTabAthlete';

const HOST_ID = 'planmypeak-athlete-panel-chip';
const SOURCE = readFileSync('src/content/athletePanelChip.ts', 'utf8');

type StorageListener = (
  changes: Record<string, { newValue?: unknown }>,
  area: string
) => void;

function host(): HTMLElement | null {
  return document.getElementById(HOST_ID);
}

function shadow(): ShadowRoot {
  const root = host()?.shadowRoot;
  if (!root) throw new Error('chip has no shadow root');
  return root;
}

function isShown(): boolean {
  const element = host();
  return element !== null && !element.hidden;
}

async function navigate(fragment: string): Promise<void> {
  window.location.hash = fragment;
  window.dispatchEvent(new Event('hashchange'));
  await Promise.resolve();
}

async function loadChip(stored: Record<string, unknown>): Promise<void> {
  await chrome.storage.local.set(stored);
  vi.resetModules();
  await import('@/content/athletePanelChip');
  await vi.waitFor(() => expect(chrome.storage.local.get).toHaveBeenCalled());
  await Promise.resolve();
}

function storageListener(): StorageListener {
  const calls = vi.mocked(chrome.storage.onChanged.addListener).mock.calls;
  return calls[calls.length - 1][0] as unknown as StorageListener;
}

const EXTENSION_ID = 'chip-test-extension';

const SUPPORTED = { [STORAGE_KEYS.ATHLETE_PANEL_SUPPORTED]: true };

describe('athlete panel chip', () => {
  // Each test loads a fresh copy of the script. The window listeners of the
  // previous copy are removed, or it would keep drawing its own chip.
  const windowListeners: Array<[string, EventListener]> = [];

  beforeEach(() => {
    window.location.hash = '#calendar/athletes/4100001';
    (chrome.runtime as unknown as Record<string, unknown>).id = EXTENSION_ID;
    (chrome.runtime as unknown as Record<string, unknown>).onConnect = {
      addListener: vi.fn(),
    };
    const add = window.addEventListener.bind(window);
    vi.spyOn(window, 'addEventListener').mockImplementation(((
      type: string,
      listener: EventListener,
      options?: boolean | AddEventListenerOptions
    ) => {
      windowListeners.push([type, listener]);
      add(type, listener, options);
    }) as typeof window.addEventListener);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const [type, listener] of windowListeners.splice(0)) {
      window.removeEventListener(type, listener);
    }
    host()?.remove();
    window.location.hash = '';
  });

  it('should import nothing, so the build emits it without a loader', () => {
    expect(SOURCE).not.toMatch(/^\s*import\s/m);
    expect(SOURCE).not.toMatch(/\bimport\(/);
  });

  it('should use the same storage keys and message names as the extension', () => {
    expect(SOURCE).toContain(`'${STORAGE_KEYS.ATHLETE_PANEL_SUPPORTED}'`);
    expect(SOURCE).toContain(`'${STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED}'`);
    expect(SOURCE).toContain(`'${OPEN_ATHLETE_PANEL_MESSAGE}'`);
    expect(SOURCE).toContain(`'${PANEL_CHIP_PORT_NAME}'`);
    expect(SOURCE).toContain(`'${CLOSE_ATHLETE_PANEL_MESSAGE}'`);
  });

  it('should show a fixed label on an athlete route', async () => {
    await loadChip(SUPPORTED);

    expect(isShown()).toBe(true);
    expect(shadow().querySelector('button')?.textContent).toBe(
      'PlanMyPeak panel'
    );
  });

  it('should contain no athlete id, name or PlanMyPeak data', async () => {
    await loadChip(SUPPORTED);

    const markup = `${host()?.outerHTML ?? ''}${shadow().innerHTML}`;
    expect(markup).not.toContain('4100001');
    // Everything a person can read is the fixed label and the dismiss mark.
    const chip = shadow().querySelector('.chip');
    expect(chip?.textContent).toBe('PlanMyPeak panel\u00d7');
    expect(host()?.attributes.length).toBe(2);
  });

  it('should send a payload-free open message when clicked', async () => {
    await loadChip(SUPPORTED);

    shadow().querySelector<HTMLButtonElement>('button')?.click();

    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'OPEN_ATHLETE_PANEL',
    });
  });

  it('should ask for a page reload when the extension was reloaded under the page', async () => {
    await loadChip(SUPPORTED);
    vi.mocked(chrome.runtime.sendMessage).mockImplementationOnce(() => {
      throw new Error('Extension context invalidated.');
    });

    const button = shadow().querySelector<HTMLButtonElement>('button');
    button?.click();

    expect(button?.textContent).toBe(
      'Reload this page to use the PlanMyPeak panel'
    );
  });

  it('should agree with the shared route helper on every route case', async () => {
    await loadChip(SUPPORTED);

    for (const fragment of [
      '#calendar/athletes/4100001',
      '#calendar/athletes/4100001/2026-12-14',
      '#dashboard/athletes/4100001',
      '',
      '#home',
      '#calendar',
      '#calendar/blank',
      '#calendar/athletes',
      '#calendar/athletes/',
      '#athletes/4100001',
      '#/athletes/4100001',
      '#a/b/athletes/4100001',
      '#calendar/athletes/4100001abc',
      '#calendar/athletes/undefined',
      '#calendar/athletes/-1',
      '#calendar/athletes/41.5',
      '#calendar/athletes/4100001?x=1',
      '#calendar/',
      '#calendar/2026-12-14',
      '#Calendar',
      '#calendarx',
    ]) {
      await navigate(fragment);

      // Shown wherever the panel could find an athlete: a route, or an
      // athlete's own calendar (which only the panel can confirm).
      const url = `https://app.trainingpeaks.com/${fragment}`;
      const expected =
        parseTrainingPeaksAthleteRoute(url) !== null ||
        parseTrainingPeaksSelfCalendar(url) !== null;
      expect(isShown(), fragment).toBe(expected);
    }
  });

  it('should show on the bare calendar, whoever is signed in', async () => {
    await loadChip(SUPPORTED);

    await navigate('#home');
    expect(isShown()).toBe(false);

    await navigate('#calendar');
    expect(isShown()).toBe(true);
  });

  it('should hide on a view without an athlete and return on an athlete view', async () => {
    await loadChip(SUPPORTED);

    await navigate('#home');
    expect(isShown()).toBe(false);

    await navigate('#calendar/athletes/4100002');
    expect(isShown()).toBe(true);
  });

  it('should stay hidden when it was dismissed', async () => {
    await loadChip({
      ...SUPPORTED,
      [STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED]: true,
    });

    expect(isShown()).toBe(false);
  });

  it('should stay hidden when the browser has no side panel', async () => {
    await loadChip({});
    expect(isShown()).toBe(false);

    host()?.remove();
    await loadChip({ [STORAGE_KEYS.ATHLETE_PANEL_SUPPORTED]: false });
    expect(isShown()).toBe(false);
  });

  it('should record a dismissal as a boolean and hide', async () => {
    await loadChip(SUPPORTED);

    shadow()
      .querySelector<HTMLButtonElement>('button[aria-label="Hide this button"]')
      ?.click();

    expect(isShown()).toBe(false);
    expect(chrome.storage.local.set).toHaveBeenCalledWith({
      [STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED]: true,
    });
  });

  it('should come back when the coach turns it on again in Settings', async () => {
    await loadChip({
      ...SUPPORTED,
      [STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED]: true,
    });

    storageListener()(
      { [STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED]: { newValue: false } },
      'local'
    );

    expect(isShown()).toBe(true);
  });

  describe('with the panel open', () => {
    interface FakePort {
      name: string;
      sender: { id?: string; tab?: unknown };
      postMessage: ReturnType<typeof vi.fn>;
      onDisconnect: { addListener: ReturnType<typeof vi.fn> };
    }

    function panelPort(overrides: Partial<FakePort> = {}): FakePort {
      return {
        name: 'planmypeak-panel-chip',
        sender: { id: chrome.runtime.id },
        postMessage: vi.fn(),
        onDisconnect: { addListener: vi.fn() },
        ...overrides,
      };
    }

    function connectPanel(port: FakePort): void {
      const calls = vi.mocked(chrome.runtime.onConnect.addListener).mock.calls;
      (calls[calls.length - 1][0] as unknown as (p: FakePort) => void)(port);
    }

    function button(): HTMLButtonElement {
      const found = shadow().querySelector<HTMLButtonElement>('button');
      if (!found) throw new Error('chip has no button');
      return found;
    }

    it('should stay on screen and offer to close the panel', async () => {
      await loadChip(SUPPORTED);

      connectPanel(panelPort());

      expect(isShown()).toBe(true);
      expect(button().textContent).toBe('Close PlanMyPeak panel');
    });

    it('should ask the panel to close, with no payload, instead of opening it', async () => {
      await loadChip(SUPPORTED);
      const port = panelPort();
      connectPanel(port);
      vi.mocked(chrome.runtime.sendMessage).mockClear();

      button().click();

      expect(port.postMessage).toHaveBeenCalledWith({
        type: 'CLOSE_ATHLETE_PANEL',
      });
      expect(chrome.runtime.sendMessage).not.toHaveBeenCalled();
    });

    it('should offer to open again once the panel is gone', async () => {
      await loadChip(SUPPORTED);
      const port = panelPort();
      connectPanel(port);

      (port.onDisconnect.addListener.mock.calls[0][0] as () => void)();
      button().click();

      expect(button().textContent).toBe('PlanMyPeak panel');
      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
        type: 'OPEN_ATHLETE_PANEL',
      });
    });

    it.each([
      ['another port name', { name: 'planmypeak-workout-view' }],
      ['another extension', { sender: { id: 'someone-else' } }],
      ['a tab', { sender: { id: EXTENSION_ID, tab: { id: 3 } } }],
    ])('should not count a port from %s', async (_label, overrides) => {
      await loadChip(SUPPORTED);
      const port = panelPort(overrides as Partial<FakePort>);

      connectPanel(port);

      expect(button().textContent).toBe('PlanMyPeak panel');
    });
  });
});
