import { useEffect, useRef, useState, type ReactElement } from 'react';

import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

/** How long "Updated" stays on the button once a refresh has finished. */
export const REFRESHED_SHOWN_MS = 2000;

type RefreshStatus = 'idle' | 'refreshing' | 'done';

/**
 * The panel's Refresh control. The cards keep their numbers while they are
 * read again, so the button itself says it is working and when it is done.
 */
export function RefreshButton({
  onRefresh,
}: {
  onRefresh: () => Promise<void> | void;
}): ReactElement {
  const [status, setStatus] = useState<RefreshStatus>('idle');
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (doneTimer.current !== null) {
        clearTimeout(doneTimer.current);
      }
    };
  }, []);

  const handleClick = async (): Promise<void> => {
    if (status === 'refreshing') {
      return;
    }
    if (doneTimer.current !== null) {
      clearTimeout(doneTimer.current);
      doneTimer.current = null;
    }
    setStatus('refreshing');
    let finished = true;
    try {
      await onRefresh();
    } catch {
      // Sections report their own failures; the button only stops spinning.
      finished = false;
    }
    if (!mounted.current) {
      return;
    }
    if (!finished) {
      setStatus('idle');
      return;
    }
    setStatus('done');
    doneTimer.current = setTimeout(() => {
      doneTimer.current = null;
      setStatus('idle');
    }, REFRESHED_SHOWN_MS);
  };

  const label =
    status === 'refreshing'
      ? ATHLETE_PANEL_STRINGS.REFRESHING
      : status === 'done'
        ? ATHLETE_PANEL_STRINGS.REFRESHED
        : ATHLETE_PANEL_STRINGS.REFRESH;

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      aria-label={ATHLETE_PANEL_STRINGS.REFRESH}
      aria-busy={status === 'refreshing'}
      title={ATHLETE_PANEL_STRINGS.REFRESH}
      data-status={status}
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
        status === 'done'
          ? 'border-green-300 bg-green-50 text-green-700'
          : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
      } ${status === 'refreshing' ? 'cursor-wait' : ''}`}
    >
      {status === 'done' ? (
        <svg
          viewBox="0 0 20 20"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4.5 10.5l3.5 3.5 7.5-8" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 20 20"
          className={`h-3.5 w-3.5 ${
            status === 'refreshing' ? 'motion-safe:animate-spin' : ''
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3h-3" />
        </svg>
      )}
      <span aria-live="polite">{label}</span>
    </button>
  );
}
