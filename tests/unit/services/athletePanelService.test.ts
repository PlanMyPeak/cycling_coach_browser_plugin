import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ATHLETE_PANEL_COMMAND,
  ATHLETE_PANEL_PAGE,
  configureAthletePanelForTab,
  handleAthletePanelCommand,
  openAthletePanelFromMessage,
  registerAthletePanel,
} from '@/services/athletePanelService';
import { STORAGE_KEYS } from '@/utils/constants';

// Tests run as a local-target build. These cases are about what every coach
// gets, so the dev-only "any tab" switch is off unless a test turns it on.
const build = vi.hoisted(() => ({ devPanelAnywhere: false }));
vi.mock('@/utils/constants', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/constants')>();
  return {
    ...actual,
    get ATHLETE_LOOKUP_OVERRIDE_AVAILABLE(): boolean {
      return build.devPanelAnywhere;
    },
  };
});

const TP = 'https://app.trainingpeaks.com/#calendar/athletes/4100001';
const TP_SANDBOX = 'https://app.sandbox.trainingpeaks.com/#home';
const OTHER = 'https://example.com/#calendar/athletes/4100001';

interface SidePanelMock {
  setOptions: ReturnType<typeof vi.fn>;
  open: ReturnType<typeof vi.fn>;
  setPanelBehavior: ReturnType<typeof vi.fn>;
  onOpened?: { addListener: ReturnType<typeof vi.fn> };
  onClosed?: { addListener: ReturnType<typeof vi.fn> };
}

type ChromeWithPanel = typeof chrome & {
  sidePanel?: SidePanelMock;
  commands?: { onCommand: { addListener: ReturnType<typeof vi.fn> } };
};

const browser = chrome as ChromeWithPanel;
let sidePanel: SidePanelMock;

function tabSender(url: string, id = 7): chrome.runtime.MessageSender {
  return {
    id: 'test-extension',
    tab: { id, url },
    origin: new URL(url).origin,
  } as chrome.runtime.MessageSender;
}

