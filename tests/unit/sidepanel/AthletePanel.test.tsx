import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AthletePanel } from '@/sidepanel/AthletePanel';
import type {
  AthletePanelState,
  UseAthletePanelResult,
} from '@/hooks/useAthletePanel';

const panelMock = vi.fn();
const overrideMock = vi.fn();

vi.mock('@/hooks/useAthletePanel', () => ({
  useAthletePanel: (): unknown => panelMock(),
}));
vi.mock('@/hooks/useAthleteLookupOverride', () => ({
  useAthleteLookupOverride: (): unknown => overrideMock(),
}));
vi.mock('@/hooks/usePlanMyPeakAppUrl', () => ({
  usePlanMyPeakAppUrl: (): string | null => 'https://portal.planmypeak.com',
}));

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';
const refresh = vi.fn();
const saveOverride = vi.fn();

function show(
  state: AthletePanelState,
  extra: Partial<UseAthletePanelResult> = {}
): void {
  panelMock.mockReturnValue({
    state,
    tabAthlete: { tpAthleteId: '4100001', tpEnvironment: 'production' },
    environment: 'production',
    hostLabel: 'portal.planmypeak.com',
    refresh,
    ...extra,
  });
}

function athleteState(
  overrides: Partial<Extract<AthletePanelState, { kind: 'athlete' }>> = {}
): AthletePanelState {
  return {
    kind: 'athlete',
    athlete: {
      athleteId: ATHLETE_ID,
      displayName: 'Example Athlete',
      source: 'lookup',
    },
    trainingLoad: {
      status: 'ready',
      data: {
        available: true,
        date: '2026-12-15',
        ctl: 61.49,
        atl: 70.5,
        tsb: -9.3,
        warmUp: false,
      },
    },
    week: {
      status: 'ready',
      data: {
        isoWeek: '2026-W51',
        completedTss: 210.4,
        plannedTss: 300,
        durationSeconds: 14460,
        activityCount: 3,
      },
    },
    ...overrides,
  };
}

