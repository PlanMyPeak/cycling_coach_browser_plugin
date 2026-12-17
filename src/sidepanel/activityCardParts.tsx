import type { ReactElement, ReactNode } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import {
  CARD_CLASS,
  ERROR_CLASS,
  MONO_LABEL_CLASS,
  QUIET_CLASS,
  RETRY_BUTTON_CLASS,
} from '@/sidepanel/cardStyles';

/** The frame every card of the activity view shares. */
export function Card({
  testId,
  title,
  aside,
  children,
}: {
  testId: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <section data-testid={testId} className={`mt-3 ${CARD_CLASS}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={MONO_LABEL_CLASS}>{title}</h2>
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
