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
const PROFILE_NAME = 'Recorded Name';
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
          days: [
            {
              date: '2020-01-01',
              ctl: 61.25,
              atl: 70.5,
              tsb: -9.25,
              warmUp: false,
            },
          ],
        },
      };
    case 'GET_PLANMYPEAK_ATHLETE_WEEK':
      return {
        success: true,
        data: {
          weeks: [
            {
              isoWeek: '2026-W51',
              completedTss: 210,
              plannedTss: 300,
              durationSeconds: 14400,
              plannedDurationSeconds: null,
              activityCount: 3,
              plannedActivityCount: null,
              distanceMeters: 73912,
              energyKilojoules: null,
            },
          ],
        },
      };
    case 'GET_PLANMYPEAK_ATHLETE_PROFILE':
      return {
        success: true,
        data: { displayName: PROFILE_NAME, timeZone: 'Australia/Sydney' },
      };
    case 'GET_PLANMYPEAK_ATHLETE_LOAD_CHECK':
      return {
        success: true,
        data: { available: true, score: 82, headline: 'Headline text' },
      };
    case 'GET_PLANMYPEAK_ATHLETE_WELLNESS':
      return {
        success: true,
        data: {
          days: [
            { date: '2020-01-01', restingHeartRateBpm: 46.5, sleepHours: 8 },
          ],
        },
      };
    case 'GET_PLANMYPEAK_ATHLETE_PEAK_POWER':
      return {
        success: true,
        data: {
          range: { start: '2020-01-01', end: '2020-03-30' },
          workoutsWithPower: 1,
          allTime: [{ durationSeconds: 300, watts: 987.65 }],
          days: [{ date: '2020-01-02', values: { power300: 345.67 } }],
        },
      };
    case 'GET_PLANMYPEAK_ATHLETE_POWER_MODEL':
      return {
        success: true,
        data: {
          range: { start: '2020-01-01', end: '2020-03-30' },
          workoutsWithPower: 1,
          points: [{ durationSeconds: 300, watts: 345.67 }],
          model: {
            ftp: 251.75,
            maxPower: 1234.5,
            levels: [],
            curve: [{ durationSeconds: 300, watts: 333.33 }],
          },
        },
      };
    case 'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE':
      return {
        success: true,
        data: {
          range: { start: '2020-01-01', end: '2020-03-30' },
          workoutsWithPower: 1,
          freshPeaks: [{ durationSeconds: 300, watts: 345.67 }],
          afterWork: [
            {
              thresholdKj: 1000,
              workoutsPastThreshold: 1,
              peaks: [
                {
                  durationSeconds: 300,
                  watts: 311.11,
                  decline: -0.0999,
                  rating: 'good',
                },
              ],
            },
          ],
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
    await screen.findByTestId('card-ctl-value');
    await screen.findByTestId('progress-tss');
    await screen.findByTestId('peak-300');
    await screen.findByTestId('curve-ftp-value');
    await screen.findByTestId('fatigue-300-1000');
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    await screen.findByTestId('progress-tss');

    expect(chrome.storage.session.set).not.toHaveBeenCalled();
    for (const fragment of [
      ATHLETE_ID,
      NAME,
      PROFILE_NAME,
      'Sydney',
      '4100001',
      '61.25',
      '46.5',
      '73912',
      'Headline text',
      '2026-W51',
      '987.65',
      '345.67',
      '251.75',
      '1234.5',
      '333.33',
      '311.11',
      '0.0999',
    ]) {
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

    // An overridden athlete is named from their own PlanMyPeak record.
    await screen.findByRole('heading', { name: PROFILE_NAME });
    await waitFor(() =>
      expect(chrome.storage.session.set).toHaveBeenCalledTimes(1)
    );
    expect(chrome.storage.session.set).toHaveBeenCalledWith({
      athlete_lookup_override: { 'staging:production:4100001': typed },
    });
    for (const fragment of [
      typed,
      'lookup override',
      PROFILE_NAME,
      '61.25',
      '46.5',
      '2026-W51',
    ]) {
      expect(writes('local')).not.toContain(fragment);
    }
  });
});