describe('AthletePanel', () => {
  beforeEach(() => {
    overrideMock.mockReturnValue({ offered: false, save: saveOverride });
    saveOverride.mockResolvedValue(undefined);
  });

  it('should show a resolved athlete with rounded load, the week and the link', () => {
    show(athleteState());

    render(<AthletePanel tabId={7} />);

    expect(
      screen.getByRole('heading', { name: 'Example Athlete' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('load-ctl')).toHaveTextContent('61');
    expect(screen.getByTestId('load-atl')).toHaveTextContent('71');
    expect(screen.getByTestId('load-tsb')).toHaveTextContent('-9');
    expect(screen.getByText(/15 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByTestId('week-tss')).toHaveTextContent('210 / 300');
    expect(screen.getByTestId('week-duration')).toHaveTextContent('4h 01m');
    expect(screen.getByTestId('week-activities')).toHaveTextContent('3');
    const link = screen.getByRole('link', { name: /open in planmypeak/i });
    expect(link).toHaveAttribute(
      'href',
      `https://portal.planmypeak.com/athletes/${ATHLETE_ID}`
    );
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('should show zeros for an empty week, not an error', () => {
    show(
      athleteState({
        week: {
          status: 'ready',
          data: {
            isoWeek: '2026-W51',
            completedTss: 0,
            plannedTss: 0,
            durationSeconds: 0,
            activityCount: 0,
          },
        },
      })
    );

    render(<AthletePanel tabId={7} />);

    expect(screen.getByTestId('week-tss')).toHaveTextContent('0 / 0');
    expect(screen.getByTestId('week-duration')).toHaveTextContent('0h 00m');
  });

  it('should note that values are not yet stable while the series settles', () => {
    show(
      athleteState({
        trainingLoad: {
          status: 'ready',
          data: {
            available: true,
            date: '2026-12-15',
            ctl: 20,
            atl: 30,
            tsb: -10,
            warmUp: true,
          },
        },
      })
    );

    render(<AthletePanel tabId={7} />);

    expect(screen.getByText(/not yet stable/i)).toBeInTheDocument();
    expect(screen.getByTestId('load-ctl')).toHaveTextContent('20');
  });

  it('should say training load is not available yet and show no numbers', () => {
    show(
      athleteState({
        trainingLoad: { status: 'ready', data: { available: false } },
      })
    );

    render(<AthletePanel tabId={7} />);

    expect(
      screen.getByText(/training load is not available yet/i)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('load-ctl')).not.toBeInTheDocument();
    expect(screen.getByTestId('week-tss')).toBeInTheDocument();
  });

  it('should keep the name and training load when the week fails, with a retry', () => {
    const retry = vi.fn();
    show(athleteState({ week: { status: 'error', retry } }));

    render(<AthletePanel tabId={7} />);

    expect(
      screen.getByRole('heading', { name: 'Example Athlete' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('load-ctl')).toBeInTheDocument();
    expect(screen.queryByTestId('week-tss')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry this week/i }));
    expect(retry).toHaveBeenCalled();
  });

  it('should refresh everything from the refresh control', () => {
    show(athleteState());

    render(<AthletePanel tabId={7} />);
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));

    expect(refresh).toHaveBeenCalled();
  });

  it('should say the athlete is not linked and show no athlete data', () => {
    show({ kind: 'not_linked' });

    render(<AthletePanel tabId={7} />);

    expect(screen.getByText(/not linked in planmypeak/i)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByTestId('load-ctl')).not.toBeInTheDocument();
  });

  it('should say PlanMyPeak could not be reached and offer a retry', () => {
    const retry = vi.fn();
    show({ kind: 'unavailable', retry });

    render(<AthletePanel tabId={7} />);

    expect(
      screen.getByText(/planmypeak could not be reached/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });

  it('should ask the coach to sign in', () => {
    show({ kind: 'sign_in', reason: 'signed_out' });

    render(<AthletePanel tabId={7} />);

    expect(screen.getByText(/sign in to planmypeak/i)).toBeInTheDocument();
  });

  it('should explain that the connection is turned off', () => {
    show({ kind: 'sign_in', reason: 'connection_off' });

    render(<AthletePanel tabId={7} />);

    expect(screen.getByText(/connection is turned off/i)).toBeInTheDocument();
  });

  it('should explain an account mismatch', () => {
    show({ kind: 'mismatch' });

    render(<AthletePanel tabId={7} />);

    expect(screen.getByText(/accounts do not match/i)).toBeInTheDocument();
  });

  it("should prompt to open an athlete's calendar when the tab shows none", () => {
    show({ kind: 'no_athlete' }, { tabAthlete: null });

    render(<AthletePanel tabId={7} />);

    expect(screen.getByText(/open an athlete's calendar/i)).toBeInTheDocument();
  });

  it('should explain an unsupported TrainingPeaks environment', () => {
    show({ kind: 'unsupported' });

    render(<AthletePanel tabId={7} />);

    expect(
      screen.getByText(/not supported for this trainingpeaks environment/i)
    ).toBeInTheDocument();
  });

  it('should indicate a non-production PlanMyPeak environment', () => {
    show(athleteState(), {
      environment: 'staging',
      hostLabel: 'staging.app.planmypeak.com',
    });

    render(<AthletePanel tabId={7} />);

    expect(screen.getByText(/staging planmypeak target/i)).toBeInTheDocument();
  });

  describe('dev-only lookup override field', () => {
    const LABEL = /planmypeak athlete id \(development only\)/i;

    it.each([
      ['not linked', { kind: 'not_linked' } as AthletePanelState],
      [
        'unavailable',
        { kind: 'unavailable', retry: vi.fn() } as AthletePanelState,
      ],
    ])('should be offered when the athlete is %s', (_name, state) => {
      overrideMock.mockReturnValue({ offered: true, save: saveOverride });
      show(state);

      render(<AthletePanel tabId={7} />);

      expect(screen.getByLabelText(LABEL)).toBeInTheDocument();
    });

    it('should be absent when the build or environment does not offer it', () => {
      show({ kind: 'not_linked' });

      render(<AthletePanel tabId={7} />);

      expect(screen.queryByLabelText(LABEL)).not.toBeInTheDocument();
    });

    it('should be absent with no athlete in the tab when it is not offered', () => {
      show({ kind: 'no_athlete' }, { tabAthlete: null });

      render(<AthletePanel tabId={7} />);

      expect(screen.queryByLabelText(LABEL)).not.toBeInTheDocument();
    });

    it('should show a typed id without saving it when the tab shows no athlete', async () => {
      const setTypedAthleteId = vi.fn();
      overrideMock.mockReturnValue({ offered: true, save: saveOverride });
      show({ kind: 'no_athlete' }, { tabAthlete: null, setTypedAthleteId });
      render(<AthletePanel tabId={7} />);

      fireEvent.change(screen.getByLabelText(LABEL), {
        target: { value: ATHLETE_ID },
      });
      fireEvent.click(screen.getByRole('button', { name: /use this id/i }));

      await waitFor(() =>
        expect(setTypedAthleteId).toHaveBeenCalledWith(ATHLETE_ID)
      );
      expect(saveOverride).not.toHaveBeenCalled();
    });

    it('should show the error when a typed id is refused', async () => {
      const setTypedAthleteId = vi.fn(() => {
        throw new Error('not a valid id');
      });
      overrideMock.mockReturnValue({ offered: true, save: saveOverride });
      show({ kind: 'no_athlete' }, { tabAthlete: null, setTypedAthleteId });
      render(<AthletePanel tabId={7} />);

      fireEvent.change(screen.getByLabelText(LABEL), {
        target: { value: 'bad id' },
      });
      fireEvent.click(screen.getByRole('button', { name: /use this id/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'not a valid id'
      );
    });

    it('should save the typed id', async () => {
      overrideMock.mockReturnValue({ offered: true, save: saveOverride });
      show({ kind: 'not_linked' });

      render(<AthletePanel tabId={7} />);
      fireEvent.change(screen.getByLabelText(LABEL), {
        target: { value: ATHLETE_ID },
      });
      fireEvent.click(screen.getByRole('button', { name: /use this id/i }));

      await waitFor(() =>
        expect(saveOverride).toHaveBeenCalledWith(ATHLETE_ID)
      );
    });

    it('should show the error and keep the state when the id is refused', async () => {
      overrideMock.mockReturnValue({ offered: true, save: saveOverride });
      saveOverride.mockRejectedValue(
        new Error(
          'A PlanMyPeak athlete id is 1 to 64 letters, digits and hyphens'
        )
      );
      show({ kind: 'not_linked' });

      render(<AthletePanel tabId={7} />);
      fireEvent.change(screen.getByLabelText(LABEL), {
        target: { value: 'a/b' },
      });
      fireEvent.click(screen.getByRole('button', { name: /use this id/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        /letters, digits and hyphens/
      );
      expect(screen.getByText(/not linked in planmypeak/i)).toBeInTheDocument();
    });

    it('should mark an overridden athlete and let the developer clear it', async () => {
      overrideMock.mockReturnValue({ offered: true, save: saveOverride });
      show(
        athleteState({
          athlete: {
            athleteId: ATHLETE_ID,
            displayName: 'Athlete 4100001 (lookup override)',
            source: 'override',
          },
        })
      );

      render(<AthletePanel tabId={7} />);

      expect(
        screen.getByRole('heading', {
          name: 'Athlete 4100001 (lookup override)',
        })
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /clear override/i }));
      await waitFor(() => expect(saveOverride).toHaveBeenCalledWith(''));
    });

    it('should offer no clear control for an athlete resolved by the lookup', () => {
      overrideMock.mockReturnValue({ offered: true, save: saveOverride });
      show(athleteState());

      render(<AthletePanel tabId={7} />);

      expect(
        screen.queryByRole('button', { name: /clear override/i })
      ).not.toBeInTheDocument();
    });
  });
});
