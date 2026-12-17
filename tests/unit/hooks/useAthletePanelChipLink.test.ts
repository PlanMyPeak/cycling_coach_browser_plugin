import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

import {
  PANEL_CHIP_PORT_NAME,
  useAthletePanelChipLink,
} from '@/hooks/useAthletePanelChipLink';

interface FakePort {
  onMessage: { addListener: ReturnType<typeof vi.fn> };
  onDisconnect: { addListener: ReturnType<typeof vi.fn> };
  disconnect: ReturnType<typeof vi.fn>;
}

let ports: FakePort[];
const connect = vi.fn();

function emit(port: FakePort, message: unknown): void {
  for (const [listener] of port.onMessage.addListener.mock.calls) {
    (listener as (value: unknown) => void)(message);
  }
}

function tabUpdated(tabId: number, changeInfo: { status?: string }): void {
  for (const [listener] of vi.mocked(chrome.tabs.onUpdated.addListener).mock
    .calls) {
    (listener as unknown as (id: number, info: unknown) => void)(
      tabId,
      changeInfo
    );
  }
}

describe('useAthletePanelChipLink', () => {
  beforeEach(() => {
    ports = [];
    connect.mockReset();
    connect.mockImplementation(() => {
      const port: FakePort = {
        onMessage: { addListener: vi.fn() },
        onDisconnect: { addListener: vi.fn() },
        disconnect: vi.fn(),
      };
      ports.push(port);
      return port;
    });
    (chrome.tabs as unknown as Record<string, unknown>).connect = connect;
    vi.mocked(chrome.tabs.onUpdated.addListener).mockClear();
    vi.spyOn(window, 'close').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should hold a port to its own tab while the panel is open', () => {
    const { unmount } = renderHook(() => useAthletePanelChipLink(7));

    expect(connect).toHaveBeenCalledWith(7, { name: PANEL_CHIP_PORT_NAME });

    unmount();
    expect(ports[0].disconnect).toHaveBeenCalled();
  });

  it('should close the panel when the chip asks', () => {
    renderHook(() => useAthletePanelChipLink(7));

    emit(ports[0], { type: 'CLOSE_ATHLETE_PANEL' });

    expect(window.close).toHaveBeenCalledTimes(1);
  });

  it('should ignore any other message', () => {
    renderHook(() => useAthletePanelChipLink(7));

    emit(ports[0], { type: 'TP_WORKOUT_VIEW', workout: null });
    emit(ports[0], null);

    expect(window.close).not.toHaveBeenCalled();
  });

  it('should connect again once the tab has reloaded', () => {
    renderHook(() => useAthletePanelChipLink(7));
    (ports[0].onDisconnect.addListener.mock.calls[0][0] as () => void)();

    tabUpdated(8, { status: 'complete' });
    tabUpdated(7, { status: 'loading' });
    expect(connect).toHaveBeenCalledTimes(1);

    tabUpdated(7, { status: 'complete' });
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it('should do nothing without a tab or when the tab cannot be reached', () => {
    renderHook(() => useAthletePanelChipLink(null));
    expect(connect).not.toHaveBeenCalled();

    connect.mockImplementation(() => {
      throw new Error('no tab');
    });
    expect(() => renderHook(() => useAthletePanelChipLink(7))).not.toThrow();
  });
});
