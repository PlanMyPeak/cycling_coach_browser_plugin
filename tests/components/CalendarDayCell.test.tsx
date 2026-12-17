/**
 * Unit tests for CalendarDayCell component
 *
 * The cell shows one icon badge per workout, note and event; details
 * appear in a popup on hover.
 */

import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CalendarDayCell } from '@/popup/components/CalendarDayCell';
import type { UnifiedWorkout } from '@/popup/components/PlanCalendar';
import type {
  PlanWorkout,
  CalendarNote,
  CalendarEvent,
} from '@/types/api.types';

// Mock data
const mockWorkout: PlanWorkout = {
  workoutId: 1,
  athleteId: 123,
  title: 'Recovery Run',
  workoutTypeValueId: 3,
  code: null,
  workoutDay: '2026-02-24',
  startTime: null,
  startTimePlanned: null,
  isItAnOr: false,
  isHidden: false,
  completed: false,
  description: 'Easy 5k run',
  userTags: null,
  coachComments: null,
  workoutComments: null,
  newComment: null,
  hasPrivateWorkoutNoteForCaller: false,
  publicSettingValue: 0,
  sharedWorkoutInformationKey: null,
  sharedWorkoutInformationExpireKey: null,
  distance: 5000,
  distancePlanned: 5000,
  distanceCustomized: null,
  distanceUnitsCustomized: null,
  totalTime: null,
  totalTimePlanned: 0.5,
  heartRateMinimum: null,
  heartRateMaximum: null,
  heartRateAverage: null,
  calories: null,
  caloriesPlanned: null,
  tssActual: null,
  tssPlanned: 42,
  tssSource: null,
  if: null,
  ifPlanned: 0.65,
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

const mockNote: CalendarNote = {
  id: 1,
  title: 'Week 2 starting',
  description: 'Recovery week focus',
  noteDate: '2026-02-24',
  createdDate: '2026-02-01T00:00:00Z',
  modifiedDate: '2026-02-01T00:00:00Z',
  planId: 456,
  attachments: [],
};

const mockEvent: CalendarEvent = {
  id: 1,
  planId: 456,
  eventDate: '2026-02-24',
  name: 'Husky',
  eventType: 'MultisportTriathlon',
  description: null,
  comment: null,
  distance: 51.5,
  distanceUnits: 'km',
  legs: [],
};

const classicWorkout: UnifiedWorkout = {
  ...mockWorkout,
  workoutSource: 'classic',
};

const rxWorkout: UnifiedWorkout = {
  workoutSource: 'rxBuilder',
  id: 'rx-1',
  calendarId: 123,
  title: 'Lower Body Strength',
  instructions: 'Rest 90s between sets',
  prescribedDate: '2026-02-24',
  prescribedStartTime: null,
  startDateTime: null,
  completedDateTime: null,
  orderOnDay: null,
  workoutType: 'StructuredStrength',
  workoutSubTypeId: null,
  isLocked: false,
  isHidden: false,
  totalBlocks: 2,
  completedBlocks: 0,
  totalPrescriptions: 2,
  completedPrescriptions: 0,
  totalSets: 6,
  completedSets: 0,
  compliancePercent: 0,
  sequenceSummary: [
    { sequenceOrder: 'A', title: 'Back Squat', compliancePercent: 0 },
    { sequenceOrder: 'B', title: 'Romanian Deadlift', compliancePercent: 0 },
  ],
  rpe: null,
  feel: null,
  prescribedDurationInSeconds: null,
  executedDurationInSeconds: null,
  lastUpdatedAt: '2026-02-01T00:00:00Z',
};

function renderCell(
  props: Partial<{
    workouts: UnifiedWorkout[];
    notes: CalendarNote[];
    events: CalendarEvent[];
  }> = {}
): ReturnType<typeof render> {
  return render(
    <CalendarDayCell
      dayOfWeek={0}
      workouts={props.workouts ?? []}
      notes={props.notes ?? []}
      events={props.events ?? []}
    />
  );
}

/** The badge that wraps a Lucide icon, found by the icon's class. */
function badgeFor(container: HTMLElement, iconClass: string): HTMLElement {
  const icon = container.querySelector(`.${iconClass}`);
  if (!icon?.parentElement) {
    throw new Error(`No badge with icon .${iconClass}`);
  }
  return icon.parentElement;
}

function badges(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('.cursor-pointer'));
}

