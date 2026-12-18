import type { ReactElement } from 'react';

import { PLANMYPEAK_ATHLETE_IMPORT_NOTICE } from '@/utils/uiStrings';

/**
 * Shown under the PlanMyPeak status row when the signed-in account is an
 * athlete: the sign-in is correct (the row is green); importing is not
 * available to it.
 */
export function PlanMyPeakAthleteNotice(): ReactElement {
  return (
    <p
      role="note"
      data-testid="planmypeak-athlete-notice"
      className="rounded-lg border border-yellow-200 bg-yellow-50 p-2 text-[11px] text-yellow-800"
    >
      {PLANMYPEAK_ATHLETE_IMPORT_NOTICE}
    </p>
  );
}
