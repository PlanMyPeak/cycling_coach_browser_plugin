/**
 * The TrainingPeaks workout-view watcher: a workout is reported open only
 * while the page has asked for it and its dialog is on screen.
 *
 * @vitest-environment-options { "url": "https://app.trainingpeaks.com/" }
 */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  WORKOUT_VIEW_PORT_NAME,
  WORKOUT_VIEW_STATE_MESSAGE,
} from '@/hooks/useTabWorkoutView';

const SOURCE = readFileSync('src/content/workoutViewWatcher.ts', 'utf8');
const EXTENSION_ID = 'test-extension';

type ConnectListener = (port: unknown) => void;

interface FakePort {
  name: string;
  sender: { id?: string; tab?: unknown };
  postMessage: ReturnType<typeof vi.fn>;
  onDisconnect: { addListener: ReturnType<typeof vi.fn> };
  disconnect: () => void;
}

let connectListener: ConnectListener;

function fakePort(overrides: Partial<FakePort> = {}): FakePort {
  const port: FakePort = {
    name: WORKOUT_VIEW_PORT_NAME,
    sender: { id: EXTENSION_ID },
    postMessage: vi.fn(),
    onDisconnect: { addListener: vi.fn() },
    disconnect: () => {
      for (const [listener] of port.onDisconnect.addListener.mock.calls) {
        (listener as () => void)();
      }
    },
    ...overrides,
  };
  return port;
}

function lastState(port: FakePort): unknown {
  const calls = port.postMessage.mock.calls;
  return calls[calls.length - 1]?.[0];
}

/** MutationObserver callbacks are delivered as microtasks. */
async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

function pageReads(workoutId: string, athleteId = '4100001'): void {
  window.dispatchEvent(
    new MessageEvent('message', {
      source: window,
      data: {
        type: 'TP_WORKOUT_VIEWED',
        athleteId,
        workoutId,
        source: 'trainingpeaks-extension-main',
      },
    })
  );
}

async function openDialog(): Promise<void> {
  const dialog = document.createElement('div');
  dialog.className = 'modalComponent';
  dialog.innerHTML = '<div id="workOutQuickView"></div>';
  document.querySelector('.quickViewContainer')?.appendChild(dialog);
  await settle();
}

async function closeDialog(): Promise<void> {
  document.querySelector('.quickViewContainer')?.replaceChildren();
  await settle();
}

async function loadWatcher(): Promise<void> {
  vi.resetModules();
  await import('@/content/workoutViewWatcher');
  const calls = vi.mocked(chrome.runtime.onConnect.addListener).mock.calls;
  connectListener = calls[calls.length - 1][0] as unknown as ConnectListener;
}

function connect(overrides: Partial<FakePort> = {}): FakePort {
  const port = fakePort(overrides);
  connectListener(port);
  return port;
}

const OPEN = (workoutId: string): unknown => ({
  type: WORKOUT_VIEW_STATE_MESSAGE,
  workout: { athleteId: '4100001', workoutId },
});
const NONE = { type: WORKOUT_VIEW_STATE_MESSAGE, workout: null };

