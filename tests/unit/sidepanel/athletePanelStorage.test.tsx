/**
 * Nothing about a resolved athlete is written to extension storage during a
 * panel session. The one deliberate exception is the id a developer types
 * into the dev-only lookup override, which goes to session storage only.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AthletePanel } from '@/sidepanel/AthletePanel';
import { STORAGE_KEYS } from '@/utils/constants';

vi.mock('@/hooks/useMyPeakAuth', () => ({
  useMyPeakAuth: (): unknown => ({ isAuthenticated: true, isLoading: false }),
}));
vi.mock('@/hooks/useConnectionSettings', () => ({
  useConnectionSettings: (): unknown => ({
    isPlanMyPeakEnabled: true,
    isLoading: false,
  }),
}));
vi.mock('@/hooks/usePlanMyPeakAccountMatch', () => ({
  usePlanMyPeakAccountMatch: (): unknown => ({ status: 'not-enforced' }),
}));

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';
const NAME = 'Example Athlete';
let typedId: string | null = null;

function respond(message: { type: string }): unknown {
  switch (message.type) {
    case 'RESOLVE_PLANMYPEAK_ATHLETE':
      if (typedId !== null) {
        return {
          success: true,
          data: {
            status: 'resolved',
            athleteId: typedId,
            displayName: 'Athlete 4100001 (lookup override)',
            source: 'override',
          },
        };
      }
      return {
        success: true,
        data: {
          status: 'resolved',
          athleteId: ATHLETE_ID,
          displayName: NAME,
          source: 'lookup',
        },
      };
    case 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD':
      return {
        success: true,
        data: {
          available: true,
          date: '2026-12-15',
          ctl: 61.25,
          atl: 70.5,
          tsb: -9.25,
          warmUp: false,
        },
      };
    case 'GET_PLANMYPEAK_ATHLETE_WEEK':
      return {
        success: true,
        data: {
          isoWeek: '2026-W51',
          completedTss: 210,
          plannedTss: 300,
          durationSeconds: 14400,
          activityCount: 3,
        },
      };
    default:
      return { success: true };
  }
}

function renderPanel(): void {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AthletePanel tabId={7} />
    </QueryClientProvider>
  );
}

function writes(area: 'local' | 'session'): string {
  return JSON.stringify(vi.mocked(chrome.storage[area].set).mock.calls);
}

describe('athlete panel storage', () => {
  beforeEach(async () => {
    typedId = null;
    await chrome.storage.local.set({
      [STORAGE_KEYS.PLANMYPEAK_ENVIRONMENT]: 'staging',
    });
    vi.mocked(chrome.storage.local.set).mockClear();
    vi.mocked(chrome.tabs.get).mockResolvedValue({
      id: 7,
      url: 'https://app.trainingpeaks.com/#calendar/athletes/4100001',
    } as never);
    vi.mocked(chrome.runtime.sendMessage).mockImplementation(((message: {
      type: string;
    }) => Promise.resolve(respond(message))) as never);
  });

  it('should write no athlete name, id or data anywhere for a looked-up athlete', async () => {
    renderPanel();

    await screen.findByRole('heading', { name: NAME });
    await screen.findByTestId('load-ctl');
    await screen.findByTestId('week-tss');
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    await screen.findByTestId('week-tss');

    expect(chrome.storage.session.set).not.toHaveBeenCalled();
    for (const fragment of [ATHLETE_ID, NAME, '4100001', '61.25', '2026-W51']) {
      expect(writes('local')).not.toContain(fragment);
    }
  });

  it('should write only the typed id, and only to session storage, for an override', async () => {
    const typed = '00000000-0000-4000-8000-000000000009';
    renderPanel();
    await screen.findByRole('heading', { name: NAME });

    // The panel offers the field once the athlete is unresolved.
    vi.mocked(chrome.runtime.sendMessage).mockImplementation(((message: {
      type: string;
    }) =>
      Promise.resolve(
        message.type === 'RESOLVE_PLANMYPEAK_ATHLETE' && typedId === null
          ? { success: true, data: { status: 'not_linked' } }
          : respond(message)
      )) as never);
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    const field = await screen.findByLabelText(/development only/i);
    fireEvent.change(field, { target: { value: typed } });
    typedId = typed;
    fireEvent.click(screen.getByRole('button', { name: /use this id/i }));

    await screen.findByRole('heading', {
      name: 'Athlete 4100001 (lookup override)',
    });
    await waitFor(() =>
      expect(chrome.storage.session.set).toHaveBeenCalledTimes(1)
    );
    expect(chrome.storage.session.set).toHaveBeenCalledWith({
      athlete_lookup_override: { 'staging:production:4100001': typed },
    });
    for (const fragment of [typed, 'lookup override', '61.25', '2026-W51']) {
      expect(writes('local')).not.toContain(fragment);
    }
  });
});
