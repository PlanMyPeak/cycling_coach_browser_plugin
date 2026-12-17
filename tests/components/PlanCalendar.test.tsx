/**
 * Unit tests for PlanCalendar component
 *
 * Tests the plan calendar: loading, error and empty states, and items laid
 * out by week (starting on the Monday of the earliest item) and weekday.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PlanCalendar } from '@/popup/components/PlanCalendar';
import { usePlanWorkouts } from '@/hooks/usePlanWorkouts';
import { usePlanNotes } from '@/hooks/usePlanNotes';
import { usePlanEvents } from '@/hooks/usePlanEvents';
import { useRxBuilderWorkouts } from '@/hooks/useRxBuilderWorkouts';
import { useTrainingPlans } from '@/hooks/useTrainingPlans';
import type {
  PlanWorkout,
  CalendarNote,
  CalendarEvent,
  RxBuilderWorkout,
} from '@/types/api.types';

vi.mock('@/hooks/usePlanWorkouts');
vi.mock('@/hooks/usePlanNotes');
vi.mock('@/hooks/usePlanEvents');
vi.mock('@/hooks/useRxBuilderWorkouts');
vi.mock('@/hooks/useTrainingPlans');

// Mock data
const mockWorkout: PlanWorkout = {
  workoutId: 1,
  athleteId: 123,
  title: 'Week 1 Workout',
  workoutTypeValueId: 3,
  code: null,
  workoutDay: '2026-02-24', // Tuesday
  startTime: null,
  startTimePlanned: null,
  isItAnOr: false,
  isHidden: false,
  completed: false,
  description: null,
  userTags: null,
  coachComments: null,
  workoutComments: null,
  newComment: null,
  hasPrivateWorkoutNoteForCaller: false,
  publicSettingValue: 0,
  sharedWorkoutInformationKey: null,
  sharedWorkoutInformationExpireKey: null,
  distance: null,
  distancePlanned: 5000,
  distanceCustomized: null,
  distanceUnitsCustomized: null,
  totalTime: null,
  totalTimePlanned: 1.0,
  heartRateMinimum: null,
  heartRateMaximum: null,
  heartRateAverage: null,
  calories: null,
  caloriesPlanned: null,
  tssActual: null,
  tssPlanned: 50,
  tssSource: null,
  if: null,
  ifPlanned: null,
  velocityAverage: null,
  velocityPlanned: null,
  velocityMaximum: null,
  normalizedSpeedActual: null,
  normalizedPowerActual: null,
  powerAverage: null,
  powerMaximum: null,
  energy: null,
  energyPlanned: null,
  elevationGain: null,
  elevationGainPlanned: null,
  elevationLoss: null,
  elevationMinimum: null,
  elevationAverage: null,
  elevationMaximum: null,
  torqueAverage: null,
  torqueMaximum: null,
  tempMin: null,
  tempAvg: null,
  tempMax: null,
  cadenceAverage: null,
  cadenceMaximum: null,
  lastModifiedDate: '2026-02-01T00:00:00Z',
  equipmentBikeId: null,
  equipmentShoeId: null,
  isLocked: false,
  complianceDurationPercent: null,
  complianceDistancePercent: null,
  complianceTssPercent: null,
  rpe: null,
  feeling: null,
  structure: null,
  orderOnDay: null,
  personalRecordCount: null,
  syncedTo: null,
  poolLengthOptionId: null,
  workoutSubTypeId: null,
  workoutDeviceSource: null,
};

const mockWorkout2: PlanWorkout = {
  ...mockWorkout,
  workoutId: 2,
  title: 'Week 2 Workout',
  workoutDay: '2026-03-02', // Following Monday (Week 2)
};

const mockNote: CalendarNote = {
  id: 1,
  title: 'Week 1 Note',
  description: 'Recovery week',
  noteDate: '2026-02-25', // Wednesday
  createdDate: '2026-02-01T00:00:00Z',
  modifiedDate: '2026-02-01T00:00:00Z',
  planId: 456,
  attachments: [],
};

const mockEvent: CalendarEvent = {
  id: 1,
  planId: 456,
  eventDate: '2026-03-01', // Sunday
  name: 'Race',
  eventType: 'Run',
  description: null,
  comment: null,
  distance: 10,
  distanceUnits: 'km',
  legs: [],
};

// Helper to create QueryClient for tests
function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });
}

// Helper to render with QueryClient
function renderWithQueryClient(
  ui: React.ReactElement
): ReturnType<typeof render> {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

interface QueryState<T> {
  data?: T;
  isLoading?: boolean;
  error?: Error | null;
  refetch?: ReturnType<typeof vi.fn>;
}

function queryResult<T>(state: QueryState<T> = {}): never {
  return {
    data: state.data,
    isLoading: state.isLoading ?? false,
    error: state.error ?? null,
    refetch: state.refetch ?? vi.fn(),
  } as never;
}

/** Sets what each plan data hook returns; unset sources are loaded and empty. */
function mockPlanData(
  sources: {
    workouts?: QueryState<PlanWorkout[]>;
    rxWorkouts?: QueryState<RxBuilderWorkout[]>;
    notes?: QueryState<CalendarNote[]>;
    events?: QueryState<CalendarEvent[]>;
  } = {}
): void {
  vi.mocked(usePlanWorkouts).mockReturnValue(
    queryResult({ data: [], ...sources.workouts })
  );
  vi.mocked(useRxBuilderWorkouts).mockReturnValue(
    queryResult({ data: [], ...sources.rxWorkouts })
  );
  vi.mocked(usePlanNotes).mockReturnValue(
    queryResult({ data: [], ...sources.notes })
  );
  vi.mocked(usePlanEvents).mockReturnValue(
    queryResult({ data: [], ...sources.events })
  );
}

