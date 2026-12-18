import { beforeEach, describe, expect, it } from 'vitest';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { AutoAuthRefreshSettingCard } from '@/popup/components/AutoAuthRefreshSettingCard';
import { STORAGE_KEYS } from '@/utils/constants';

describe('AutoAuthRefreshSettingCard', () => {
  beforeEach(async () => {
    await chrome.storage.local.clear();
  });

  it('is checked by default and stores the choice when unchecked', async () => {
    render(<AutoAuthRefreshSettingCard />);
    const box = screen.getByRole('checkbox', {
      name: /refresh sign-in automatically/i,
    });
    expect(box).toBeChecked();

    await act(async () => {
      fireEvent.click(box);
    });

    expect(box).not.toBeChecked();
    const stored = await chrome.storage.local.get([
      STORAGE_KEYS.AUTH_AUTO_REFRESH,
    ]);
    expect(stored[STORAGE_KEYS.AUTH_AUTO_REFRESH]).toBe(false);
  });

  it('reflects a stored off value', async () => {
    await chrome.storage.local.set({ [STORAGE_KEYS.AUTH_AUTO_REFRESH]: false });
    render(<AutoAuthRefreshSettingCard />);

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: /refresh sign-in automatically/i })
      ).not.toBeChecked();
    });
  });
});