describe('workoutViewWatcher', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-17T10:00:00Z'));
    (chrome.runtime as unknown as Record<string, unknown>).id = EXTENSION_ID;
    (chrome.runtime as unknown as Record<string, unknown>).onConnect = {
      addListener: vi.fn(),
    };
    document.body.innerHTML =
      '<div class="calendarContainer"></div><div class="quickViewContainer"></div>';
    await loadWatcher();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('should report nothing open to a panel that connects to an idle page', () => {
    const port = connect();

    expect(port.postMessage).toHaveBeenCalledTimes(1);
    expect(lastState(port)).toEqual(NONE);
  });

  it('should report the workout once the page read it and its dialog is up', async () => {
    const port = connect();

    pageReads('9000001');
    expect(lastState(port)).toEqual(NONE);
    await openDialog();

    expect(lastState(port)).toEqual(OPEN('9000001'));
  });

  it('should report the workout when the read arrives after the dialog', async () => {
    const port = connect();

    await openDialog();
    expect(lastState(port)).toEqual(NONE);
    pageReads('9000001');

    expect(lastState(port)).toEqual(OPEN('9000001'));
  });

  it('should report nothing open once the dialog closes', async () => {
    const port = connect();
    pageReads('9000001');
    await openDialog();

    await closeDialog();

    expect(lastState(port)).toEqual(NONE);
  });

  it('should follow the dialog to the next workout', async () => {
    const port = connect();
    pageReads('9000001');
    await openDialog();

    pageReads('9000002');

    expect(lastState(port)).toEqual(OPEN('9000002'));
  });

  it('should not pair a dialog with a read that is no longer fresh', async () => {
    const port = connect();
    pageReads('9000001');

    vi.setSystemTime(new Date('2026-12-17T10:00:10Z'));
    await openDialog();

    expect(lastState(port)).toEqual(NONE);
  });

  it('should not reuse the last workout for a dialog opened later without a read', async () => {
    const port = connect();
    pageReads('9000001');
    await openDialog();
    await closeDialog();

    await openDialog();

    expect(lastState(port)).toEqual(NONE);
  });

  it('should tell a panel that connects late what is already open', async () => {
    pageReads('9000001');
    await openDialog();

    const port = connect();

    expect(lastState(port)).toEqual(OPEN('9000001'));
  });

  it('should treat a removed container as closed', async () => {
    const port = connect();
    pageReads('9000001');
    await openDialog();

    document.querySelector('.quickViewContainer')?.remove();
    await settle();

    expect(lastState(port)).toEqual(NONE);
  });

  it('should stop posting to a panel that disconnected', async () => {
    const port = connect();
    port.disconnect();

    pageReads('9000001');
    await openDialog();

    expect(port.postMessage).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['another port name', { name: 'something-else' }],
    ['another extension', { sender: { id: 'other-extension' } }],
    [
      'a content script in a tab',
      { sender: { id: EXTENSION_ID, tab: { id: 3 } } },
    ],
  ])('should not serve %s', async (_name, overrides) => {
    const port = connect(overrides);
    pageReads('9000001');
    await openDialog();

    expect(port.postMessage).not.toHaveBeenCalled();
  });

  it.each([
    ['a message from another window', { source: null }],
    ['a message without the extension marker', { data: { source: 'page' } }],
    ['a non-numeric workout id', { data: { workoutId: '9000001/details' } }],
    ['a numeric id that is not a string', { data: { workoutId: 9000001 } }],
  ])('should ignore %s', async (_name, change) => {
    const port = connect();
    await openDialog();

    const base = {
      type: 'TP_WORKOUT_VIEWED',
      athleteId: '4100001',
      workoutId: '9000001',
      source: 'trainingpeaks-extension-main',
    };
    const options = change as { source?: null; data?: Record<string, unknown> };
    window.dispatchEvent(
      new MessageEvent('message', {
        source: 'source' in options ? null : window,
        data: { ...base, ...options.data },
      })
    );

    expect(lastState(port)).toEqual(NONE);
  });

  it('should add nothing to the page', async () => {
    const before = document.documentElement.outerHTML;
    connect();
    pageReads('9000001');
    await settle();

    expect(document.documentElement.outerHTML).toBe(before);
  });

  it('should import nothing, store nothing and send no runtime message', () => {
    expect(SOURCE).not.toMatch(/^import /m);
    expect(SOURCE).not.toContain('chrome.storage');
    expect(SOURCE).not.toContain('sendMessage');
    expect(SOURCE).not.toMatch(/fetch\(/);
  });

  it('should use the port name and message the panel listens for', () => {
    expect(SOURCE).toContain(`'${WORKOUT_VIEW_PORT_NAME}'`);
    expect(SOURCE).toContain(`'${WORKOUT_VIEW_STATE_MESSAGE}'`);
  });
});
