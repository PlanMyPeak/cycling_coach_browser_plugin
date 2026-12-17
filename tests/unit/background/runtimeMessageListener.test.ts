/**
 * OPEN_ATHLETE_PANEL must reach `sidePanel.open` in the same tick as the
 * listener, before the async router is entered, or the user gesture is lost.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const order: string[] = [];

vi.mock('@/background/messageHandler', () => ({
  handleMessage: vi.fn(async () => {
    order.push('router');
    return { success: true, routed: true };
  }),
}));

import { handleMessage } from '@/background/messageHandler';
import { onRuntimeMessage } from '@/background/runtimeMessageListener';

type ChromeWithPanel = typeof chrome & {
  sidePanel?: {
    open: ReturnType<typeof vi.fn>;
    setOptions: ReturnType<typeof vi.fn>;
  };
};
const browser = chrome as ChromeWithPanel;

const trainingPeaksTab = {
  tab: {
    id: 7,
    url: 'https://app.trainingpeaks.com/#calendar/athletes/4100001',
  },
  origin: 'https://app.trainingpeaks.com',
} as chrome.runtime.MessageSender;

describe('onRuntimeMessage', () => {
  beforeEach(() => {
    order.length = 0;
    browser.sidePanel = {
      setOptions: vi.fn(() => Promise.resolve()),
      open: vi.fn(() => {
        order.push('open');
        return Promise.resolve();
      }),
    };
  });

  afterEach(() => {
    delete browser.sidePanel;
  });

  it('should open the panel synchronously and never enter the router', () => {
    const sendResponse = vi.fn();

    const keepChannelOpen = onRuntimeMessage(
      { type: 'OPEN_ATHLETE_PANEL' },
      trainingPeaksTab,
      sendResponse
    );

    // Asserted with no await: everything below happened in the same tick.
    expect(order).toEqual(['open']);
    expect(browser.sidePanel?.open).toHaveBeenCalledWith({ tabId: 7 });
    expect(handleMessage).not.toHaveBeenCalled();
    expect(sendResponse).toHaveBeenCalledWith({ success: true });
    expect(keepChannelOpen).toBe(false);
  });

  it('should ignore the message from any other sender without routing it', () => {
    const sendResponse = vi.fn();

    onRuntimeMessage(
      { type: 'OPEN_ATHLETE_PANEL' },
      {
        tab: { id: 8, url: 'https://portal.planmypeak.com/' },
        origin: 'https://portal.planmypeak.com',
      } as chrome.runtime.MessageSender,
      sendResponse
    );

    expect(browser.sidePanel?.open).not.toHaveBeenCalled();
    expect(handleMessage).not.toHaveBeenCalled();
  });

  it('should hand every other message to the router and answer asynchronously', async () => {
    const sendResponse = vi.fn();

    const keepChannelOpen = onRuntimeMessage(
      { type: 'GET_TOKEN' },
      { id: 'test-extension' } as chrome.runtime.MessageSender,
      sendResponse
    );

    expect(keepChannelOpen).toBe(true);
    await vi.waitFor(() =>
      expect(sendResponse).toHaveBeenCalledWith({ success: true, routed: true })
    );
    expect(browser.sidePanel?.open).not.toHaveBeenCalled();
  });

  it('should answer with a failure when the router throws', async () => {
    vi.mocked(handleMessage).mockRejectedValueOnce(new Error('boom'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sendResponse = vi.fn();

    onRuntimeMessage(
      { type: 'GET_TOKEN' },
      { id: 'test-extension' } as chrome.runtime.MessageSender,
      sendResponse
    );

    await vi.waitFor(() =>
      expect(sendResponse).toHaveBeenCalledWith({
        success: false,
        error: 'boom',
      })
    );
  });
});
