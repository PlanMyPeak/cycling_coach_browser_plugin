import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { OpenAthletePanelButton } from '@/popup/components/OpenAthletePanelButton';
import {
  closeAthletePanelForTab,
  openAthletePanelForTab,
} from '@/services/athletePanelService';

let panelOpen = false;

vi.mock('@/hooks/useActiveTrainingPeaksTab', () => ({
  useActiveTrainingPeaksTab: (): number => 7,
}));

vi.mock('@/hooks/useAthletePanelOpen', () => ({
  useAthletePanelOpen: (): boolean => panelOpen,
}));

vi.mock('@/services/athletePanelService', () => ({
  openAthletePanelForTab: vi.fn(),
  closeAthletePanelForTab: vi.fn(),
}));

describe('OpenAthletePanelButton', () => {
  beforeEach(() => {
    vi.spyOn(window, 'close').mockImplementation(() => undefined);
  });

  afterEach(() => {
    panelOpen = false;
    vi.clearAllMocks();
  });

  it('should open the panel when it is closed', () => {
    render(<OpenAthletePanelButton />);

    fireEvent.click(
      screen.getByRole('button', { name: /open athlete panel/i })
    );

    expect(openAthletePanelForTab).toHaveBeenCalledWith(7);
    expect(closeAthletePanelForTab).not.toHaveBeenCalled();
  });

  it('should close the panel when it is already open', () => {
    panelOpen = true;
    render(<OpenAthletePanelButton />);

    const button = screen.getByRole('button', { name: /close athlete panel/i });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);

    expect(closeAthletePanelForTab).toHaveBeenCalledWith(7);
    expect(openAthletePanelForTab).not.toHaveBeenCalled();
  });
});
