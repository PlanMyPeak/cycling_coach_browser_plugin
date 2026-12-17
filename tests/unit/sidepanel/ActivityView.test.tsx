import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

import type { ActivityPanelState } from '@/hooks/useActivityPanel';
import type {
  RideEffort,
  PlanMyPeakActivityComparison,
  PlanMyPeakActivityReview,
} from '@/schemas/planMyPeakActivity.schema';
import { ActivityView } from '@/sidepanel/ActivityView';
import {
  athletePanelSectionVisibility,
  type AthletePanelSectionKey,
} from '@/utils/athletePanelSections';

const REVIEW: PlanMyPeakActivityReview = {
  activityId: '00000000-0000-4000-8000-0000000000a1',
  title: 'Sweet spot 3 x 15',
  date: '2026-12-10',
  sport: 'bike',
  durationSeconds: 5400,
  isCompleted: true,
  isAnalyzable: true,
  feedback: {
    narrative: 'Steady ride.',
    strengths: ['Even pacing'],
    areasForImprovement: ['Late fade'],
    actionItems: ['Fuel earlier'],
    segmentNotes: [{ segmentLabel: 'Rep 2', note: 'Faded late' }],
  },
  feedbackStatus: 'ready',
  coachEditedMarkdown: null,
  decoupling: {
    available: true,
    totalDecayPct: 3.24,
    firstHalfEf: 1.5,
    secondHalfEf: 1.45,
    direction: 'stable',
    confidence: 'high',
    durationSec: 3600,
    segmentSource: 'planned',
    ftpUnverified: false,
  },
  suppressEmptyMetrics: true,
  hasComparableSessions: true,
  compliance: null,
  analyzedAt: null,
  profile: null,
};

function effort(
  id: string,
  startSeconds: number,
  extra: Partial<RideEffort> = {}
): RideEffort {
  return {
    id,
    startSeconds,
    movingSeconds: 300,
    zonePosition: 4,
    avgPowerW: 250,
    normalizedPowerW: 255,
    avgHrBpm: 150,
    efficiency: 1.7,
    decouplingPct: null,
    maxHrBpm: null,
    pctFtp: null,
    avgCadenceRpm: null,
    powerCvPct: null,
    hrDrop60sBpm: null,
    ...extra,
  };
}

const COMPARISON: PlanMyPeakActivityComparison = {
  eligible: true,
  sessions: [
    {
      activityId: 'old',
      workoutDate: '2026-10-01',
      label: 'Sweet spot, autumn',
      isAnchor: false,
      durationSeconds: 5400,
      avgPowerWatts: 210,
      normalizedPowerWatts: 220,
      tss: 80,
      avgHeartRateBpm: 150,
      aerobicDecouplingPct: 6,
    },
    {
      activityId: 'now',
      workoutDate: '2026-12-10',
      label: 'Sweet spot 3 x 15',
      isAnchor: true,
      durationSeconds: 5400,
      avgPowerWatts: 231,
      normalizedPowerWatts: 240,
      tss: 88,
      avgHeartRateBpm: 151,
      aerobicDecouplingPct: 3.2,
    },
  ],
  verdict: { direction: 'improved', trainingPeaksNote: null },
  narrative: 'More power for the same heart rate.',
  strengths: ['Higher power'],
  actionItems: ['Repeat in two weeks'],
  droppedCount: 1,
};

function activity(
  overrides: Partial<Extract<ActivityPanelState, { kind: 'activity' }>> = {}
): ActivityPanelState {
  return {
    kind: 'activity',
    source: 'override',
    review: REVIEW,
    efforts: { status: 'ready', data: { efforts: [] } },
    comparison: { status: 'ready', data: COMPARISON },
    ...overrides,
  };
}

function draw(
  state: ActivityPanelState,
  hidden: AthletePanelSectionKey[] = [],
  onBack = vi.fn()
): void {
  render(
    <ActivityView
      tpWorkoutId="9000001"
      activity={state}
      show={athletePanelSectionVisibility(hidden)}
      onBack={onBack}
    />
  );
}