describe('athletePanelService', () => {
  beforeEach(() => {
    sidePanel = {
      setOptions: vi.fn(() => Promise.resolve()),
      open: vi.fn(() => Promise.resolve()),
      setPanelBehavior: vi.fn(() => Promise.resolve()),
      onOpened: { addListener: vi.fn() },
      onClosed: { addListener: vi.fn() },
    };
    browser.sidePanel = sidePanel;
    browser.commands = { onCommand: { addListener: vi.fn() } };
    (chrome.tabs as unknown as { sendMessage: unknown }).sendMessage = vi.fn(
      () => Promise.resolve()
    );
  });

  afterEach(() => {
    delete browser.sidePanel;
    delete browser.commands;
  });

  describe('configureAthletePanelForTab', () => {
    it('should enable the panel on any tab in a local-target build', () => {
      build.devPanelAnywhere = true;
      try {
        configureAthletePanelForTab(7, OTHER);

        expect(sidePanel.setOptions).toHaveBeenCalledWith({
          tabId: 7,
          path: `${ATHLETE_PANEL_PAGE}?tabId=7`,
          enabled: true,
        });
      } finally {
        build.devPanelAnywhere = false;
      }
    });

    it.each([TP, TP_SANDBOX])(
      'should enable the panel with a per-tab path on %s',
      (url) => {
        configureAthletePanelForTab(7, url);

        expect(sidePanel.setOptions).toHaveBeenCalledWith({
          tabId: 7,
          path: `${ATHLETE_PANEL_PAGE}?tabId=7`,
          enabled: true,
        });
      }
    );

    it.each([
      OTHER,
      'https://portal.planmypeak.com/athletes',
      'https://app.trainingpeaks.com.evil.test/',
      'chrome://extensions',
      undefined,
    ])('should disable the panel on %s', (url) => {
      configureAthletePanelForTab(7, url);

      expect(sidePanel.setOptions).toHaveBeenCalledWith({
        tabId: 7,
        enabled: false,
      });
    });

    it('should do nothing when the browser has no side panel', () => {
      delete browser.sidePanel;

      expect(() => configureAthletePanelForTab(7, TP)).not.toThrow();
    });
  });

  describe('registerAthletePanel', () => {
    it('should sweep the open tabs when the worker starts', async () => {
      vi.mocked(chrome.tabs.query).mockResolvedValue([
        { id: 1, url: TP },
        { id: 2, url: OTHER },
        { url: TP },
      ] as never);

      await registerAthletePanel();

      expect(sidePanel.setOptions).toHaveBeenCalledTimes(2);
      expect(sidePanel.setOptions).toHaveBeenCalledWith({
        tabId: 1,
        path: `${ATHLETE_PANEL_PAGE}?tabId=1`,
        enabled: true,
      });
      expect(sidePanel.setOptions).toHaveBeenCalledWith({
        tabId: 2,
        enabled: false,
      });
    });

    it('should reconfigure a tab when it starts loading a page, not on a fragment change', async () => {
      await registerAthletePanel();
      sidePanel.setOptions.mockClear();
      const onUpdated = vi.mocked(chrome.tabs.onUpdated.addListener).mock
        .calls[0][0] as unknown as (
        tabId: number,
        changeInfo: { status?: string; url?: string },
        tab: { url?: string }
      ) => void;

      onUpdated(7, { url: `${TP}/2026-12-14` }, { url: `${TP}/2026-12-14` });
      expect(sidePanel.setOptions).not.toHaveBeenCalled();

      onUpdated(7, { status: 'loading', url: OTHER }, { url: OTHER });
      expect(sidePanel.setOptions).toHaveBeenCalledWith({
        tabId: 7,
        enabled: false,
      });

      onUpdated(7, { status: 'loading' }, { url: TP });
      expect(sidePanel.setOptions).toHaveBeenLastCalledWith({
        tabId: 7,
        path: `${ATHLETE_PANEL_PAGE}?tabId=7`,
        enabled: true,
      });
    });

    it('should record that the panel is supported, for the chip', async () => {
      await registerAthletePanel();

      const stored = await chrome.storage.local.get([
        STORAGE_KEYS.ATHLETE_PANEL_SUPPORTED,
      ]);
      expect(stored[STORAGE_KEYS.ATHLETE_PANEL_SUPPORTED]).toBe(true);
    });

    it('should never make the toolbar icon open the panel', async () => {
      await registerAthletePanel();

      expect(sidePanel.setPanelBehavior).not.toHaveBeenCalled();
    });

    it('should tell the tab when its panel opens and closes, with no data', async () => {
      await registerAthletePanel();
      const opened = sidePanel.onOpened?.addListener.mock
        .calls[0][0] as (info: { tabId?: number }) => void;
      const closed = sidePanel.onClosed?.addListener.mock
        .calls[0][0] as (info: { tabId?: number }) => void;
      const sendMessage = (
        chrome.tabs as unknown as { sendMessage: ReturnType<typeof vi.fn> }
      ).sendMessage;

      opened({ tabId: 7 });
      closed({ tabId: 7 });
      opened({});

      expect(sendMessage.mock.calls).toEqual([
        [7, { type: 'ATHLETE_PANEL_VISIBILITY', open: true }],
        [7, { type: 'ATHLETE_PANEL_VISIBILITY', open: false }],
      ]);
    });

    it('should register nothing and report no support without a side panel', async () => {
      delete browser.sidePanel;

      await registerAthletePanel();

      expect(chrome.tabs.onUpdated.addListener).not.toHaveBeenCalled();
      expect(chrome.tabs.query).not.toHaveBeenCalled();
      const stored = await chrome.storage.local.get([
        STORAGE_KEYS.ATHLETE_PANEL_SUPPORTED,
      ]);
      expect(stored[STORAGE_KEYS.ATHLETE_PANEL_SUPPORTED]).toBe(false);
    });
  });

  describe('openAthletePanelFromMessage', () => {
    it('should ignore every other message', () => {
      expect(
        openAthletePanelFromMessage({ type: 'GET_TOKEN' }, tabSender(TP))
      ).toBe(false);
      expect(openAthletePanelFromMessage(undefined, tabSender(TP))).toBe(false);
      expect(sidePanel.open).not.toHaveBeenCalled();
    });

    it.each([TP, TP_SANDBOX])(
      'should open the panel for the sending tab on %s',
      (url) => {
        const handled = openAthletePanelFromMessage(
          { type: 'OPEN_ATHLETE_PANEL' },
          tabSender(url, 9)
        );

        expect(handled).toBe(true);
        expect(sidePanel.open).toHaveBeenCalledWith({ tabId: 9 });
      }
    );

    it('should take the tab from the sender, never from the message', () => {
      openAthletePanelFromMessage(
        { type: 'OPEN_ATHLETE_PANEL', tabId: 99 },
        tabSender(TP, 9)
      );

      expect(sidePanel.open).toHaveBeenCalledWith({ tabId: 9 });
    });

    it.each([
      ['another site', tabSender(OTHER)],
      ['a PlanMyPeak page', tabSender('https://portal.planmypeak.com/')],
      ['an extension page', { id: 'test-extension' }],
      [
        'a tab whose origin disagrees with its URL',
        { tab: { id: 7, url: TP }, origin: 'https://example.com' },
      ],
    ])('should claim the message but not open for %s', (_name, sender) => {
      const handled = openAthletePanelFromMessage(
        { type: 'OPEN_ATHLETE_PANEL' },
        sender as chrome.runtime.MessageSender
      );

      expect(handled).toBe(true);
      expect(sidePanel.open).not.toHaveBeenCalled();
    });

    it('should not throw when the browser has no side panel or refuses', () => {
      sidePanel.open.mockReturnValue(Promise.reject(new Error('no gesture')));
      expect(() =>
        openAthletePanelFromMessage(
          { type: 'OPEN_ATHLETE_PANEL' },
          tabSender(TP)
        )
      ).not.toThrow();

      delete browser.sidePanel;
      expect(
        openAthletePanelFromMessage(
          { type: 'OPEN_ATHLETE_PANEL' },
          tabSender(TP)
        )
      ).toBe(true);
    });
  });

  describe('handleAthletePanelCommand', () => {
    it('should open the panel for the active TrainingPeaks tab', () => {
      handleAthletePanelCommand(ATHLETE_PANEL_COMMAND, { id: 5, url: TP });

      expect(sidePanel.open).toHaveBeenCalledWith({ tabId: 5 });
    });

    it.each([
      [ATHLETE_PANEL_COMMAND, { id: 5, url: OTHER }],
      [ATHLETE_PANEL_COMMAND, undefined],
      ['another-command', { id: 5, url: TP }],
    ])('should do nothing for %s on %j', (command, tab) => {
      handleAthletePanelCommand(command, tab as chrome.tabs.Tab | undefined);

      expect(sidePanel.open).not.toHaveBeenCalled();
    });

    it('should be registered when the worker starts', async () => {
      await registerAthletePanel();

      expect(browser.commands?.onCommand.addListener).toHaveBeenCalledWith(
        handleAthletePanelCommand
      );
    });
  });
});