function mockFullPlan(): void {
  mockPlanData({
    workouts: { data: [mockWorkout, mockWorkout2] },
    notes: { data: [mockNote] },
    events: { data: [mockEvent] },
  });
}

/** The day cells of a week row, Monday first. */
function weekDays(weekNumber: number): HTMLElement[] {
  const row = screen.getByLabelText(`Week ${weekNumber}`);
  return Array.from(row.children).slice(1) as HTMLElement[];
}

function hasIcon(cell: HTMLElement, iconClass: string): boolean {
  return cell.querySelector(`.${iconClass}`) !== null;
}

describe('PlanCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPlanData();
    vi.mocked(useTrainingPlans).mockReturnValue(queryResult({ data: [] }));
  });

  describe('loading state', () => {
    it.each(['workouts', 'rxWorkouts', 'notes', 'events'] as const)(
      'should show the loading spinner while %s are loading',
      (source) => {
        mockPlanData({ [source]: { data: undefined, isLoading: true } });

        renderWithQueryClient(<PlanCalendar planId={123} />);

        expect(screen.getByRole('status')).toBeInTheDocument();
        expect(
          screen.getByText('Loading training plan...')
        ).toBeInTheDocument();
      }
    );
  });

  describe('error state', () => {
    it.each([
      ['workouts', 'classic workouts'],
      ['rxWorkouts', 'strength workouts'],
      ['notes', 'notes'],
      ['events', 'events'],
    ] as const)(
      'should name the source when %s fail to load',
      (source, label) => {
        mockPlanData({
          [source]: { data: undefined, error: new Error('Server exploded') },
        });

        renderWithQueryClient(<PlanCalendar planId={123} />);

        expect(
          screen.getByText(`Failed to load ${label}: Server exploded`)
        ).toBeInTheDocument();
      }
    );

    it('should retry the failed source when Retry is clicked', async () => {
      const user = userEvent.setup();
      const refetch = vi.fn();
      mockPlanData({
        notes: { data: undefined, error: new Error('Boom'), refetch },
      });

      renderWithQueryClient(<PlanCalendar planId={123} />);
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('should explain a plan that is not shared with the coach', () => {
      mockPlanData({
        workouts: { data: undefined, error: new Error('HTTP 403 Forbidden') },
      });

      renderWithQueryClient(<PlanCalendar planId={123} />);

      expect(
        screen.getByText('This training plan is not shared with you')
      ).toBeInTheDocument();
    });

    it('should offer a TrainingPeaks sign-in refresh on a 401', () => {
      mockPlanData({
        events: { data: undefined, error: new Error('HTTP 401 Unauthorized') },
      });

      renderWithQueryClient(<PlanCalendar planId={123} />);

      expect(
        screen.getByRole('button', { name: 'Refresh TrainingPeaks sign-in' })
      ).toBeInTheDocument();
    });
  });

  describe('empty state', () => {
    it('should say the plan has nothing in it', () => {
      renderWithQueryClient(<PlanCalendar planId={123} />);

      expect(
        screen.getByText(/no workouts, notes, or events/i)
      ).toBeInTheDocument();
    });
  });

  describe('calendar rendering', () => {
    it('should render the header with the week column and day labels', () => {
      mockFullPlan();

      renderWithQueryClient(<PlanCalendar planId={123} />);

      for (const label of [
        'Week',
        'Mon',
        'Tue',
        'Wed',
        'Thu',
        'Fri',
        'Sat',
        'Sun',
      ]) {
        expect(screen.getByText(label)).toBeInTheDocument();
      }
    });

    it('should render one row per week that has data', () => {
      mockFullPlan();

      renderWithQueryClient(<PlanCalendar planId={123} />);

      expect(screen.getByLabelText('Week 1')).toBeInTheDocument();
      expect(screen.getByLabelText('Week 2')).toBeInTheDocument();
      expect(screen.queryByLabelText('Week 3')).not.toBeInTheDocument();
    });

    it('should place each item on its week and weekday', () => {
      // Week 1 starts Monday Feb 23: workout Tue, note Wed, event Sun.
      // Week 2: the second workout on Monday Mar 2.
      mockFullPlan();

      renderWithQueryClient(<PlanCalendar planId={123} />);

      const week1 = weekDays(1);
      expect(week1[0].textContent).toBe('-');
      expect(hasIcon(week1[1], 'lucide-person-standing')).toBe(true);
      expect(hasIcon(week1[2], 'lucide-sticky-note')).toBe(true);
      expect(hasIcon(week1[6], 'lucide-flag')).toBe(true);

      const week2 = weekDays(2);
      expect(hasIcon(week2[0], 'lucide-person-standing')).toBe(true);
      expect(week2.slice(1).every((cell) => cell.textContent === '-')).toBe(
        true
      );
    });

    it('should start week 1 on the Monday of the earliest item', () => {
      // The note on Wednesday Feb 25 is the earliest item, so week 1 starts
      // Monday Feb 23 and the Mar 2 workout falls in week 2.
      mockPlanData({
        workouts: { data: [mockWorkout2] },
        notes: { data: [mockNote] },
      });

      renderWithQueryClient(<PlanCalendar planId={123} />);

      expect(hasIcon(weekDays(1)[2], 'lucide-sticky-note')).toBe(true);
      expect(hasIcon(weekDays(2)[0], 'lucide-person-standing')).toBe(true);
    });

    it('should show a workout title when its badge is hovered', async () => {
      const user = userEvent.setup();
      mockFullPlan();

      renderWithQueryClient(<PlanCalendar planId={123} />);
      const badge = weekDays(2)[0].querySelector(
        '.lucide-person-standing'
      )?.parentElement;
      expect(badge).toBeTruthy();
      await user.hover(badge as HTMLElement);

      expect(await screen.findByText('Week 2 Workout')).toBeInTheDocument();
    });
  });

  describe('back button', () => {
    it('should call onBack from the calendar header', async () => {
      const user = userEvent.setup();
      const onBack = vi.fn();
      mockFullPlan();

      renderWithQueryClient(<PlanCalendar planId={123} onBack={onBack} />);
      await user.click(screen.getByRole('button', { name: /Back/ }));

      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('should offer Back to Plans from the empty state', async () => {
      const user = userEvent.setup();
      const onBack = vi.fn();

      renderWithQueryClient(<PlanCalendar planId={123} onBack={onBack} />);
      await user.click(screen.getByRole('button', { name: 'Back to Plans' }));

      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('should not render a back button without onBack', () => {
      mockFullPlan();

      renderWithQueryClient(<PlanCalendar planId={123} />);

      expect(
        screen.queryByRole('button', { name: /Back/ })
      ).not.toBeInTheDocument();
    });
  });

  describe('plan name display', () => {
    it('should show the plan name in a heading', () => {
      mockFullPlan();

      renderWithQueryClient(
        <PlanCalendar planId={123} planName="Marathon Training" />
      );

      expect(
        screen.getByRole('heading', { level: 2, name: 'Marathon Training' })
      ).toBeInTheDocument();
    });

    it('should fall back to the plan title from the plans list', () => {
      mockFullPlan();
      vi.mocked(useTrainingPlans).mockReturnValue(
        queryResult({ data: [{ planId: 123, title: 'Spring Build' }] })
      );

      renderWithQueryClient(<PlanCalendar planId={123} />);

      expect(
        screen.getByRole('heading', { level: 2, name: 'Spring Build' })
      ).toBeInTheDocument();
    });

    it('should show a default title when no name is known', () => {
      mockFullPlan();

      renderWithQueryClient(<PlanCalendar planId={123} />);

      expect(
        screen.getByRole('heading', { level: 2, name: 'Training Plan' })
      ).toBeInTheDocument();
    });
  });
});
