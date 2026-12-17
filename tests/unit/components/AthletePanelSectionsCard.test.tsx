import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AthletePanelSectionsCard } from '@/popup/components/AthletePanelSectionsCard';
import { STORAGE_KEYS } from '@/utils/constants';

type ChromeWithPanel = typeof chrome & {
  sidePanel?: { setOptions: ReturnType<typeof vi.fn> };
};
const browser = chrome as ChromeWithPanel;
const KEY = STORAGE_KEYS.ATHLETE_PANEL_HIDDEN_SECTIONS;

function box(name: RegExp): HTMLInputElement {
  return screen.getByRole('checkbox', { name }) as HTMLInputElement;
}

describe('AthletePanelSectionsCard', () => {
  beforeEach(() => {
    browser.sidePanel = { setOptions: vi.fn(() => Promise.resolve()) };
  });

  afterEach(() => {
    delete browser.sidePanel;
  });

  it('should list every section, all shown by default', async () => {
    render(<AthletePanelSectionsCard />);

    await waitFor(() => expect(box(/fitness/i)).toBeEnabled());
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(15);
    for (const entry of boxes) {
      expect(entry).toBeChecked();
    }
  });

  it('should store the names of the hidden sections and nothing else', async () => {
    render(<AthletePanelSectionsCard />);
    await waitFor(() => expect(box(/fitness/i)).toBeEnabled());

    fireEvent.click(box(/resting hr/i));
    await waitFor(() => expect(box(/resting hr/i)).not.toBeChecked());
    fireEvent.click(box(/fatigue \(atl\)/i));

    await waitFor(() =>
      expect(chrome.storage.local.set).toHaveBeenLastCalledWith({
        [KEY]: ['fatigue', 'restingHr'],
      })
    );
  });

  it('should show a stored choice and let a section be shown again', async () => {
    await chrome.storage.local.set({ [KEY]: ['form', 'unknown'] });
    render(<AthletePanelSectionsCard />);
    await waitFor(() => expect(box(/form/i)).not.toBeChecked());

    fireEvent.click(box(/form/i));

    await waitFor(() => expect(box(/form/i)).toBeChecked());
    expect(chrome.storage.local.set).toHaveBeenLastCalledWith({ [KEY]: [] });
  });

  it('should disable the load check while This week is hidden', async () => {
    await chrome.storage.local.set({ [KEY]: ['thisWeek'] });
    render(<AthletePanelSectionsCard />);

    await waitFor(() => expect(box(/this week/i)).not.toBeChecked());
    expect(box(/next week load check/i)).toBeDisabled();
  });

  it('should be hidden when the browser has no side panel', () => {
    delete browser.sidePanel;

    const { container } = render(<AthletePanelSectionsCard />);

    expect(container).toBeEmptyDOMElement();
  });
});
