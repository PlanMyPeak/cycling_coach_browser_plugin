/**
 * Vitest setup file
 *
 * Mocks Chrome extension APIs for testing
 */

import { vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Create a storage map to simulate chrome.storage.local
const storageMap = new Map<string, unknown>();

// Mock chrome.storage.local
const mockStorage = {
  get: vi.fn((keys: string | string[]) => {
    if (typeof keys === 'string') {
      return Promise.resolve({ [keys]: storageMap.get(keys) });
    }
    if (Array.isArray(keys)) {
      const result: Record<string, unknown> = {};
      keys.forEach((key) => {
        const value = storageMap.get(key);
        if (value !== undefined) {
          result[key] = value;
        }
      });
      return Promise.resolve(result);
    }
    return Promise.resolve({});
  }),

  set: vi.fn((items: Record<string, unknown>) => {
    Object.entries(items).forEach(([key, value]) => {
      storageMap.set(key, value);
    });
    return Promise.resolve();
  }),

  remove: vi.fn((keys: string | string[]) => {
    const keysArray = Array.isArray(keys) ? keys : [keys];
    keysArray.forEach((key) => storageMap.delete(key));
    return Promise.resolve();
  }),

  clear: vi.fn(() => {
    storageMap.clear();
    return Promise.resolve();
  }),
};

// chrome.storage.session: in memory, cleared on browser restart. The athlete
// panel writes nothing to it; its storage test asserts that.
const sessionMap = new Map<string, unknown>();
const mockSessionStorage = {
  get: vi.fn((keys: string | string[]) => {
    const result: Record<string, unknown> = {};
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      const value = sessionMap.get(key);
      if (value !== undefined) {
        result[key] = value;
      }
    }
    return Promise.resolve(result);
  }),
  set: vi.fn((items: Record<string, unknown>) => {
    Object.entries(items).forEach(([key, value]) => {
      sessionMap.set(key, value);
    });
    return Promise.resolve();
  }),
  remove: vi.fn((keys: string | string[]) => {
    (Array.isArray(keys) ? keys : [keys]).forEach((key) =>
      sessionMap.delete(key)
    );
    return Promise.resolve();
  }),
};

// Mock chrome.storage.onChanged event
const mockStorageOnChanged = {
  addListener: vi.fn(),
  removeListener: vi.fn(),
};

// Mock chrome.runtime
const mockRuntime = {
  sendMessage: vi.fn(() => Promise.resolve({ success: true })),
  onMessage: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
  getManifest: vi.fn(() => ({
    version: '1.0.0',
    manifest_version: 3,
    name: 'Test Extension',
  })),
};

const mockAction = {
  setBadgeText: vi.fn(() => Promise.resolve()),
  setBadgeBackgroundColor: vi.fn(() => Promise.resolve()),
};

// Mock chrome.tabs / chrome.windows (used by the auth refresh flow)
let nextTabId = 1000;
const mockTabs = {
  create: vi.fn((props: { url?: string; active?: boolean }) =>
    Promise.resolve({ id: nextTabId++, url: props.url, active: props.active })
  ),
  remove: vi.fn(() => Promise.resolve()),
  update: vi.fn(() => Promise.resolve({})),
  reload: vi.fn(() => Promise.resolve()),
  query: vi.fn(() => Promise.resolve([])),
  get: vi.fn((tabId: number) => Promise.resolve({ id: tabId })),
  onUpdated: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
  onActivated: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
  onRemoved: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
};

const mockWindows = {
  update: vi.fn(() => Promise.resolve({})),
};

// Set up global chrome object
global.chrome = {
  storage: {
    local: mockStorage,
    session: mockSessionStorage,
    onChanged: mockStorageOnChanged,
  },
  action: mockAction,
  runtime: mockRuntime,
  tabs: mockTabs,
  windows: mockWindows,
} as never;

// Clear storage before each test
beforeEach(() => {
  storageMap.clear();
  sessionMap.clear();
  vi.clearAllMocks();
});
