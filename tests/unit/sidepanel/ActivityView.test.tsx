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

  describe('coach feedback', () => {
    it('should show the narrative and each list that has entries', () => {
      draw(activity());

      const card = screen.getByTestId('card-coach-feedback');
      expect(card).toHaveTextContent('Steady ride.');
      expect(card).toHaveTextContent('Even pacing');
      expect(card).toHaveTextContent('Late fade');
      expect(card).toHaveTextContent('Fuel earlier');
      expect(card).toHaveTextContent('[Rep 2] Faded late');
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
      expect(card).toHaveTextContent('Edited by the coach');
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
        'Feedback could not be generated for this activity.'
      );
    });

    it('should not present either version while two are waiting for a choice', () => {
      draw(
        activity({
          review: { ...REVIEW, feedbackStatus: 'awaiting_selection' },
        })
      );

      const card = screen.getByTestId('card-coach-feedback');
      expect(card).toHaveTextContent('waiting for the coach to choose');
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
      expect(card).toHaveTextContent('Under 5%');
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

    it('should list the repeats with their change from first to last', () => {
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
      expect(within(card).getAllByRole('row')).toHaveLength(5);
      expect(card).toHaveTextContent('250 W');
      expect(card).toHaveTextContent('+4%');
      expect(card).toHaveTextContent('+8%');
      expect(screen.getByTestId('efforts-takeaway')).toHaveTextContent(
        'Heart rate went from 150 bpm to 162 bpm across the repeats at 250 W on average, and efficiency changed -6%.'
      );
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
      expect(within(card).getAllByRole('row')).toHaveLength(4);

      fireEvent.click(
        within(card).getByRole('button', { name: '3 × 1 min · Zone 6' })
      );

      expect(within(card).getAllByRole('row')).toHaveLength(5);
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
        '3.2%−2.8ptvs 6.0% avg'
      );
      expect(card).toHaveTextContent('More power for the same heart rate.');
      expect(card).toHaveTextContent('Higher power');
      expect(card).toHaveTextContent('Repeat in two weeks');

      const rows = within(card).getAllByRole('row');
      expect(rows[1]).toHaveTextContent('10 Dec 2026· This ride');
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
        'Held steadySent to TrainingPeaks: "Same as last time"'
      );
    });

    it('should say so when the ride has nothing to compare with', () => {
      draw(activity({ comparison: null }));

      expect(screen.getByTestId('card-activity-comparison')).toHaveTextContent(
        'This ride has no comparable earlier session yet.'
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
});
