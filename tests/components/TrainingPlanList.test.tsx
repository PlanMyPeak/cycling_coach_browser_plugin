/**
 * Unit tests for TrainingPlanList component
 *
 * Tests training plan list rendering, loading states, and error handling.
 * Plans are listed by TrainingPeaks folder first; opening a folder shows
 * its plan cards.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TrainingPlanList } from '@/popup/components/TrainingPlanList';
import type { TrainingPlan } from '@/types/api.types';
import type { PlanFolder } from '@/schemas/trainingPlan.schema';

// Mock the useTrainingPlans hook
vi.mock('@/hooks/useTrainingPlans', () => ({
  useTrainingPlans: vi.fn(),
}));

vi.mock('@/hooks/useTrainingPlanFolders', () => ({
  useTrainingPlanFolders: vi.fn(),
}));

import { useTrainingPlans } from '@/hooks/useTrainingPlans';
import { useTrainingPlanFolders } from '@/hooks/useTrainingPlanFolders';

// Mock training plans data
const mockPlans: TrainingPlan[] = [
  {
    planAccess: {
      planAccessId: 1,
      personId: 123,
      planId: 456,
      accessFromPayment: false,
      accessFromShare: true,
      grantedFromPersonId: 789,
      planAccessType: 1,
    },
    planId: 456,
    planPersonId: 123,
    ownerPersonId: 789,
    createdOn: '2025-01-01T00:00:00Z',
    title: 'Cycling Custom Training Plan',
    author: 'Coach Example',
    planEmail: 'test@example.com',
    planLanguage: 'en',
    dayCount: 21,
    weekCount: 3,
    startDate: '2026-02-24',
    endDate: '2026-03-13',
    workoutCount: 8,
    eventCount: 1,
    description: 'A custom training plan',
    planCategory: 1,
    subcategory: null,
    additionalCriteria: null,
    eventPlan: false,
    eventName: null,
    eventDate: null,
    forceDate: false,
    isDynamic: false,
    isPublic: false,
    isSearchable: false,
    price: null,
    customUrl: 0,
    hasWeeklyGoals: false,
    sampleWeekOne: null,
    sampleWeekTwo: null,
  },
  {
    planAccess: {
      planAccessId: 2,
      personId: 123,
      planId: 789,
      accessFromPayment: true,
      accessFromShare: false,
      grantedFromPersonId: 123,
      planAccessType: 1,
    },
    planId: 789,
    planPersonId: 123,
    ownerPersonId: 123,
    createdOn: '2025-01-15T00:00:00Z',
    title: 'Running Base Building Plan',
    author: 'Coach John',
    planEmail: 'coach@example.com',
    planLanguage: 'en',
    dayCount: 42,
    weekCount: 6,
    startDate: '2026-03-01',
    endDate: '2026-04-11',
    workoutCount: 24,
    eventCount: 0,
    description: 'Build your aerobic base',
    planCategory: 2,
    subcategory: null,
    additionalCriteria: null,
    eventPlan: false,
    eventName: null,
    eventDate: null,
    forceDate: false,
    isDynamic: false,
    isPublic: true,
    isSearchable: true,
    price: 29.99,
    customUrl: 0,
    hasWeeklyGoals: true,
    sampleWeekOne: null,
    sampleWeekTwo: null,
  },
];

const cyclingFolder: PlanFolder = {
  folderId: 'folder-1',
  folderName: 'Cycling Plans',
  ownerId: 123,
  planIds: [456],
};

function mockFolders(folders: PlanFolder[] | undefined): void {
  vi.mocked(useTrainingPlanFolders).mockReturnValue({
    data: folders,
  } as never);
}

/** Open a folder from the folder listing, the list's first screen. */
async function openFolder(
  user: ReturnType<typeof userEvent.setup>,
  name: string
): Promise<void> {
  await user.click(screen.getByRole('button', { name: new RegExp(name) }));
}