describe('ActivityView', () => {
  it('should name the activity from its own record, beside the TrainingPeaks workout id', () => {
    draw(activity());

    const view = screen.getByTestId('activity-view');
    expect(
      within(view).getByRole('heading', { name: 'Sweet spot 3 x 15' })
    ).toBeInTheDocument();
    expect(view).toHaveTextContent('10 Dec 2026 · bike · 1 h 30 min');
    expect(view).toHaveTextContent('TrainingPeaks workout 9000001');
  });

  it.each([
    [{ kind: 'resolving' } as const, 'Loading…'],
    [
      { kind: 'not_available' } as const,
      'PlanMyPeak details for this activity are not available here yet.',
    ],
  ])('should show no data while the state is $kind', (state, text) => {
    draw(state);

    expect(screen.getByTestId('activity-view')).toHaveTextContent(text);
    expect(screen.queryByTestId('card-coach-feedback')).not.toBeInTheDocument();
  });

  it('should show no data and a retry when the activity could not be read', () => {
    const retry = vi.fn();
    draw({ kind: 'unavailable', retry });

    expect(screen.queryByTestId('card-coach-feedback')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('should go back to the athlete on request', () => {
    const onBack = vi.fn();
    draw(activity(), [], onBack);

    fireEvent.click(screen.getByRole('button', { name: 'Back to athlete' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('should draw nothing until the stored section choice has been read', () => {
    render(
      <ActivityView
        tpWorkoutId="9000001"
        activity={activity()}
        show={null}
        onBack={vi.fn()}
      />
    );

    expect(screen.queryByTestId('card-coach-feedback')).not.toBeInTheDocument();
  });

  it('should leave out the sections the coach has hidden', () => {
    draw(activity(), ['coachFeedback', 'activityComparison']);

    expect(screen.queryByTestId('card-coach-feedback')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('card-activity-comparison')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('card-aerobic-decoupling')).toBeInTheDocument();
  });

  describe('activity profile', () => {
    const PROFILE = {
      bucketSeconds: 5,
      durationSeconds: 20,
      power: [200, 300, null, 250],
      heartRate: [120, 130, 140, 150],
      cadence: [85, 90, 92, 88],
      elevation: null,
      ftpWatts: 250,
    };

    it('should draw power, heart rate and the FTP under the coach feedback', () => {
      draw(activity({ review: { ...REVIEW, profile: PROFILE } }));

      const card = screen.getByTestId('card-activity-profile');
      expect(card).toHaveTextContent('Activity Profile');
      expect(
        screen
          .getByTestId('card-coach-feedback')
          .compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(
        within(card).getByTestId('profile-line-power')
      ).toBeInTheDocument();
      expect(
        within(card).getByTestId('profile-line-heartRate')
      ).toBeInTheDocument();
      expect(within(card).getByTestId('profile-ftp-label')).toHaveTextContent(
        'FTP 250 W'
      );
      // A gap in the recording breaks the power line in two.
      expect(
        within(card)
          .getByTestId('profile-line-power')
          .querySelectorAll('polyline')
      ).toHaveLength(1);
      expect(
        within(card).queryByTestId('profile-line-cadence')
      ).not.toBeInTheDocument();
      // Only the channels the ride recorded get a toggle.
      expect(
        within(card).queryByRole('button', { name: 'Elevation' })
      ).not.toBeInTheDocument();
    });

    it('should switch a stream on and off from the legend', () => {
      draw(activity({ review: { ...REVIEW, profile: PROFILE } }));
      const card = screen.getByTestId('card-activity-profile');

      const cadence = within(card).getByRole('button', { name: 'Cadence' });
      expect(cadence).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(cadence);
      expect(cadence).toHaveAttribute('aria-pressed', 'true');
      expect(
        within(card).getByTestId('profile-line-cadence')
      ).toBeInTheDocument();

      fireEvent.click(within(card).getByRole('button', { name: 'Power' }));
      expect(
        within(card).queryByTestId('profile-line-power')
      ).not.toBeInTheDocument();
      expect(
        within(card).queryByTestId('profile-ftp-line')
      ).not.toBeInTheDocument();
    });

    it('should read out the values under the pointer and change the smoothing', () => {
      draw(activity({ review: { ...REVIEW, profile: PROFILE } }));
      const card = screen.getByTestId('card-activity-profile');
      const chart = within(card).getByRole('img');
      vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        width: 300,
      } as DOMRect);

      const slider = within(card).getByLabelText('Smoothing window in seconds');
      expect(card).toHaveTextContent('30 seconds');
      fireEvent.change(slider, { target: { value: '0' } });
      expect(card).toHaveTextContent('Off');

      fireEvent.pointerMove(chart, { clientX: 100 });
      const readout = within(card).getByTestId('profile-readout');
      expect(readout).toHaveTextContent('0:05');
      expect(readout).toHaveTextContent('Power300 W');
      expect(readout).toHaveTextContent('HR130 bpm');

      fireEvent.pointerLeave(chart);
      expect(
        within(card).queryByTestId('profile-readout')
      ).not.toBeInTheDocument();
    });

    it('should leave the chart out without samples or when hidden', () => {
      draw(activity());
      expect(
        screen.queryByTestId('card-activity-profile')
      ).not.toBeInTheDocument();

      draw(activity({ review: { ...REVIEW, profile: PROFILE } }), [
        'activityProfile',
      ]);
      expect(
        screen.queryByTestId('card-activity-profile')
      ).not.toBeInTheDocument();
    });
  });

  describe('coach feedback', () => {
    it('should show the narrative and each list that has entries', () => {
      draw(activity());

      const card = screen.getByTestId('card-coach-feedback');
      expect(card).toHaveTextContent('Steady ride.');
      expect(card).toHaveTextContent('Even pacing');
      expect(card).toHaveTextContent('Late fade');
      expect(card).toHaveTextContent('Fuel earlier');
      expect(card).toHaveTextContent('[Rep 2] Faded late');
      expect(card).toHaveTextContent('Coach Feedback');
      expect(card).toHaveTextContent('Cached');
      expect(card).toHaveTextContent('Areas for Improvement');
      expect(card).toHaveTextContent('Action Items');
      expect(card).toHaveTextContent('Segment Notes');
    });

    it("should show the coach's own edit as plain text in place of the generated feedback", () => {
      draw(
        activity({
          review: {
            ...REVIEW,
            coachEditedMarkdown: '## Well done\n<b>Keep</b> it up',
          },
        })
      );

      const card = screen.getByTestId('card-coach-feedback');
      expect(card).toHaveTextContent('Coach edit');
      expect(card).toHaveTextContent('Edited by a coach');
      expect(card).toHaveTextContent('## Well done <b>Keep</b> it up');
      expect(card.querySelector('b')).toBeNull();
      expect(card).not.toHaveTextContent('Steady ride.');
    });

    it('should explain why there is none', () => {
      draw(
        activity({
          review: { ...REVIEW, feedback: null, feedbackStatus: 'failed' },
        })
      );

      expect(screen.getByTestId('card-coach-feedback')).toHaveTextContent(
        'AI coach feedback could not be generated for this activity.'
      );
    });

    it('should not present either version while two are waiting for a choice', () => {
      draw(
        activity({
          review: { ...REVIEW, feedbackStatus: 'awaiting_selection' },
        })
      );

      const card = screen.getByTestId('card-coach-feedback');
      expect(card).toHaveTextContent('Two AI feedback versions were generated');
      expect(card).not.toHaveTextContent('Steady ride.');
    });
  });

  describe('aerobic decoupling', () => {
    it('should show the signed value, the efficiency factors and where it was measured', () => {
      draw(activity());

      const card = screen.getByTestId('card-aerobic-decoupling');
      expect(screen.getByTestId('decoupling-value')).toHaveTextContent('+3.2%');
      expect(card).toHaveTextContent('Stable');
      expect(card).toHaveTextContent('EF 1.50 → 1.45');
      expect(card).toHaveTextContent('over 60 min · high confidence');
      expect(card).toHaveTextContent('planned Zone 2 segment');
      expect(card).toHaveTextContent('Aerobic Decoupling');
      expect(screen.getByTestId('decoupling-direction')).toHaveTextContent(
        'Stable'
      );
      expect(card).toHaveTextContent('Lower is better.');
      expect(card).toHaveTextContent('Under 5%Excellent stability');
      expect(card).toHaveTextContent('5-10%Moderate drift');
      expect(card).toHaveTextContent('Above 10%Check fuel & base');
      // 3.24% sits in the first third of the track.
      expect(screen.getByTestId('decoupling-track-marker')).toHaveAttribute(
        'data-position',
        '22'
      );
    });

    it('should leave the card out when nothing was computed', () => {
      draw(activity({ review: { ...REVIEW, decoupling: null } }));

      expect(
        screen.queryByTestId('card-aerobic-decoupling')
      ).not.toBeInTheDocument();
    });

    it('should leave out a metric that could not be measured while empty metrics are hidden', () => {
      draw(
        activity({
          review: {
            ...REVIEW,
            decoupling: { available: false, suppressedReason: 'no_hr_stream' },
          },
        })
      );

      expect(
        screen.queryByTestId('card-aerobic-decoupling')
      ).not.toBeInTheDocument();
    });

    it('should say why when empty metrics are shown', () => {
      draw(
        activity({
          review: {
            ...REVIEW,
            suppressEmptyMetrics: false,
            decoupling: { available: false, suppressedReason: 'no_hr_stream' },
          },
        })
      );

      expect(screen.getByTestId('card-aerobic-decoupling')).toHaveTextContent(
        'No heart-rate data was recorded'
      );
    });
  });

  describe('similar efforts', () => {
    it('should leave the card out for a ride with no repeats', () => {
      draw(
        activity({
          efforts: { status: 'ready', data: { efforts: [effort('a', 0)] } },
        })
      );

      expect(
        screen.queryByTestId('card-similar-efforts')
      ).not.toBeInTheDocument();
    });

    it('should draw one row per default metric with its range, first and last values and change', () => {
      draw(
        activity({
          efforts: {
            status: 'ready',
            data: {
              efforts: [
                effort('a', 600, { normalizedPowerW: 250, avgHrBpm: 150 }),
                effort('b', 1200, { normalizedPowerW: 255, avgHrBpm: 156 }),
                effort('c', 1800, {
                  normalizedPowerW: 260,
                  avgHrBpm: 162,
                  efficiency: 1.6,
                }),
              ],
            },
          },
        })
      );

      const card = screen.getByTestId('card-similar-efforts');
      expect(card).toHaveTextContent('3 × 5 min · Zone 4');
      expect(card).toHaveTextContent(
        'Repeats of the same effort in this ride · same zone, duration within 10% · each line scaled to its own range'
      );
      // Normalised power (the ride has it), average heart rate, efficiency.
      expect(
        within(card)
          .getAllByRole('group')
          .filter((group) =>
            group.getAttribute('data-testid')?.startsWith('effort-metric-')
          )
          .map((group) => group.getAttribute('aria-label'))
      ).toEqual(['Normalised power', 'Avg HR', 'Efficiency']);

      expect(
        screen.getByTestId('effort-metric-normalizedPower-range')
      ).toHaveTextContent('250-260');
      expect(
        screen.getByTestId('effort-metric-normalizedPower-values')
      ).toHaveTextContent('250 → 260');
      expect(
        screen.getByTestId('effort-metric-normalizedPower-change')
      ).toHaveTextContent('+10 · 4%');
      expect(
        screen.getByTestId('effort-metric-normalizedPower-change')
      ).toHaveAttribute('data-tone', 'good');
      expect(
        screen.getByTestId('effort-metric-avgHr-change')
      ).toHaveTextContent('+12 · 8%');
      expect(screen.getByTestId('effort-metric-avgHr-change')).toHaveAttribute(
        'data-tone',
        'watch'
      );
      expect(
        screen.getByTestId('effort-metric-efficiency-values')
      ).toHaveTextContent('1.7 → 1.6');
      expect(
        screen.getByTestId('effort-metric-efficiency-change')
      ).toHaveTextContent('-6%');
      expect(
        screen.getByTestId('effort-metric-efficiency-change')
      ).toHaveAttribute('data-tone', 'bad');
      expect(
        screen.getByTestId('effort-metric-avgHr-first')
      ).toBeInTheDocument();
      expect(
        screen.getByTestId('effort-metric-avgHr-last')
      ).toBeInTheDocument();
      expect(card).toHaveTextContent('Metrics (3 of 4)');
      expect(screen.getByTestId('efforts-takeaway')).toHaveTextContent(
        'Heart rate went from 150 to 162 bpm across the repeats at 250 W on average, and efficiency changed -6%.'
      );
    });

    it('should let the coach choose the metrics, keeping at least one', () => {
      draw(
        activity({
          efforts: {
            status: 'ready',
            data: {
              efforts: [
                effort('a', 600, { avgCadenceRpm: 90 }),
                effort('b', 1200, { avgCadenceRpm: 92 }),
              ],
            },
          },
        })
      );

      fireEvent.click(screen.getByRole('button', { name: 'Metrics (3 of 5)' }));
      const picker = screen.getByTestId('repeat-metric-picker');
      fireEvent.click(within(picker).getByLabelText('Avg cadence'));
      expect(screen.getByTestId('effort-metric-cadence')).toBeInTheDocument();
      expect(
        screen.getByTestId('effort-metric-cadence-change')
      ).toHaveAttribute('data-tone', 'muted');

      fireEvent.click(within(picker).getByLabelText('Normalised power'));
      fireEvent.click(within(picker).getByLabelText('Avg HR'));
      fireEvent.click(within(picker).getByLabelText('Efficiency'));
      expect(within(picker).getByLabelText('Avg cadence')).toBeDisabled();
      expect(
        screen.queryByTestId('effort-metric-avgHr')
      ).not.toBeInTheDocument();
    });

    it('should read every shown metric of a rep under the rows while it is hovered', () => {
      draw(
        activity({
          efforts: {
            status: 'ready',
            data: {
              efforts: [effort('a', 600), effort('b', 1200, { avgHrBpm: 158 })],
            },
          },
        })
      );

      const line = screen.getByTestId('effort-metric-avgHr-sparkline');
      line.getBoundingClientRect = () =>
        ({ left: 0, width: 100, top: 0, height: 28 }) as DOMRect;
      fireEvent.pointerMove(line, { clientX: 99 });

      const readout = screen.getByTestId('effort-readout');
      expect(readout).toHaveTextContent('Rep 2 · starts at 20 min · 5 min');
      expect(readout).toHaveTextContent('Avg HR158 bpm');

      fireEvent.pointerLeave(line);
      expect(screen.queryByTestId('effort-readout')).not.toBeInTheDocument();
    });

    it('should show and hide the table of repeats', () => {
      draw(
        activity({
          efforts: {
            status: 'ready',
            data: { efforts: [effort('a', 600), effort('b', 1200)] },
          },
        })
      );

      fireEvent.click(screen.getByRole('button', { name: 'Show table' }));
      const table = screen.getByTestId('repeat-table');
      expect(within(table).getAllByRole('row')).toHaveLength(3);
      expect(table).toHaveTextContent('Starts at');

      fireEvent.click(screen.getByRole('button', { name: 'Hide table' }));
      expect(screen.queryByTestId('repeat-table')).not.toBeInTheDocument();
    });

    it('should let the coach move between groups of repeats', () => {
      draw(
        activity({
          efforts: {
            status: 'ready',
            data: {
              efforts: [
                effort('l1', 0, { movingSeconds: 900, zonePosition: 3 }),
                effort('l2', 1000, { movingSeconds: 900, zonePosition: 3 }),
                effort('s1', 2000, { movingSeconds: 60, zonePosition: 6 }),
                effort('s2', 2200, { movingSeconds: 60, zonePosition: 6 }),
                effort('s3', 2400, { movingSeconds: 60, zonePosition: 6 }),
              ],
            },
          },
        })
      );

      const card = screen.getByTestId('card-similar-efforts');
      expect(card).toHaveTextContent('Rep 1 → 2');

      fireEvent.click(
        within(card).getByRole('button', { name: '3 × 1 min · Zone 6' })
      );

      expect(card).toHaveTextContent('Rep 1 → 3');
    });

    it('should offer a retry when the efforts could not be loaded', () => {
      const retry = vi.fn();
      draw(activity({ efforts: { status: 'error', retry } }));

      fireEvent.click(
        within(screen.getByTestId('card-similar-efforts')).getByRole('button', {
          name: 'Try again',
        })
      );

      expect(retry).toHaveBeenCalledTimes(1);
    });
  });

  describe('progress comparison', () => {
    it('should show the verdict, this ride against the earlier ones, and the sessions newest first', () => {
      draw(activity());

      const card = screen.getByTestId('card-activity-comparison');
      expect(screen.getByTestId('comparison-verdict')).toHaveTextContent(
        'Improved'
      );
      expect(screen.getByTestId('comparison-verdict')).toHaveTextContent(
        'Measured against 1 earlier repeat of this session.'
      );
      expect(screen.getByTestId('comparison-kpi-avgPower')).toHaveTextContent(
        '231 W+21vs 210 W avg'
      );
      expect(screen.getByTestId('comparison-kpi-decoupling')).toHaveTextContent(
        '3.2%−2.8ptvs 6% avg'
      );
      expect(card).toHaveTextContent('More power for the same heart rate.');
      expect(card).toHaveTextContent('Higher power');
      expect(card).toHaveTextContent('Repeat in two weeks');

      expect(card).toHaveTextContent(
        'Sweet spot 3 x 15 versus the last 1 time it was ridden, over 12 months.'
      );
      expect(screen.getByTestId('comparison-trend')).toHaveTextContent(
        'Across the last 2 repeats'
      );
      expect(
        screen.getByTestId('comparison-trend-normalizedPower')
      ).toBeInTheDocument();
      expect(screen.getByTestId('comparison-trend-avgHr')).toBeInTheDocument();
      expect(card).toHaveTextContent('What improved');
      expect(card).toHaveTextContent('Next time');
      expect(screen.getByTestId('comparison-anchor-row')).toHaveTextContent(
        '10 Dec 2026Sweet spot 3 x 15This ride'
      );
      const rows = within(card).getAllByRole('row');
      expect(rows[1]).toBe(screen.getByTestId('comparison-anchor-row'));
      expect(rows[2]).toHaveTextContent('1 Oct 2026');
      expect(card).toHaveTextContent('1 matching ride left out');
    });

    it('should quote the note that was sent to TrainingPeaks', () => {
      draw(
        activity({
          comparison: {
            status: 'ready',
            data: {
              ...COMPARISON,
              verdict: {
                direction: 'flat',
                trainingPeaksNote: 'Same as last time',
              },
            },
          },
        })
      );

      expect(screen.getByTestId('comparison-verdict')).toHaveTextContent(
        'Held steadySent to TrainingPeaks: “Same as last time”'
      );
    });

    it('should say so when the ride has nothing to compare with', () => {
      draw(activity({ comparison: null }));

      expect(screen.getByTestId('card-activity-comparison')).toHaveTextContent(
        'This ride has no comparable earlier session yet — a comparison needs a structurally-identical ride'
      );
    });

    it('should say so when the comparison has not been generated yet', () => {
      draw(
        activity({
          comparison: {
            status: 'ready',
            data: { ...COMPARISON, sessions: [], verdict: null },
          },
        })
      );

      expect(screen.getByTestId('card-activity-comparison')).toHaveTextContent(
        'No comparison has been generated for this ride yet.'
      );
    });
  });

  it('should show the written read as pending, and the numbers, while no verdict exists', () => {
    draw(
      activity({
        comparison: {
          status: 'ready',
          data: { ...COMPARISON, verdict: null },
        },
      })
    );

    expect(screen.getByTestId('comparison-verdict-pending')).toHaveTextContent(
      "The written read isn't available for this ride yet."
    );
    expect(screen.getByTestId('comparison-kpi-avgPower')).toBeInTheDocument();
    expect(screen.queryByText('What improved')).not.toBeInTheDocument();
  });

  describe('compliance assessment', () => {
    it('should show the score, the classification and the summary under the time of the analysis', () => {
      draw(
        activity({
          review: {
            ...REVIEW,
            compliance: {
              score: 7,
              summary: 'Held the targets until the last repeat.',
              environment: 'indoor',
            },
            analyzedAt: '2026-12-10T09:05:03',
          },
        })
      );

      expect(screen.getByTestId('analyzed-at')).toHaveTextContent(
        'Analyzed: 10/12/2026, 09:05:03'
      );
      const card = screen.getByTestId('card-compliance');
      expect(screen.getByTestId('compliance-score')).toHaveTextContent('7/10');
      expect(card).toHaveTextContent('Coach only');
      expect(card).toHaveTextContent('Compliance assessment');
      expect(card).toHaveTextContent(
        "Only visible to you — athletes don't see this on their report."
      );
      expect(screen.getByTestId('compliance-environment')).toHaveTextContent(
        'This ride was classified as: indoor'
      );
      expect(card).toHaveTextContent('Held the targets until the last repeat.');
    });

    it('should leave out what PlanMyPeak did not send', () => {
      draw(
        activity({
          review: {
            ...REVIEW,
            compliance: {
              score: null,
              summary: 'Summary only.',
              environment: null,
            },
          },
        })
      );

      expect(screen.getByTestId('analyzed-at')).toHaveTextContent(
        'Analyzed: —'
      );
      expect(screen.queryByTestId('compliance-score')).not.toBeInTheDocument();
      expect(
        screen.queryByTestId('compliance-environment')
      ).not.toBeInTheDocument();
    });

    it('should leave the card out when there is no assessment, and still say when the ride was analysed', () => {
      draw(activity());
      expect(screen.queryByTestId('card-compliance')).not.toBeInTheDocument();
      expect(screen.getByTestId('analyzed-at')).toHaveTextContent(
        'Analyzed: —'
      );
    });

    it('should leave the card out when the coach hid it', () => {
      draw(
        activity({
          review: {
            ...REVIEW,
            compliance: { score: 7, summary: null, environment: null },
          },
        }),
        ['compliance']
      );
      expect(screen.queryByTestId('card-compliance')).not.toBeInTheDocument();
    });
  });
});
