/**
 * The PlanMyPeak status row for an athlete account: a correct sign-in drawn
 * green, with a yellow notice below it about imports. Red is kept for a
 * failed sign-in.
 */

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { AuthRow } from '@/popup/components/shared/AuthRow';
import { PlanMyPeakAthleteNotice } from '@/popup/components/shared/PlanMyPeakAthleteNotice';
import {
  buildProviderStatusLabel,
  isPlanMyPeakAthleteSession,
  planMyPeakRowError,
  planMyPeakSignInHint,
  PLANMYPEAK_AUTH_ERRORS,
} from '@/utils/uiStrings';

/** The row as the popup draws it, with the athlete notice under it. */
function drawRow(error: string): HTMLElement {
  const isAthlete = isPlanMyPeakAthleteSession(error);
  render(
    <>
      <AuthRow
        label={buildProviderStatusLabel('PlanMyPeak', false, false, error)}
        subtitle={
          isAthlete
            ? 'Token 2m ago'
            : planMyPeakSignInHint('localhost:3001', error)
        }
        isAuthenticated={isAthlete}
        isLoading={false}
        error={planMyPeakRowError(error)}
      />
      {isAthlete ? <PlanMyPeakAthleteNotice /> : null}
    </>
  );
  return screen
    .getByText(/^PlanMyPeak:/)
    .closest('div.rounded-lg') as HTMLElement;
}

describe('PlanMyPeak status row', () => {
  it('should draw an athlete sign-in green, with the import notice in yellow below it', () => {
    const row = drawRow(PLANMYPEAK_AUTH_ERRORS.NOT_COACH);

    expect(row).toHaveTextContent('PlanMyPeak: Signed in as an athlete');
    expect(row.className).toMatch(/bg-green-50/);
    expect(row).not.toHaveTextContent(PLANMYPEAK_AUTH_ERRORS.NOT_COACH);

    const notice = screen.getByTestId('planmypeak-athlete-notice');
    expect(notice).toHaveTextContent(
      'The athlete panel works with this account. Importing workouts needs a coach account.'
    );
    expect(notice.className).toMatch(/bg-yellow-50/);
    expect(
      row.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('should stay red, with no athlete notice, when the sign-in check failed', () => {
    const row = drawRow(PLANMYPEAK_AUTH_ERRORS.VALIDATION_FAILED);

    expect(
      screen.queryByTestId('planmypeak-athlete-notice')
    ).not.toBeInTheDocument();
    expect(row.className).toMatch(/bg-red-50/);
    expect(row).toHaveTextContent(PLANMYPEAK_AUTH_ERRORS.VALIDATION_FAILED);
  });
});
