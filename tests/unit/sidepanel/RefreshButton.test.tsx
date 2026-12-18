import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { REFRESHED_SHOWN_MS, RefreshButton } from '@/sidepanel/RefreshButton';

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('RefreshButton', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should say it is refreshing until the refresh settles, then that it is done', async () => {
    vi.useFakeTimers();
    const pending = deferred();
    const onRefresh = vi.fn(() => pending.promise);
    render(<RefreshButton onRefresh={onRefresh} />);
    const button = screen.getByRole('button', { name: 'Refresh' });

    fireEvent.click(button);

    expect(button).toHaveTextContent('Refreshing…');
    expect(button).toHaveAttribute('aria-busy', 'true');

    await act(async () => {
      pending.resolve();
      await pending.promise;
    });

    expect(button).toHaveTextContent('Updated');
    expect(button).toHaveAttribute('data-status', 'done');

    act(() => {
      vi.advanceTimersByTime(REFRESHED_SHOWN_MS);
    });

    expect(button).toHaveTextContent('Refresh');
    expect(button).toHaveAttribute('data-status', 'idle');
  });

  it('should not start a second refresh while one is running', () => {
    const pending = deferred();
    const onRefresh = vi.fn(() => pending.promise);
    render(<RefreshButton onRefresh={onRefresh} />);
    const button = screen.getByRole('button', { name: 'Refresh' });

    fireEvent.click(button);
    fireEvent.click(button);

    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('should stop refreshing without claiming an update when the refresh throws', async () => {
    const onRefresh = vi.fn(() => Promise.reject(new Error('offline')));
    render(<RefreshButton onRefresh={onRefresh} />);
    const button = screen.getByRole('button', { name: 'Refresh' });

    await act(async () => {
      fireEvent.click(button);
    });

    expect(button).toHaveAttribute('data-status', 'idle');
    expect(button).toHaveTextContent('Refresh');
  });
});
