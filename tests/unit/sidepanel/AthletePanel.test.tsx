import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { AthletePanel } from '@/sidepanel/AthletePanel';
import type {
  AthletePanelState,
  UseAthletePanelResult,
} from '@/hooks/useAthletePanel';
import type {
  PlanMyPeakAthleteFatigueResistance,
  PlanMyPeakAthletePeakPower,
  PlanMyPeakAthletePowerModel,
  PlanMyPeakAthleteWeek,
} from '@/schemas/planMyPeakAthlete.schema';
import {
  athletePanelSectionVisibility,
  type AthletePanelSectionKey,
} from '@/utils/athletePanelSections';

const panelMock = vi.fn();
const sectionsMock = vi.fn();

vi.mock('@/hooks/useAthletePanel', () => ({
  useAthletePanel: (...args: unknown[]): unknown => panelMock(...args),
}));
vi.mock('@/hooks/useAthletePanelSections', () => ({
  useAthletePanelSections: (): unknown => sectionsMock(),
}));
const activityMock = vi.fn();
vi.mock('@/hooks/useActivityPanel', () => ({
  useActivityPanel: (...args: unknown[]): unknown => activityMock(...args),
}));
const workoutViewMock = vi.fn();
vi.mock('@/hooks/useTabWorkoutView', () => ({
  useTabWorkoutView: (): unknown => workoutViewMock(),
}));
vi.mock('@/hooks/usePlanMyPeakAppUrl', () => ({
  usePlanMyPeakAppUrl: (): string | null => 'https://portal.planmypeak.com',
}));

const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';
const refresh = vi.fn();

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

const TODAY = '2026-12-16';

function loadDay(
  date: string,
  ctl: number,
  atl: number,
  warmUp = false
): { date: string; ctl: number; atl: number; tsb: number; warmUp: boolean } {
  return { date, ctl, atl, tsb: ctl - atl, warmUp };
}

function week(
  isoWeek: string,
  completedTss: number,
  plannedTss: number,
  extra: Record<string, number | null> = {}
): PlanMyPeakAthleteWeek {
  return {
    isoWeek,
    completedTss,
    plannedTss,
    durationSeconds: 0,
    plannedDurationSeconds: null,
    activityCount: 0,
    plannedActivityCount: null,
    distanceMeters: null,
    energyKilojoules: null,
    ...extra,
  };
}

const CURRENT_WEEK = week('2026-W51', 146.2, 66.4, {
  durationSeconds: 9120,
  plannedDurationSeconds: 5640,
  activityCount: 2,
  plannedActivityCount: 2,
  distanceMeters: 73912,
  energyKilojoules: 1300.4,
});

const POWER_RANGE = { start: '2026-09-18', end: TODAY };

const PEAK_POWER: PlanMyPeakAthletePeakPower = {
  range: POWER_RANGE,
  workoutsWithPower: 3,
  allTime: [
    { durationSeconds: 5, watts: 1000 },
    { durationSeconds: 60, watts: 400.4 },
    { durationSeconds: 300, watts: 320 },
  ],
  days: [
    {
      date: '2026-10-01',
      values: { power5: 900, power60: 380, power1200: 200, power30: 600 },
    },
    {
      date: '2026-10-08',
      values: { power5: 880, power60: 400.4, power1200: 207 },
    },
    { date: '2026-10-15', values: { power1200: 214, normalized3600: 190 } },
  ],
};

const POWER_MODEL: PlanMyPeakAthletePowerModel = {
  range: POWER_RANGE,
  workoutsWithPower: 12,
  points: [
    { durationSeconds: 5, watts: 900 },
    { durationSeconds: 60, watts: 410 },
    { durationSeconds: 3600, watts: 240 },
  ],
  model: {
    ftp: 250.4,
    maxPower: 1010.2,
    levels: [
      {
        key: 'neuromuscular',
        minPower: 800,
        maxPower: null,
        minDurationSeconds: 3,
        maxDurationSeconds: 12,
      },
      {
        key: 'threshold',
        minPower: 237.9,
        maxPower: 262.9,
        minDurationSeconds: null,
        maxDurationSeconds: null,
      },
      {
        key: 'recovery',
        minPower: null,
        maxPower: 137.7,
        minDurationSeconds: null,
        maxDurationSeconds: null,
      },
    ],
    curve: [
      { durationSeconds: 5, watts: 880 },
      { durationSeconds: 3600, watts: 245 },
    ],
  },
};

