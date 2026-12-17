/**
 * Unit tests for CalendarWeekRow component
 *
 * A week row is a week-number column followed by seven day cells, Monday
 * first; each day cell shows that day's items as icon badges.
 */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CalendarWeekRow } from '@/popup/components/CalendarWeekRow';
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
  title: 'Monday Workout',
  workoutTypeValueId: 3,
  code: null,
  workoutDay: '2026-02-24',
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

const mockNote: CalendarNote = {
  id: 1,
  title: 'Week note',
  description: 'Focus on recovery',
  noteDate: '2026-02-25',
  createdDate: '2026-02-01T00:00:00Z',
  modifiedDate: '2026-02-01T00:00:00Z',
  planId: 456,
  attachments: [],
};

const mockEvent: CalendarEvent = {
  id: 1,
  planId: 456,
  eventDate: '2026-03-02',
  name: 'Race Day',
  eventType: 'Run',
  description: null,
  comment: null,
  distance: 10,
  distanceUnits: 'km',
  legs: [],
};

const classicWorkout: UnifiedWorkout = {
  ...mockWorkout,
  workoutSource: 'classic',
};

type DayData = {
  workouts: UnifiedWorkout[];
  notes: CalendarNote[];
  events: CalendarEvent[];
};

function day(data: Partial<DayData>): DayData {
  return {
    workouts: data.workouts ?? [],
    notes: data.notes ?? [],
    events: data.events ?? [],
  };
}

function renderRow(
  weekNumber: number,
  weekData: Map<number, DayData> = new Map()
): HTMLElement {
  const { container } = render(
    <CalendarWeekRow weekNumber={weekNumber} weekData={weekData} />
  );
  return container.firstElementChild as HTMLElement;
}

/** The seven day cells, Monday first; the row's first column is the week. */
function dayCells(row: HTMLElement): HTMLElement[] {
  return Array.from(row.children).slice(1) as HTMLElement[];
}

function hasIcon(cell: HTMLElement, iconClass: string): boolean {
  return cell.querySelector(`.${iconClass}`) !== null;
}

describe('CalendarWeekRow', () => {
  describe('week number', () => {
    it.each([0, 1, 2, 10, 52])(
      'should label week %i in the first column and the row',
      (weekNumber) => {
        const row = renderRow(weekNumber);

        const heading = screen.getByRole('heading', { level: 3 });
        expect(heading).toHaveTextContent(`W${weekNumber}`);
        expect(row.firstElementChild).toContainElement(heading);
        expect(row).toHaveAttribute('aria-label', `Week ${weekNumber}`);
      }
    );
  });

  describe('layout', () => {
    it('should lay out a week column and seven day columns', () => {
      const row = renderRow(1);

      expect(row.children).toHaveLength(8);
      expect(row).toHaveClass('grid');
      expect(row.style.gridTemplateColumns).toBe('50px repeat(7, 1fr)');
    });

    it('should show every day as empty when the week has no data', () => {
      const row = renderRow(1);

      const cells = dayCells(row);
      expect(cells).toHaveLength(7);
      for (const cell of cells) {
        expect(cell.textContent).toBe('-');
      }
    });
  });

  describe('data distribution', () => {
    it('should put each day data in its own cell, Monday first', () => {
      const weekData = new Map<number, DayData>([
        [0, day({ workouts: [classicWorkout] })],
        [1, day({ notes: [mockNote] })],
        [6, day({ events: [mockEvent] })],
      ]);

      const cells = dayCells(renderRow(1, weekData));

      expect(hasIcon(cells[0], 'lucide-person-standing')).toBe(true);
      expect(hasIcon(cells[1], 'lucide-sticky-note')).toBe(true);
      expect(hasIcon(cells[6], 'lucide-flag')).toBe(true);
      for (const index of [2, 3, 4, 5]) {
        expect(cells[index].textContent).toBe('-');
      }
    });

    it('should show every item of a busy day in that day cell', () => {
      const bike: UnifiedWorkout = {
        ...classicWorkout,
        workoutId: 2,
        workoutTypeValueId: 2,
      };
      const weekData = new Map<number, DayData>([
        [
          3,
          day({
            workouts: [classicWorkout, bike],
            notes: [mockNote],
            events: [mockEvent],
          }),
        ],
      ]);

      const cells = dayCells(renderRow(1, weekData));

      expect(cells[3].querySelectorAll('svg')).toHaveLength(4);
      expect(hasIcon(cells[3], 'lucide-bike')).toBe(true);
      expect(cells[2].textContent).toBe('-');
    });
  });
});
