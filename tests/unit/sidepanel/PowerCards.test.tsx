import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type {
  PlanMyPeakAthleteFatigueResistance,
  PlanMyPeakAthletePeakPower,
  PlanMyPeakAthletePowerModel,
  PlanMyPeakPowerLevel,
} from '@/schemas/planMyPeakAthlete.schema';
import {
  DailyPeaksCard,
  FatigueResistanceCard,
  PowerCurveCard,
  PowerLevelsCard,
  RangePeaksCard,
} from '@/sidepanel/PowerCards';

const RANGE = { start: '2026-09-18', end: '2026-12-16' };

function ready<T>(data: T): AthletePanelSection<T> {
  return { status: 'ready', data };
}

const PEAKS: PlanMyPeakAthletePeakPower = {
  range: RANGE,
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
      values: { power5: 880, power60: 400.4, power1200: 207, power30: 590 },
    },
    { date: '2026-10-15', values: { power1200: 214, normalized3600: 190 } },
  ],
};

function level(
  key: PlanMyPeakPowerLevel['key'],
  minPower: number | null,
  maxPower: number | null,
  minDurationSeconds: number | null = null,
  maxDurationSeconds: number | null = null
): PlanMyPeakPowerLevel {
  return { key, minPower, maxPower, minDurationSeconds, maxDurationSeconds };
}

const MODEL: PlanMyPeakAthletePowerModel = {
  range: RANGE,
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
      level('neuromuscular', 800.4, null, 3, 12.4),
      level('anaerobicPower', 500, 800.4, 12.4, 60),
      level('anaerobicCapacity', 350, 500, 60, 240),
      level('aboveThreshold', 262.5, 350, 240, 1200),
      level('threshold', 237.5, 262.5),
      level('subThreshold', 212.5, 237.5),
      level('tempo', 187.5, 212.5),
      level('endurance', 137.5, 187.5),
      level('recovery', null, 137.5),
    ],
    curve: [
      { durationSeconds: 5, watts: 880 },
      { durationSeconds: 3600, watts: 245 },
    ],
  },
};