const FATIGUE_RESISTANCE: PlanMyPeakAthleteFatigueResistance = {
  range: POWER_RANGE,
  workoutsWithPower: 9,
  freshPeaks: [
    { durationSeconds: 300, watts: 320 },
    { durationSeconds: 1200, watts: 270 },
  ],
  afterWork: [
    {
      thresholdKj: 1000,
      workoutsPastThreshold: 4,
      peaks: [
        { durationSeconds: 300, watts: 296, decline: -0.075, rating: 'good' },
        { durationSeconds: 1200, watts: null, decline: null, rating: null },
      ],
    },
    {
      thresholdKj: 1500,
      workoutsPastThreshold: 0,
      peaks: [
        { durationSeconds: 300, watts: 0, decline: -1, rating: 'bad' },
        { durationSeconds: 1200, watts: 0, decline: -1, rating: 'bad' },
      ],
    },
  ],
};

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
    today: TODAY,
    trainingLoad: {
      status: 'ready',
      data: {
        available: true,
        days: [
          loadDay('2026-12-09', 38.2, 31.1),
          loadDay('2026-12-15', 39.1, 40),
          loadDay(TODAY, 40.4, 43.6),
        ],
      },
    },
    week: {
      status: 'ready',
      data: {
        weeks: [
          week('2026-W47', 300, 300),
          week('2026-W48', 250, 300),
          week('2026-W49', 286, 300),
          week('2026-W50', 300, 362),
          CURRENT_WEEK,
        ],
      },
    },
    loadCheck: {
      status: 'ready',
      data: { available: false, reason: 'no_planned_next_week' },
    },
    peakPower: { status: 'ready', data: PEAK_POWER },
    powerModel: { status: 'ready', data: POWER_MODEL },
    fatigueResistance: { status: 'ready', data: FATIGUE_RESISTANCE },
    wellness: {
      status: 'ready',
      data: {
        days: [
          { date: '2026-12-15', restingHeartRateBpm: 45.6, sleepHours: 7 },
          { date: TODAY, restingHeartRateBpm: 46.2, sleepHours: 8.083 },
        ],
      },
    },
    ...overrides,
  };
}

function showSections(
  hidden: AthletePanelSectionKey[] = [],
  isLoaded = true
): void {
  sectionsMock.mockReturnValue({
    isLoaded,
    visibility: athletePanelSectionVisibility(hidden),
    setVisible: vi.fn(),
  });
}