describe('CalendarDayCell', () => {
  describe('empty state', () => {
    it('should render a dash when the day has no items', () => {
      const { container } = renderCell();

      expect(container.textContent).toBe('-');
      expect(badges(container)).toHaveLength(0);
    });
  });

  describe('workout badges', () => {
    it('should render one badge per workout without showing details', () => {
      const bike: UnifiedWorkout = {
        ...classicWorkout,
        workoutId: 2,
        title: 'Bike Ride',
        workoutTypeValueId: 2,
      };
      const { container } = renderCell({ workouts: [classicWorkout, bike] });

      expect(badges(container)).toHaveLength(2);
      expect(screen.queryByText('Recovery Run')).not.toBeInTheDocument();
    });

    it('should pick the icon from the workout type', () => {
      const bike: UnifiedWorkout = {
        ...classicWorkout,
        workoutId: 2,
        workoutTypeValueId: 2,
      };
      const unknown: UnifiedWorkout = {
        ...classicWorkout,
        workoutId: 3,
        workoutTypeValueId: 999,
      };
      const { container } = renderCell({
        workouts: [classicWorkout, bike, unknown],
      });

      expect(container.querySelector('.lucide-person-standing')).not.toBeNull();
      expect(container.querySelector('.lucide-bike')).not.toBeNull();
      expect(container.querySelector('.lucide-activity')).not.toBeNull();
    });

    it('should show the workout metrics on hover', async () => {
      const user = userEvent.setup();
      const { container } = renderCell({ workouts: [classicWorkout] });

      await user.hover(badgeFor(container, 'lucide-person-standing'));

      expect(await screen.findByText('Recovery Run')).toBeInTheDocument();
      expect(screen.getByText('30m')).toBeInTheDocument();
      expect(screen.getByText('5.0 km')).toBeInTheDocument();
      expect(screen.getByText('42')).toBeInTheDocument();
      expect(screen.getByText('0.65')).toBeInTheDocument();
      expect(screen.getByText('Easy 5k run')).toBeInTheDocument();
      expect(screen.queryByText('Elevation:')).not.toBeInTheDocument();
    });

    it('should hide the details when the pointer leaves', async () => {
      const user = userEvent.setup();
      const { container } = renderCell({ workouts: [classicWorkout] });
      const badge = badgeFor(container, 'lucide-person-standing');

      await user.hover(badge);
      expect(await screen.findByText('Recovery Run')).toBeInTheDocument();

      await user.unhover(badge);
      await waitFor(() => {
        expect(screen.queryByText('Recovery Run')).not.toBeInTheDocument();
      });
    });

    it('should show the exercise sequence for a structured strength workout', async () => {
      const user = userEvent.setup();
      const { container } = renderCell({ workouts: [rxWorkout] });

      await user.hover(badgeFor(container, 'lucide-dumbbell'));

      expect(
        await screen.findByText('Lower Body Strength')
      ).toBeInTheDocument();
      expect(screen.getByText('Rest 90s between sets')).toBeInTheDocument();
      expect(screen.getByText('A. Back Squat')).toBeInTheDocument();
      expect(screen.getByText('B. Romanian Deadlift')).toBeInTheDocument();
      expect(screen.getByText(/6 sets • 2\s+exercises/)).toBeInTheDocument();
    });
  });

  describe('note badges', () => {
    it('should show the note on hover', async () => {
      const user = userEvent.setup();
      const { container } = renderCell({ notes: [mockNote] });

      expect(screen.queryByText('Week 2 starting')).not.toBeInTheDocument();
      await user.hover(badgeFor(container, 'lucide-sticky-note'));

      expect(await screen.findByText('Week 2 starting')).toBeInTheDocument();
      expect(screen.getByText('Recovery week focus')).toBeInTheDocument();
    });
  });

  describe('event badges', () => {
    it('should show the event on hover', async () => {
      const user = userEvent.setup();
      const { container } = renderCell({ events: [mockEvent] });

      await user.hover(badgeFor(container, 'lucide-flag'));

      expect(await screen.findByText('Husky')).toBeInTheDocument();
      expect(screen.getByText('MultisportTriathlon')).toBeInTheDocument();
      expect(screen.getByText('Distance: 51.5 km')).toBeInTheDocument();
    });
  });

  describe('mixed content', () => {
    it('should render workouts, then notes, then events', () => {
      const { container } = renderCell({
        workouts: [classicWorkout],
        notes: [mockNote],
        events: [mockEvent],
      });

      const icons = badges(container).map(
        (badge) => badge.querySelector('svg')?.getAttribute('class') ?? ''
      );
      expect(icons).toHaveLength(3);
      expect(icons[0]).toContain('lucide-person-standing');
      expect(icons[1]).toContain('lucide-sticky-note');
      expect(icons[2]).toContain('lucide-flag');
    });
  });
});
