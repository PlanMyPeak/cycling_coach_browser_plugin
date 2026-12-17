import type { ReactElement } from 'react';

/**
 * Small line icons for the activity cards, standing in for the symbols
 * PlanMyPeak's activity review puts beside the same headings. Drawn here so
 * the panel loads no icon font.
 */

export type ActivityIconName =
  | 'sparkle'
  | 'thumbUp'
  | 'trendUp'
  | 'trendFlat'
  | 'trendDown'
  | 'flag'
  | 'note'
  | 'chart'
  | 'timeline'
  | 'compare';

const PATHS: Record<ActivityIconName, string> = {
  sparkle:
    'M10 2.5l1.6 4.4 4.4 1.6-4.4 1.6L10 14.5l-1.6-4.4L4 8.5l4.4-1.6zM15.5 13l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
  thumbUp:
    'M6.5 9v8.5M6.5 9l3-6c1.2 0 2 .9 2 2v2.5h4a1.5 1.5 0 0 1 1.5 1.8l-1.2 6A1.5 1.5 0 0 1 14.3 17H6.5M3 9h3.5v8.5H3z',
  trendUp: 'M2.5 14.5l5-5 3.5 3.5 6.5-6.5M12.5 6.5h5v5',
  trendFlat: 'M2.5 10h15M13.5 6l4 4-4 4',
  trendDown: 'M2.5 5.5l5 5 3.5-3.5 6.5 6.5M12.5 13.5h5v-5',
  flag: 'M4.5 17.5V3M4.5 3.5h10l-2 3.5 2 3.5h-10',
  note: 'M3.5 4.5h13v9h-7l-4 3v-3h-2z',
  chart: 'M2.5 15.5l4-5 3 3 3.5-6 4.5 5',
  timeline:
    'M3 10h14M6 10a1.5 1.5 0 1 0 0-.01M14 10a1.5 1.5 0 1 0 0-.01M10 6v8',
  compare: 'M3.5 7h12l-3-3M16.5 13h-12l3 3',
};

export function ActivityIcon({
  name,
  className = '',
}: {
  name: ActivityIconName;
  className?: string;
}): ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-4 w-4 shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