const FATIGUE: PlanMyPeakAthleteFatigueResistance = {
  range: RANGE,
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

describe('power cards', () => {
  describe('every card', () => {
    it('should say it is loading', () => {
      render(<RangePeaksCard section={{ status: 'loading' }} />);

      expect(screen.getByTestId('card-range-peaks')).toHaveAttribute(
        'aria-busy',
        'true'
      );
      expect(screen.getByText('Loading…')).toBeInTheDocument();
    });

    it('should explain a failure and offer a retry, with no data', () => {
      const retry = vi.fn();
      render(<FatigueResistanceCard section={{ status: 'error', retry }} />);

      expect(screen.getByRole('alert')).toHaveTextContent(/could not load/i);
      fireEvent.click(
        screen.getByRole('button', { name: 'Retry fatigue resistance' })
      );
      expect(retry).toHaveBeenCalledTimes(1);
    });
  });

  describe('RangePeaksCard', () => {
    it('should state each peak against the best ever', () => {
      render(<RangePeaksCard section={ready(PEAKS)} />);

      const sprint = within(screen.getByTestId('peak-5'));
      expect(sprint.getByText('5 s peak')).toBeInTheDocument();
      expect(sprint.getByText('900')).toBeInTheDocument();
      expect(
        sprint.getByText('90% of best ever · 1,000 W')
      ).toBeInTheDocument();
      expect(sprint.getByText('Set Thu 1 Oct')).toBeInTheDocument();
      expect(sprint.queryByText('Best ever')).not.toBeInTheDocument();
    });

    it('should mark a peak that equals the best ever', () => {
      render(<RangePeaksCard section={ready(PEAKS)} />);

      const minute = within(screen.getByTestId('peak-60'));
      expect(minute.getByText('Best ever')).toBeInTheDocument();
      expect(minute.getByText('Equals your best ever')).toBeInTheDocument();
      expect(minute.getByText('Set Thu 8 Oct')).toBeInTheDocument();
    });

    it('should show a dash for a duration nobody rode', () => {
      render(<RangePeaksCard section={ready(PEAKS)} />);

      const five = within(screen.getByTestId('peak-300'));
      expect(five.getByText('—')).toBeInTheDocument();
      expect(
        five.getByText('No workout with power in this range')
      ).toBeInTheDocument();
      expect(five.queryByRole('img')).not.toBeInTheDocument();
    });

    it('should never show a near miss as 100%', () => {
      render(
        <RangePeaksCard
          section={ready({
            ...PEAKS,
            allTime: [{ durationSeconds: 5, watts: 901 }],
          })}
        />
      );

      expect(
        within(screen.getByTestId('peak-5')).getByText(
          '99% of best ever · 901 W'
        )
      ).toBeInTheDocument();
    });
  });

  describe('DailyPeaksCard', () => {
    it('should open on threshold with a trend per duration', () => {
      render(<DailyPeaksCard section={ready(PEAKS)} />);

      expect(screen.getByRole('button', { name: 'Threshold' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(screen.getByTestId('daily-trend-power1200')).toHaveTextContent(
        '20 min trend+7 W/week'
      );
      expect(screen.getByTestId('daily-trend-power2400')).toHaveTextContent(
        '40 min trend—'
      );
      expect(
        screen.getByTestId('daily-trend-normalized3600')
      ).toHaveTextContent('1 h NP trend—');
      expect(screen.getAllByTestId('daily-dot')).toHaveLength(4);
      expect(screen.getAllByTestId('daily-trend-line')).toHaveLength(1);
      expect(screen.getByText('3 workouts with power')).toBeInTheDocument();
    });

    it('should switch energy system and show a falling trend as falling', () => {
      render(<DailyPeaksCard section={ready(PEAKS)} />);

      fireEvent.click(screen.getByRole('button', { name: 'Anaerobic' }));

      expect(screen.getByRole('button', { name: 'Anaerobic' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(screen.getByTestId('daily-trend-power30')).toHaveTextContent(
        '30 s trend−10 W/week'
      );
      expect(screen.getAllByTestId('daily-dot')).toHaveLength(4);
    });

    it('should describe the chart for a screen reader', () => {
      render(<DailyPeaksCard section={ready(PEAKS)} />);

      expect(
        screen.getByRole('img', {
          name: 'Daily peak power, Threshold, 18 Sept 2026 to 16 Dec 2026',
        })
      ).toBeInTheDocument();
    });

    it('should say so when the range has no ride with power', () => {
      render(
        <DailyPeaksCard
          section={ready({ ...PEAKS, workoutsWithPower: 0, days: [] })}
        />
      );

      expect(
        screen.getByText('No workouts with power in this range.')
      ).toBeInTheDocument();
      expect(screen.queryByTestId('daily-peaks-chart')).not.toBeInTheDocument();
    });
  });

  describe('PowerLevelsCard', () => {
    it('should list the levels lowest first with power and its share of FTP or duration', () => {
      render(<PowerLevelsCard section={ready(MODEL)} />);

      const rows = screen.getAllByRole('row').slice(1);
      expect(rows).toHaveLength(9);
      expect(rows[0]).toHaveTextContent('Recoveryup to 138 Wup to 55%');
      expect(screen.getByTestId('level-threshold')).toHaveTextContent(
        'Threshold238 W to 263 W95% to 105%'
      );
      expect(screen.getByTestId('level-aboveThreshold')).toHaveTextContent(
        'Above threshold263 W to 350 W4 min to 20 min'
      );
      expect(screen.getByTestId('level-neuromuscular')).toHaveTextContent(
        'Neuromuscular800 W and aboveup to 12 s'
      );
      expect(screen.getByText('Modeled FTP 250 W')).toBeInTheDocument();
      expect(
        screen.getByText(
          'From the cycling power-duration model of 18 Sept 2026 to 16 Dec 2026.'
        )
      ).toBeInTheDocument();
    });

    it('should say why there are no levels without a model', () => {
      render(<PowerLevelsCard section={ready({ ...MODEL, model: null })} />);

      expect(
        screen.getByText(/needs mean-maximal power up to at least 40 minutes/)
      ).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });

  describe('PowerCurveCard', () => {
    it('should draw the measured curve, the model and modeled FTP', () => {
      render(<PowerCurveCard section={ready(MODEL)} />);

      expect(screen.getByTestId('curve-max-power')).toHaveTextContent(
        '1,010 W'
      );
      expect(screen.getByTestId('curve-ftp-value')).toHaveTextContent('250 W');
      expect(screen.getByTestId('curve-measured')).toBeInTheDocument();
      expect(screen.getByTestId('curve-model')).toBeInTheDocument();
      expect(screen.getByTestId('curve-ftp')).toBeInTheDocument();
      expect(
        screen.getByText('Last 90 days · 12 workouts')
      ).toBeInTheDocument();
      expect(screen.getByRole('img').getAttribute('aria-label')).toContain(
        'max power 1,010 W, modeled FTP 250 W'
      );
    });

    it('should draw only the measured curve and say so when no model fits', () => {
      render(<PowerCurveCard section={ready({ ...MODEL, model: null })} />);

      expect(screen.getByTestId('curve-measured')).toBeInTheDocument();
      expect(screen.queryByTestId('curve-model')).not.toBeInTheDocument();
      expect(screen.queryByTestId('curve-ftp')).not.toBeInTheDocument();
      expect(screen.queryByTestId('curve-ftp-value')).not.toBeInTheDocument();
      expect(
        screen.getByText(/needs mean-maximal power up to at least 40 minutes/)
      ).toBeInTheDocument();
    });

    it('should say so when the range has no power data', () => {
      render(
        <PowerCurveCard
          section={ready({
            range: RANGE,
            workoutsWithPower: 0,
            points: [],
            model: null,
          })}
        />
      );

      expect(
        screen.getByText('No power data in this range.')
      ).toBeInTheDocument();
      expect(screen.queryByTestId('power-curve-chart')).not.toBeInTheDocument();
    });
  });

  describe('FatigueResistanceCard', () => {
    it('should state the post-work peak, the loss and the rating PlanMyPeak gave', () => {
      render(<FatigueResistanceCard section={ready(FATIGUE)} />);

      expect(screen.getByTestId('fresh-peak-300')).toHaveTextContent(
        'Fresh 320 W'
      );
      const row = within(screen.getByTestId('fatigue-300-1000'));
      expect(row.getByText('After 1,000 kJ')).toBeInTheDocument();
      expect(row.getByText('Good')).toBeInTheDocument();
      expect(row.getByText('296 W')).toBeInTheDocument();
      expect(row.getByText('−7.5%')).toBeInTheDocument();
      expect(
        row.getByText('92.5% of fresh · 4 workouts past 1,000 kJ')
      ).toBeInTheDocument();
      expect(screen.getByText('Best of 9 workouts')).toBeInTheDocument();
    });

    it('should show a dash, never 0 W or Bad, when no ride went past the threshold', () => {
      render(<FatigueResistanceCard section={ready(FATIGUE)} />);

      const row = within(screen.getByTestId('fatigue-300-1500'));
      expect(row.getByText('—')).toBeInTheDocument();
      expect(row.queryByText('Bad')).not.toBeInTheDocument();
      expect(row.queryByText('0 W')).not.toBeInTheDocument();
      expect(
        row.getByText('No ride past 1,500 kJ in this range')
      ).toBeInTheDocument();
    });

    it('should say when there was no effort that long after the work', () => {
      render(<FatigueResistanceCard section={ready(FATIGUE)} />);

      expect(
        within(screen.getByTestId('fatigue-1200-1000')).getByText(
          'No effort this long after 1,000 kJ in this range'
        )
      ).toBeInTheDocument();
    });

    it('should say so when the range has no cycling with power', () => {
      render(
        <FatigueResistanceCard
          section={ready({ ...FATIGUE, workoutsWithPower: 0 })}
        />
      );

      expect(
        screen.getByText('No cycling with power in this range.')
      ).toBeInTheDocument();
      expect(screen.queryByTestId('fresh-peak-300')).not.toBeInTheDocument();
    });
  });
});
