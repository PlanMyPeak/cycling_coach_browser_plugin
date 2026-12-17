import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import {
  WORKOUT_VIEW_PORT_NAME,
  readWorkoutViewMessage,
  useTabWorkoutView,
} from '@/hooks/useTabWorkoutView';

interface FakePort {
  onMessage: { addListener: ReturnType<typeof vi.fn> };
  onDisconnect: { addListener: ReturnType<typeof vi.fn> };
  disconnect: ReturnType<typeof vi.fn>;
  emit: (message: unknown) => void;
  drop: () => void;
}

let ports: FakePort[];
const connect = vi.fn();

function fakePort(): FakePort {
  const port: FakePort = {
    onMessage: { addListener: vi.fn() },
    onDisconnect: { addListener: vi.fn() },
    disconnect: vi.fn(),
    emit: (message) => {
      for (const [listener] of port.onMessage.addListener.mock.calls) {
        (listener as (value: unknown) => void)(message);
      }
    },
    drop: () => {
      for (const [listener] of port.onDisconnect.addListener.mock.calls) {
        (listener as () => void)();
      }
    },
  };
  return port;
}

function open(workoutId: string, athleteId = '4100001'): unknown {
  return { type: 'TP_WORKOUT_VIEW', workout: { athleteId, workoutId } };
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

describe('useTabWorkoutView', () => {
  beforeEach(() => {
    ports = [];
    connect.mockReset();
    connect.mockImplementation(() => {
      const port = fakePort();
      ports.push(port);
      return port;
    });
    (chrome.tabs as unknown as Record<string, unknown>).connect = connect;
  });

  it('should connect to its own tab by the watcher port name', () => {
    renderHook(() => useTabWorkoutView(7));

    expect(connect).toHaveBeenCalledWith(7, { name: WORKOUT_VIEW_PORT_NAME });
  });

  it('should report no workout until the tab says one is open', () => {
    const { result } = renderHook(() => useTabWorkoutView(7));

    expect(result.current).toBeNull();
  });

  it('should report the workout the tab has open and follow it closing', () => {
    const { result } = renderHook(() => useTabWorkoutView(7));

    act(() => ports[0].emit(open('9000001')));
    expect(result.current).toEqual({
      tpAthleteId: '4100001',
      tpWorkoutId: '9000001',
    });

    act(() => ports[0].emit({ type: 'TP_WORKOUT_VIEW', workout: null }));
    expect(result.current).toBeNull();
  });

  it('should report no workout when the port closes', () => {
    const { result } = renderHook(() => useTabWorkoutView(7));
    act(() => ports[0].emit(open('9000001')));

    act(() => ports[0].drop());

    expect(result.current).toBeNull();
  });

  it('should connect again once the tab has finished loading', () => {
    renderHook(() => useTabWorkoutView(7));
    act(() => ports[0].drop());

    act(() => tabUpdated(8, { status: 'complete' }));
    act(() => tabUpdated(7, { status: 'loading' }));
    expect(connect).toHaveBeenCalledTimes(1);

    act(() => tabUpdated(7, { status: 'complete' }));
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it('should keep one port while it is open', () => {
    renderHook(() => useTabWorkoutView(7));

    act(() => tabUpdated(7, { status: 'complete' }));

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("should not show another tab's workout after the tab changes", () => {
    const { result, rerender } = renderHook(
      ({ tabId }) => useTabWorkoutView(tabId),
      { initialProps: { tabId: 7 } }
    );
    act(() => ports[0].emit(open('9000001')));

    rerender({ tabId: 8 });

    expect(result.current).toBeNull();
    expect(ports[0].disconnect).toHaveBeenCalled();
    expect(connect).toHaveBeenLastCalledWith(8, {
      name: WORKOUT_VIEW_PORT_NAME,
    });
  });

  it('should disconnect when the panel goes away', () => {
    const { unmount } = renderHook(() => useTabWorkoutView(7));

    unmount();

    expect(ports[0].disconnect).toHaveBeenCalled();
  });

  it('should report no workout and not throw when connecting fails', () => {
    connect.mockImplementation(() => {
      throw new Error('no receiving end');
    });

    const { result } = renderHook(() => useTabWorkoutView(7));

    expect(result.current).toBeNull();
  });

  it('should do nothing without a tab', () => {
    const { result } = renderHook(() => useTabWorkoutView(null));

    expect(result.current).toBeNull();
    expect(connect).not.toHaveBeenCalled();
  });

  describe('readWorkoutViewMessage', () => {
    it.each([
      ['nothing', null],
      [
        'another message type',
        { type: 'OTHER', workout: { athleteId: '1', workoutId: '2' } },
      ],
      ['no workout', { type: 'TP_WORKOUT_VIEW', workout: null }],
      [
        'a numeric id',
        { type: 'TP_WORKOUT_VIEW', workout: { athleteId: 1, workoutId: '2' } },
      ],
      [
        'a path in an id',
        {
          type: 'TP_WORKOUT_VIEW',
          workout: { athleteId: '1', workoutId: '2/details' },
        },
      ],
    ])('should read %s as no workout', (_name, message) => {
      expect(readWorkoutViewMessage(message)).toBeNull();
    });
  });
});
