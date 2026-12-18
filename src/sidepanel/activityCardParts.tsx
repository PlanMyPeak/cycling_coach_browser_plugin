import type { ReactElement, ReactNode } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import { ActivityIcon, type ActivityIconName } from '@/sidepanel/activityIcons';
import {
  CARD_CLASS,
  ERROR_CLASS,
  QUIET_CLASS,
  RETRY_BUTTON_CLASS,
} from '@/sidepanel/cardStyles';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

/** The look of a card's heading on PlanMyPeak's activity review. */
export const CARD_HEADING_CLASS = 'text-base font-semibold text-[#1b2540]';

/** The frame every card of the activity view shares. */
export function Card({
  testId,
  title,
  icon,
  aside,
  children,
}: {
  testId: string;
  title: string;
  icon?: ActivityIconName;
  aside?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <section data-testid={testId} className={`mt-3 @container ${CARD_CLASS}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={`flex items-center gap-2 ${CARD_HEADING_CLASS}`}>
          {icon && (
            <ActivityIcon
              name={icon}
              className="h-[18px] w-[18px] text-[#2563eb]"
            />
          )}
          {title}
        </h2>
        {aside}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** A section's loading and failed states; its data goes to `children`. */
export function SectionBody<T>({
  section,
  what,
  children,
}: {
  section: AthletePanelSection<T>;
  what: string;
  children: (data: T) => ReactNode;
}): ReactElement {
  if (section.status === 'loading') {
    return <p className={QUIET_CLASS}>Loading…</p>;
  }
  if (section.status === 'not_served') {
    return <p className={QUIET_CLASS}>{ATHLETE_PANEL_STRINGS.NOT_SERVED}</p>;
  }
  if (section.status === 'error') {
    return (
      <div>
        <p className={ERROR_CLASS}>{what} could not be loaded.</p>
        <button
          type="button"
          onClick={section.retry}
          className={RETRY_BUTTON_CLASS}
        >
          Try again
        </button>
      </div>
    );
  }
  return <>{children(section.data)}</>;
}
