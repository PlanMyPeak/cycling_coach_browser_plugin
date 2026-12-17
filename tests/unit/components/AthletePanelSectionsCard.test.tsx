import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';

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

  it('should list every section across the two tabs, all shown by default', async () => {
    render(<AthletePanelSectionsCard />);

    await waitFor(() => expect(box(/fitness/i)).toBeEnabled());
    const athleteBoxes = screen.getAllByRole('checkbox');
    expect(athleteBoxes).toHaveLength(11);

    fireEvent.click(screen.getByRole('tab', { name: /workout view/i }));
    const workoutBoxes = screen.getAllByRole('checkbox');
    expect(workoutBoxes).toHaveLength(6);

    for (const entry of [...athleteBoxes, ...workoutBoxes]) {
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

    await waitFor(() => expect(box(/^this week$/i)).not.toBeChecked());
    expect(box(/next week load check/i)).toBeDisabled();
  });

  it('should show one view at a time as tabs, the athlete view first', async () => {
    render(<AthletePanelSectionsCard />);
    await waitFor(() => expect(box(/fitness/i)).toBeEnabled());

    const athleteTab = screen.getByRole('tab', { name: /athlete view/i });
    const workoutTab = screen.getByRole('tab', { name: /workout view/i });
    expect(athleteTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Training load')).toBeInTheDocument();
    expect(screen.getByText('Power, last 90 days')).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: 'Coach feedback' })
    ).toBeNull();

    fireEvent.click(workoutTab);

    expect(workoutTab).toHaveAttribute('aria-selected', 'true');
    const panel = screen.getByRole('tabpanel', { name: /workout view/i });
    expect(
      within(panel).getByRole('checkbox', { name: 'Coach feedback' })
    ).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: /fitness/i })).toBeNull();
  });

  it('should move between tabs with the arrow keys', async () => {
    render(<AthletePanelSectionsCard />);
    await waitFor(() => expect(box(/fitness/i)).toBeEnabled());

    fireEvent.keyDown(screen.getByRole('tab', { name: /athlete view/i }), {
      key: 'ArrowRight',
    });

    const workoutTab = screen.getByRole('tab', { name: /workout view/i });
    expect(workoutTab).toHaveAttribute('aria-selected', 'true');
    expect(workoutTab).toHaveFocus();
  });

  it('should count the shown sections of a view with something hidden', async () => {
    await chrome.storage.local.set({ [KEY]: ['compliance', 'similarEfforts'] });
    render(<AthletePanelSectionsCard />);

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: /workout view/i })
      ).toHaveTextContent('4/6')
    );
    expect(
      screen.getByRole('tab', { name: /athlete view/i })
    ).toHaveTextContent('11');
  });

  it('should hide every section of one view and leave the other alone', async () => {
    await chrome.storage.local.set({ [KEY]: ['fitness'] });
    render(<AthletePanelSectionsCard />);
    await waitFor(() => expect(box(/fitness/i)).not.toBeChecked());

    fireEvent.click(screen.getByRole('tab', { name: /workout view/i }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Hide all (Workout view)' })
    );

    await waitFor(() =>
      expect(chrome.storage.local.set).toHaveBeenLastCalledWith({
        [KEY]: [
          'fitness',
          'coachFeedback',
          'activityProfile',
          'aerobicDecoupling',
          'similarEfforts',
          'activityComparison',
          'compliance',
        ],
      })
    );
    fireEvent.click(screen.getByRole('tab', { name: /athlete view/i }));
    fireEvent.click(screen.getByRole('tab', { name: /athlete view/i }));
    expect(box(/^fatigue \(atl\)$/i)).toBeChecked();
  });

  it('should offer Show all for a view with a hidden section', async () => {
    await chrome.storage.local.set({ [KEY]: ['fitness', 'compliance'] });
    render(<AthletePanelSectionsCard />);
    await waitFor(() => expect(box(/fitness/i)).not.toBeChecked());

    fireEvent.click(
      screen.getByRole('button', { name: 'Show all (Athlete view)' })
    );

    await waitFor(() =>
      expect(chrome.storage.local.set).toHaveBeenLastCalledWith({
        [KEY]: ['compliance'],
      })
    );
  });

  it('should be hidden when the browser has no side panel', () => {
    delete browser.sidePanel;

    const { container } = render(<AthletePanelSectionsCard />);

    expect(container).toBeEmptyDOMElement();
  });
});
