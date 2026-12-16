import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AthletePanelChipSettingCard } from '@/popup/components/AthletePanelChipSettingCard';
import { STORAGE_KEYS } from '@/utils/constants';

type ChromeWithPanel = typeof chrome & {
  sidePanel?: { setOptions: ReturnType<typeof vi.fn> };
};
const browser = chrome as ChromeWithPanel;

describe('AthletePanelChipSettingCard', () => {
  beforeEach(() => {
    browser.sidePanel = { setOptions: vi.fn(() => Promise.resolve()) };
  });

  afterEach(() => {
    delete browser.sidePanel;
  });

  it('should show the chip as on by default', async () => {
    render(<AthletePanelChipSettingCard />);

    expect(await screen.findByRole('checkbox')).toBeChecked();
  });

  it('should show a dismissed chip as off and turn it back on', async () => {
    await chrome.storage.local.set({
      [STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED]: true,
    });
    render(<AthletePanelChipSettingCard />);
    const toggle = await screen.findByRole('checkbox');
    await waitFor(() => expect(toggle).not.toBeChecked());

    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).toBeChecked());
    expect(chrome.storage.local.set).toHaveBeenLastCalledWith({
      [STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED]: false,
    });
  });

  it('should store a boolean when the chip is turned off', async () => {
    render(<AthletePanelChipSettingCard />);

    fireEvent.click(await screen.findByRole('checkbox'));

    await waitFor(() =>
      expect(chrome.storage.local.set).toHaveBeenLastCalledWith({
        [STORAGE_KEYS.ATHLETE_PANEL_CHIP_DISMISSED]: true,
      })
    );
  });

  it('should render nothing when the browser has no side panel', () => {
    delete browser.sidePanel;

    const { container } = render(<AthletePanelChipSettingCard />);

    expect(container).toBeEmptyDOMElement();
  });
});