function renderWithQueryClient(
  ui: React.ReactElement
): ReturnType<typeof render> {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

describe('TrainingPlanList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFolders([]);
  });

  describe('loading state', () => {
    it('should display loading spinner when loading', () => {
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: undefined,
        isLoading: true,
        error: null,
        refetch: vi.fn(),
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );

      // Should show loading state
      expect(screen.getByRole('status')).toBeInTheDocument();
    });
  });

  describe('error state', () => {
    it('should display error message when fetch fails', () => {
      const mockError = new Error('Network error');
      const mockRefetch = vi.fn();

      vi.mocked(useTrainingPlans).mockReturnValue({
        data: undefined,
        isLoading: false,
        error: mockError,
        refetch: mockRefetch,
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );

      expect(screen.getByText('Failed to Load Data')).toBeInTheDocument();
      expect(
        screen.getByText('Network error - check your internet connection')
      ).toBeInTheDocument();
    });

    it('should call refetch when retry button clicked', async () => {
      const user = userEvent.setup();
      const mockError = new Error('Network error');
      const mockRefetch = vi.fn();

      vi.mocked(useTrainingPlans).mockReturnValue({
        data: undefined,
        isLoading: false,
        error: mockError,
        refetch: mockRefetch,
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );

      const retryButton = screen.getByRole('button', { name: /retry/i });
      await user.click(retryButton);

      expect(mockRefetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('empty state', () => {
    it('should display empty state when no plans available', () => {
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: [],
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );

      expect(screen.getByText('No Plans Found')).toBeInTheDocument();
      expect(
        screen.getByText("You don't have any training plans yet.")
      ).toBeInTheDocument();
    });
  });

  describe('folder listing', () => {
    it('should list folders with their plan counts before any plan', () => {
      mockFolders([cyclingFolder]);
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: mockPlans,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      renderWithQueryClient(<TrainingPlanList onSelectPlan={vi.fn()} />);

      const cycling = screen.getByRole('button', { name: /Cycling Plans/ });
      const ungrouped = screen.getByRole('button', { name: /Ungrouped/ });
      expect(within(cycling).getByText('1')).toBeInTheDocument();
      expect(within(ungrouped).getByText('1')).toBeInTheDocument();
      expect(
        screen.queryByText('Cycling Custom Training Plan')
      ).not.toBeInTheDocument();
    });

    it('should show only the opened folder plans and go back to the listing', async () => {
      const user = userEvent.setup();
      mockFolders([cyclingFolder]);
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: mockPlans,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      renderWithQueryClient(<TrainingPlanList onSelectPlan={vi.fn()} />);
      await openFolder(user, 'Cycling Plans');

      expect(
        screen.getByText('Cycling Custom Training Plan')
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Running Base Building Plan')
      ).not.toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: /All plan libraries/ })
      );
      expect(
        screen.getByRole('button', { name: /Ungrouped/ })
      ).toBeInTheDocument();
    });
  });

  describe('success state', () => {
    it('should display all training plan cards', async () => {
      const user = userEvent.setup();
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: mockPlans,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );
      await openFolder(user, 'Ungrouped');

      expect(
        screen.getByText('Cycling Custom Training Plan')
      ).toBeInTheDocument();
      expect(
        screen.getByText('Running Base Building Plan')
      ).toBeInTheDocument();
    });

    it('should call onSelectPlan when plan card clicked', async () => {
      const user = userEvent.setup();
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: mockPlans,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );
      await openFolder(user, 'Ungrouped');

      const firstPlanCard = screen.getByRole('button', {
        name: /Cycling Custom Training Plan/,
      });
      await user.click(firstPlanCard);

      expect(mockOnSelectPlan).toHaveBeenCalledWith(456);
      expect(mockOnSelectPlan).toHaveBeenCalledTimes(1);
    });

    it('should render plans in correct order', async () => {
      const user = userEvent.setup();
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: mockPlans,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );
      await openFolder(user, 'Ungrouped');

      const planTitles = screen.getAllByRole('heading', { level: 3 });
      expect(planTitles[0]).toHaveTextContent('Cycling Custom Training Plan');
      expect(planTitles[1]).toHaveTextContent('Running Base Building Plan');
    });
  });

  describe('edge cases', () => {
    it('should handle undefined data gracefully', () => {
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: undefined,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );

      expect(screen.getByText('No Plans Found')).toBeInTheDocument();
    });

    it('should handle single plan correctly', async () => {
      const user = userEvent.setup();
      vi.mocked(useTrainingPlans).mockReturnValue({
        data: [mockPlans[0]],
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      } as never);

      const mockOnSelectPlan = vi.fn();
      renderWithQueryClient(
        <TrainingPlanList onSelectPlan={mockOnSelectPlan} />
      );
      await openFolder(user, 'Ungrouped');

      expect(
        screen.getByText('Cycling Custom Training Plan')
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Running Base Building Plan')
      ).not.toBeInTheDocument();
    });
  });
});