describe('AthletePanel', () => {
  beforeEach(() => {
    showSections();
    workoutViewMock.mockReturnValue(null);
    activityMock.mockReset();
    activityMock.mockReturnValue({ kind: 'not_available' });
  });

  it('should show the athlete, the link and the training state as the dashboard does', () => {
    show(athleteState());

    render(<AthletePanel tabId={7} />);

    expect(
      screen.getByRole('heading', { name: 'Example Athlete' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('card-ctl-value')).toHaveTextContent('40');
    expect(screen.getByTestId('card-ctl-change')).toHaveTextContent('+2');
    expect(screen.getByTestId('card-ctl')).toHaveTextContent(
      '42-day training load · vs last week'
    );
    expect(screen.getByTestId('card-atl-value')).toHaveTextContent('44');
    expect(screen.getByTestId('card-atl-change')).toHaveTextContent('+13');
    expect(screen.getByTestId('card-tsb-value')).toHaveTextContent('-3');
    expect(screen.queryByTestId('card-tsb-change')).not.toBeInTheDocument();
    expect(screen.getByTestId('card-tsb')).toHaveTextContent(
      'Grey zone — maintaining'
    );
    expect(screen.getAllByTestId('trend-line')).toHaveLength(4);
    const link = screen.getByRole('link', { name: /open in planmypeak/i });
    expect(link).toHaveAttribute(
      'href',
      `https://portal.planmypeak.com/athletes/${ATHLETE_ID}`
    );
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('should paint a falling change differently from a rising one', () => {
    show(
      athleteState({
        trainingLoad: {
          status: 'ready',
          data: {
            available: true,
            days: [loadDay('2026-12-09', 45, 50), loadDay(TODAY, 40.4, 43.6)],
          },
        },
      })
    );

    render(<AthletePanel tabId={7} />);

    const falling = screen.getByTestId('card-ctl-change');
    expect(falling).toHaveTextContent('-5');
    expect(falling.className).toContain('#b91c1c');
  });

  it('should show resting heart rate with today and sleep', () => {
    show(athleteState());

    render(<AthletePanel tabId={7} />);

    const card = screen.getByTestId('card-resting-hr');
    expect(screen.getByTestId('card-resting-hr-value')).toHaveTextContent('46');
    expect(card).toHaveTextContent('bpm');
    expect(card).toHaveTextContent('today 46 bpm · sleep 8 h 05 min');
  });

  it.each([
    ['nothing was recorded', { status: 'ready', data: { days: [] } }],
    ['the read failed', { status: 'error', retry: vi.fn() }],
    ['it is still loading', { status: 'loading' }],
  ] as const)(
    'should leave the resting heart rate card out when %s',
    (_name, wellness) => {
      show(athleteState({ wellness }));

      render(<AthletePanel tabId={7} />);

      expect(screen.queryByTestId('card-resting-hr')).not.toBeInTheDocument();
      expect(screen.getByTestId('card-ctl-value')).toHaveTextContent('40');
    }
  );

  it('should show this week against its plan with the recent figures', () => {
    show(athleteState());

    render(<AthletePanel tabId={7} />);

    const card = screen.getByTestId('card-this-week');
    expect(card).toHaveTextContent('Mon 14 - Sun 20 Dec');
    expect(screen.getByTestId('progress-tss')).toHaveTextContent('146/ 66');
    expect(screen.getByTestId('progress-tss')).toHaveTextContent('220%');
    expect(screen.getByTestId('progress-duration')).toHaveTextContent(
      '2 h 32 min/ 1 h 34 min'
    );
    expect(screen.getByTestId('progress-duration')).toHaveTextContent('162%');
    expect(screen.getByTestId('progress-sessions')).toHaveTextContent('2/ 2');
    expect(screen.getByTestId('progress-sessions')).toHaveTextContent('100%');
    expect(screen.getByTestId('week-distance')).toHaveTextContent('73.9 km');
    expect(screen.getByTestId('week-work')).toHaveTextContent('1,300 kJ');
    expect(screen.getByTestId('week-compliance')).toHaveTextContent('90%');
    expect(screen.getByTestId('week-average')).toHaveTextContent('284 TSS');
  });

  it('should explain why next week has no load score', () => {
    show(athleteState());

    render(<AthletePanel tabId={7} />);

    const panel = screen.getByTestId('load-check');
    expect(panel).toHaveTextContent('Next week load check');
    expect(panel).toHaveTextContent(
      "No planned workouts next week. Schedule next week's plan to see how it stacks up against recent training."
    );
    expect(screen.queryByTestId('load-score')).not.toBeInTheDocument();
  });

  it.each([
    [42.4, '42', '#fee2e2'],
    [60, '60', '#fef3c7'],
    [82.6, '83', '#dcfce7'],
  ])(
    'should show a load score of %f as %s with its tone',
    (score, shown, tone) => {
      show(
        athleteState({
          loadCheck: {
            status: 'ready',
            data: { available: true, score, headline: 'A sensible step up.' },
          },
        })
      );

      render(<AthletePanel tabId={7} />);

      const tile = screen.getByRole('img', {
        name: `Load progression ${shown} out of 100`,
      });
      expect(tile).toHaveTextContent(`${shown}/ 100`);
      expect(tile.className).toContain(tone);
      expect(screen.getByTestId('load-check')).toHaveTextContent(
        'A sensible step up.'
      );
    }
  );

  it('should keep the week when the load check fails, with a retry', () => {
    const retry = vi.fn();
    show(athleteState({ loadCheck: { status: 'error', retry } }));

    render(<AthletePanel tabId={7} />);

    expect(screen.getByTestId('progress-tss')).toHaveTextContent('146');
    fireEvent.click(screen.getByRole('button', { name: /retry load check/i }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('should not show the load check until the week itself is shown', () => {
    show(athleteState({ week: { status: 'loading' } }));

    render(<AthletePanel tabId={7} />);

    expect(screen.queryByTestId('load-check')).not.toBeInTheDocument();
  });

  it('should show zeros and dashes for an empty week, not an error', () => {
    show(
      athleteState({
        week: { status: 'ready', data: { weeks: [week('2026-W51', 0, 0)] } },
      })
    );

    render(<AthletePanel tabId={7} />);

    expect(screen.getByTestId('progress-tss')).toHaveTextContent('0/ 0');
    expect(screen.getByTestId('progress-tss')).toHaveTextContent('—');
    expect(screen.getByTestId('progress-duration')).toHaveTextContent(
      '0 min/ —'
    );
    expect(screen.getByTestId('week-distance')).toHaveTextContent('—');
    expect(screen.getByTestId('week-average')).toHaveTextContent('—');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('should say the values are still calibrating while the series settles', () => {
    show(
      athleteState({
        trainingLoad: {
          status: 'ready',
          data: {
            available: true,
            days: [loadDay(TODAY, 40.4, 43.6, true)],
          },
        },
      })
    );

    render(<AthletePanel tabId={7} />);

    expect(screen.getByTestId('card-ctl')).toHaveTextContent(
      'Still calibrating · 42-day training load · vs last week'
    );
    expect(screen.queryByTestId('card-ctl-change')).not.toBeInTheDocument();
  });

  it('should say fitness is unavailable and show no numbers', () => {
    show(
      athleteState({
        trainingLoad: { status: 'ready', data: { available: false } },
      })
    );

    render(<AthletePanel tabId={7} />);

    expect(screen.getAllByText('Fitness unavailable')).toHaveLength(3);
    expect(screen.queryByTestId('card-ctl-value')).not.toBeInTheDocument();
  });

  it('should keep the name and training state when the week fails, with a retry', () => {
    const retry = vi.fn();
    show(athleteState({ week: { status: 'error', retry } }));

    render(<AthletePanel tabId={7} />);

    expect(
      screen.getByRole('heading', { name: 'Example Athlete' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('card-ctl-value')).toHaveTextContent('40');
    fireEvent.click(screen.getByRole('button', { name: /retry this week/i }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('should keep the week when training load fails, with a retry', () => {
    const retry = vi.fn();
    show(athleteState({ trainingLoad: { status: 'error', retry } }));

    render(<AthletePanel tabId={7} />);

    expect(screen.getByTestId('progress-tss')).toHaveTextContent('146');
    fireEvent.click(
      screen.getByRole('button', { name: /retry training load/i })
    );
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('should refresh everything from the refresh control', () => {
    show(athleteState());

    render(<AthletePanel tabId={7} />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  describe('sections chosen by the coach', () => {
    it('should leave out the cards the coach has hidden', () => {
      show(athleteState());
      showSections(['fatigue', 'restingHr']);

      render(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('card-ctl')).toBeInTheDocument();
      expect(screen.getByTestId('card-tsb')).toBeInTheDocument();
      expect(screen.queryByTestId('card-atl')).not.toBeInTheDocument();
      expect(screen.queryByTestId('card-resting-hr')).not.toBeInTheDocument();
      expect(screen.getByTestId('card-this-week')).toBeInTheDocument();
    });

    it('should keep the week and drop only the load check when that is hidden', () => {
      show(athleteState());
      showSections(['loadCheck']);

      render(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('progress-tss')).toBeInTheDocument();
      expect(screen.queryByTestId('load-check')).not.toBeInTheDocument();
    });

    it('should drop the load check with the week it belongs to', () => {
      show(athleteState());
      showSections(['thisWeek']);

      render(<AthletePanel tabId={7} />);

      expect(screen.queryByTestId('card-this-week')).not.toBeInTheDocument();
      expect(screen.queryByTestId('load-check')).not.toBeInTheDocument();
      expect(screen.getByTestId('card-ctl')).toBeInTheDocument();
    });

    it('should ask only for what is shown', () => {
      show(athleteState());
      showSections(['fitness', 'fatigue', 'form', 'thisWeek']);

      render(<AthletePanel tabId={7} />);

      expect(panelMock).toHaveBeenLastCalledWith(7, {
        trainingLoad: false,
        week: false,
        wellness: true,
        loadCheck: false,
        peakPower: true,
        powerModel: true,
        fatigueResistance: true,
      });
    });

    it('should show the power sections and hide each one on its own', () => {
      show(athleteState());
      showSections(['dailyPeaks', 'powerCurve']);

      render(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('card-range-peaks')).toBeInTheDocument();
      expect(screen.getByTestId('card-power-levels')).toBeInTheDocument();
      expect(screen.getByTestId('card-fatigue-resistance')).toBeInTheDocument();
      expect(screen.queryByTestId('card-daily-peaks')).not.toBeInTheDocument();
      expect(screen.queryByTestId('card-power-curve')).not.toBeInTheDocument();
    });

    it('should keep a shared power read while either of its sections is shown', () => {
      show(athleteState());
      showSections(['rangePeaks', 'powerLevels', 'powerCurve']);

      render(<AthletePanel tabId={7} />);

      expect(panelMock).toHaveBeenLastCalledWith(
        7,
        expect.objectContaining({
          peakPower: true,
          powerModel: false,
          fatigueResistance: true,
        })
      );
    });

    it('should keep the name and the link and say so when everything is hidden', () => {
      show(athleteState());
      showSections([
        'fitness',
        'fatigue',
        'form',
        'restingHr',
        'thisWeek',
        'loadCheck',
        'rangePeaks',
        'dailyPeaks',
        'powerLevels',
        'powerCurve',
        'fatigueResistance',
      ]);

      render(<AthletePanel tabId={7} />);

      expect(
        screen.getByRole('heading', { name: 'Example Athlete' })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /open in planmypeak/i })
      ).toBeInTheDocument();
      expect(screen.getByText(/every section is hidden/i)).toBeInTheDocument();
      expect(screen.queryByLabelText('Training state')).not.toBeInTheDocument();
    });

    it('should show and request nothing until the choice has been read', () => {
      show(athleteState());
      showSections([], false);

      render(<AthletePanel tabId={7} />);

      expect(screen.queryByTestId('card-ctl')).not.toBeInTheDocument();
      expect(screen.queryByText(/every section is hidden/i)).toBeNull();
      expect(panelMock).toHaveBeenLastCalledWith(7, {
        trainingLoad: false,
        week: false,
        wellness: false,
        loadCheck: false,
        peakPower: false,
        powerModel: false,
        fatigueResistance: false,
      });
    });
  });

  it('should say the athlete was not found and show no athlete data', () => {
    show({ kind: 'not_linked' });

    render(<AthletePanel tabId={7} />);

    expect(
      screen.getByText(/athlete not found in planmypeak/i)
    ).toBeInTheDocument();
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

  describe('TrainingPeaks athlete id', () => {
    it('should show the id of the athlete in the tab beside their data', () => {
      show(athleteState());

      render(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('tp-athlete-id')).toHaveTextContent(
        'TrainingPeaks athlete 4100001'
      );
    });

    it('should show the id when the athlete is not linked', () => {
      show({ kind: 'not_linked' });

      render(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('tp-athlete-id')).toHaveTextContent(
        'TrainingPeaks athlete 4100001'
      );
    });

    it('should name the sandbox when the tab is on it', () => {
      show(
        { kind: 'unsupported' },
        { tabAthlete: { tpAthleteId: '4100002', tpEnvironment: 'sandbox' } }
      );

      render(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('tp-athlete-id')).toHaveTextContent(
        'TrainingPeaks athlete 4100002 · sandbox'
      );
    });

    it('should show no id when the tab shows no athlete', () => {
      show({ kind: 'no_athlete' }, { tabAthlete: null });

      render(<AthletePanel tabId={7} />);

      expect(screen.queryByTestId('tp-athlete-id')).not.toBeInTheDocument();
    });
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

  describe('workout open on the TrainingPeaks calendar', () => {
    const OPEN = { tpAthleteId: '4100001', tpWorkoutId: '9000001' };

    it('should show the activity in place of the athlete sections', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue(OPEN);

      render(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('activity-view')).toHaveTextContent(
        'TrainingPeaks workout 9000001'
      );
      expect(screen.queryByTestId('card-this-week')).not.toBeInTheDocument();
      expect(screen.queryByText('Form (TSB)')).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Example Athlete' })
      ).toBeInTheDocument();
    });

    it('should ask for the activity of the open workout, for the resolved athlete', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue(OPEN);

      render(<AthletePanel tabId={7} />);

      expect(activityMock).toHaveBeenLastCalledWith(
        {
          environment: 'production',
          tpEnvironment: 'production',
          tpAthleteId: '4100001',
          athleteId: ATHLETE_ID,
          tpWorkoutId: '9000001',
        },
        { efforts: true, comparison: true },
        null
      );
    });

    it('should ask for no activity while no workout is open', () => {
      show(athleteState());

      render(<AthletePanel tabId={7} />);

      expect(activityMock).toHaveBeenLastCalledWith(
        null,
        expect.anything(),
        null
      );
    });

    it('should not ask for the reads of hidden activity sections', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue(OPEN);
      sectionsMock.mockReturnValue({
        isLoaded: true,
        visibility: athletePanelSectionVisibility([
          'similarEfforts',
          'activityComparison',
        ]),
      });

      render(<AthletePanel tabId={7} />);

      expect(activityMock).toHaveBeenLastCalledWith(
        expect.anything(),
        { efforts: false, comparison: false },
        null
      );
    });

    describe('dev-only activity id field', () => {
      const TYPED = '00000000-0000-4000-8000-0000000000b2';

      it('should use the typed activity id, in memory, and go back to the mock when cleared', () => {
        show(athleteState(), { environment: 'staging' });
        workoutViewMock.mockReturnValue(OPEN);
        render(<AthletePanel tabId={7} />);
        vi.mocked(chrome.storage.local.set).mockClear();

        const field = screen.getByLabelText(
          'Development: PlanMyPeak activity id'
        );
        fireEvent.change(field, {
          target: { value: ` ${TYPED.toUpperCase()} ` },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(activityMock).toHaveBeenLastCalledWith(
          expect.objectContaining({ tpWorkoutId: '9000001' }),
          expect.anything(),
          TYPED
        );
        expect(chrome.storage.local.set).not.toHaveBeenCalled();

        fireEvent.change(field, { target: { value: '' } });
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(activityMock).toHaveBeenLastCalledWith(
          expect.anything(),
          expect.anything(),
          null
        );
      });

      it('should refuse text that is not an activity id', () => {
        show(athleteState(), { environment: 'staging' });
        workoutViewMock.mockReturnValue(OPEN);
        render(<AthletePanel tabId={7} />);

        fireEvent.change(
          screen.getByLabelText('Development: PlanMyPeak activity id'),
          { target: { value: '../athletes/1' } }
        );
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));

        expect(
          screen.getByText('That is not a PlanMyPeak activity id.')
        ).toBeInTheDocument();
        expect(activityMock).toHaveBeenLastCalledWith(
          expect.anything(),
          expect.anything(),
          null
        );
      });

      it('should not be offered against production PlanMyPeak', () => {
        show(athleteState());
        workoutViewMock.mockReturnValue(OPEN);

        render(<AthletePanel tabId={7} />);

        expect(
          screen.queryByTestId('activity-id-field')
        ).not.toBeInTheDocument();
      });
    });

    it('should go back to the athlete when the workout is closed', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue(OPEN);
      const { rerender } = render(<AthletePanel tabId={7} />);

      workoutViewMock.mockReturnValue(null);
      rerender(<AthletePanel tabId={7} />);

      expect(screen.queryByTestId('activity-view')).not.toBeInTheDocument();
      expect(screen.getByTestId('card-this-week')).toBeInTheDocument();
    });

    it('should go back to the athlete on request and stay there for that workout', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue(OPEN);
      const { rerender } = render(<AthletePanel tabId={7} />);

      fireEvent.click(screen.getByRole('button', { name: 'Back to athlete' }));
      rerender(<AthletePanel tabId={7} />);

      expect(screen.queryByTestId('activity-view')).not.toBeInTheDocument();
      expect(screen.getByTestId('card-this-week')).toBeInTheDocument();
    });

    it('should show the next workout after going back from the previous one', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue(OPEN);
      const { rerender } = render(<AthletePanel tabId={7} />);
      fireEvent.click(screen.getByRole('button', { name: 'Back to athlete' }));

      workoutViewMock.mockReturnValue({ ...OPEN, tpWorkoutId: '9000002' });
      rerender(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('activity-view')).toHaveTextContent('9000002');
    });

    it('should show a workout again after moving to another one and back', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue(OPEN);
      const { rerender } = render(<AthletePanel tabId={7} />);
      fireEvent.click(screen.getByRole('button', { name: 'Back to athlete' }));

      workoutViewMock.mockReturnValue({ ...OPEN, tpWorkoutId: '9000002' });
      rerender(<AthletePanel tabId={7} />);
      workoutViewMock.mockReturnValue(OPEN);
      rerender(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('activity-view')).toHaveTextContent('9000001');
    });

    it('should show the same workout again once it was closed and reopened', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue(OPEN);
      const { rerender } = render(<AthletePanel tabId={7} />);
      fireEvent.click(screen.getByRole('button', { name: 'Back to athlete' }));

      workoutViewMock.mockReturnValue(null);
      rerender(<AthletePanel tabId={7} />);
      workoutViewMock.mockReturnValue(OPEN);
      rerender(<AthletePanel tabId={7} />);

      expect(screen.getByTestId('activity-view')).toBeInTheDocument();
    });

    it('should ignore a workout of an athlete the tab is not showing', () => {
      show(athleteState());
      workoutViewMock.mockReturnValue({ ...OPEN, tpAthleteId: '4100002' });

      render(<AthletePanel tabId={7} />);

      expect(screen.queryByTestId('activity-view')).not.toBeInTheDocument();
      expect(screen.getByTestId('card-this-week')).toBeInTheDocument();
    });

    it.each([
      { kind: 'not_linked' } as AthletePanelState,
      { kind: 'sign_in', reason: 'signed_out' } as AthletePanelState,
      { kind: 'mismatch' } as AthletePanelState,
    ])(
      'should show no activity when the athlete is not resolved ($kind)',
      (state) => {
        show(state);
        workoutViewMock.mockReturnValue(OPEN);

        render(<AthletePanel tabId={7} />);

        expect(screen.queryByTestId('activity-view')).not.toBeInTheDocument();
      }
    );
  });

  describe('dev-only lookup mock', () => {
    it('should mark the athlete the mock resolved', () => {
      show(
        athleteState({
          athlete: {
            athleteId: ATHLETE_ID,
            displayName: 'Recorded Name',
            source: 'override',
          },
        })
      );

      render(<AthletePanel tabId={7} />);

      expect(screen.getByText('Development lookup mock')).toBeInTheDocument();
    });

    it('should not mark an athlete resolved by the lookup', () => {
      show(athleteState());

      render(<AthletePanel tabId={7} />);

      expect(
        screen.queryByText('Development lookup mock')
      ).not.toBeInTheDocument();
    });

    it.each([
      { kind: 'not_linked' } as AthletePanelState,
      { kind: 'no_athlete' } as AthletePanelState,
    ])('should offer no field to type an athlete id in ($kind)', (state) => {
      show(state);

      render(<AthletePanel tabId={7} />);

      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });
  });
});
