import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { SidePanelApp } from '@/sidepanel/SidePanelApp';
import { readPanelTabId } from '@/sidepanel/panelTabId';

const panelProps = vi.fn();
let crash = false;

vi.mock('@/sidepanel/AthletePanel', () => ({
  AthletePanel: (props: { tabId: number | null }): null => {
    panelProps(props);
    if (crash) {
      throw new Error('Example Athlete 00000000-0000-4000-8000-000000000001');
    }
    return null;
  },
}));

describe('readPanelTabId', () => {
  it.each([
    ['?tabId=623911851', 623911851],
    ['?tabId=7&x=1', 7],
    ['', null],
    ['?tabId=', null],
    ['?tabId=abc', null],
    ['?tabId=-1', null],
    ['?tabId=1.5', null],
  ])('should read %j as %j', (search, expected) => {
    expect(readPanelTabId(search)).toBe(expected);
  });
});

describe('SidePanelApp', () => {
  beforeEach(() => {
    crash = false;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should hand the tab id from its URL to the panel', () => {
    render(<SidePanelApp search="?tabId=42" />);

    expect(panelProps).toHaveBeenCalledWith({ tabId: 42 });
  });

  it('should show the error state and report a crash with the surface only', () => {
    crash = true;

    render(<SidePanelApp search="?tabId=42" />);

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /try again/i })
    ).toBeInTheDocument();
    const reports = vi
      .mocked(chrome.runtime.sendMessage)
      .mock.calls.map((call) => call[0])
      .filter(
        (message) => (message as { type: string }).type === 'REPORT_UI_ERROR'
      );
    expect(reports.length).toBeGreaterThan(0);
    for (const report of reports) {
      expect(report).toEqual({
        type: 'REPORT_UI_ERROR',
        surface: 'side-panel',
      });
    }
  });
});
