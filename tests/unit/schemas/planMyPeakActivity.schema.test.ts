import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  PlanMyPeakActivityComparisonResponseSchema,
  PlanMyPeakActivityReviewResponseSchema,
  isPlanMyPeakActivityId,
} from '@/schemas/planMyPeakActivity.schema';
import { logger } from '@/utils/logger';

const ACTIVITY_ID = '00000000-0000-4000-8000-0000000000a1';
const ATHLETE_ID = '00000000-0000-4000-8000-000000000001';

const REVIEW = {
  activity: { id: ACTIVITY_ID, athleteId: ATHLETE_ID },
  feedback: null,
  feedbackStatus: 'none',
  coachEditedMarkdown: null,
  derivedMetrics: null,
  suppressEmptyMetrics: true,
};

describe('planMyPeakActivity.schema', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('isPlanMyPeakActivityId', () => {
    it.each([
      [ACTIVITY_ID, true],
      ['../athletes', false],
      ['0000', false],
      [7, false],
    ])('should answer for %j', (value, expected) => {
      expect(isPlanMyPeakActivityId(value)).toBe(expected);
    });
  });

  describe('review', () => {
    it('should accept an answer with nothing computed, quietly', () => {
      const debug = vi.spyOn(logger, 'debug').mockImplementation(() => {});

      expect(
        PlanMyPeakActivityReviewResponseSchema.parse(REVIEW)
      ).toMatchObject({
        feedback: null,
        derivedMetrics: null,
        hasComparableSessions: false,
      });
      expect(debug).not.toHaveBeenCalled();
    });

    it.each([
      [{ activity: { athleteId: ATHLETE_ID } }, 'no activity id'],
      [{ activity: { id: ACTIVITY_ID } }, 'no athlete'],
      [
        { activity: { id: 'x', athleteId: ATHLETE_ID } },
        'an id that is not one',
      ],
    ])('should fail on %j (%s)', (patch) => {
      expect(() =>
        PlanMyPeakActivityReviewResponseSchema.parse({ ...REVIEW, ...patch })
      ).toThrow();
    });

    it('should name the block that came in an unexpected shape, and never its content', () => {
      const debug = vi.spyOn(logger, 'debug').mockImplementation(() => {});

      const parsed = PlanMyPeakActivityReviewResponseSchema.parse({
        ...REVIEW,
        feedback: { narrative: 'Private words', strengths: 'not a list' },
        derivedMetrics: {
          metrics: {
            aerobicDecoupling: { available: true, totalDecayPct: 'x' },
          },
        },
      });

      // A list in the wrong shape costs that list, not the feedback.
      expect(parsed.feedback).toMatchObject({
        narrative: 'Private words',
        strengths: [],
      });
      expect(parsed.derivedMetrics?.metrics?.aerobicDecoupling).toBeNull();
      const logged = debug.mock.calls.map((call) => call.join(' ')).join('\n');
      expect(logged).toContain('derivedMetrics.metrics.aerobicDecoupling');
      expect(logged).not.toContain('Private words');
    });

    it('should log a feedback block that is not an object', () => {
      const debug = vi.spyOn(logger, 'debug').mockImplementation(() => {});

      const parsed = PlanMyPeakActivityReviewResponseSchema.parse({
        ...REVIEW,
        feedback: 'Private words',
      });

      expect(parsed.feedback).toBeNull();
      expect(debug).toHaveBeenCalledWith(
        '[PlanMyPeak activity] unexpected shape: feedback'
      );
    });
  });

  describe('comparison', () => {
    it('should keep the sessions when the written comparison is unreadable', () => {
      vi.spyOn(logger, 'debug').mockImplementation(() => {});

      const parsed = PlanMyPeakActivityComparisonResponseSchema.parse({
        activityId: ACTIVITY_ID,
        eligible: true,
        comparison: 'soon',
        sessions: [{ activityId: 'old', workoutDate: '2026-10-01' }],
        droppedMatches: [],
      });

      expect(parsed.comparison).toBeNull();
      expect(parsed.sessions).toHaveLength(1);
    });
  });
});
