import type { ReactElement, ReactNode } from 'react';

import type { AthletePanelSection } from '@/hooks/useAthletePanel';
import type {
  PlanMyPeakAthleteTrainingLoad,
  PlanMyPeakAthleteWellness,
} from '@/schemas/planMyPeakAthlete.schema';
import {
  CAPTION_CLASS,
  CARD_CLASS,
  ERROR_CLASS,
  MONO_LABEL_CLASS,
  QUIET_CLASS,
  RETRY_BUTTON_CLASS,
} from '@/sidepanel/cardStyles';
import {
  formatSignedWhole,
  formatSleep,
  formatWhole,
} from '@/sidepanel/format';
import {
  FORM_ZONE_LABEL,
  TREND_VIEW_BOX,
  fitnessChange,
  fitnessSummary,
  formZone,
  restingHeartRateSummary,
  trendPath,
  type FitnessKey,
} from '@/utils/athletePanelModel';
import type { AthletePanelSectionVisibility } from '@/utils/athletePanelSections';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';

type Tone = 'fitness' | 'fatigue' | 'form' | 'restingHr';

const TONE_STROKE: Record<Tone, string> = {
  fitness: '#2563eb',
  fatigue: '#7c3aed',
  form: '#d97706',
  restingHr: '#6b7280',
};

const FITNESS_CARDS: ReadonlyArray<{
  key: FitnessKey;
  section: 'fitness' | 'fatigue' | 'form';
  label: string;
  tone: Tone;
  caption: string | null;
}> = [
  {
    key: 'ctl',
    section: 'fitness',
    label: 'Fitness (CTL)',
    tone: 'fitness',
    caption: '42-day training load · vs last week',
  },
  {
    key: 'atl',
    section: 'fatigue',
    label: 'Fatigue (ATL)',
    tone: 'fatigue',
    caption: '7-day training load · vs last week',
  },
  {
    key: 'tsb',
    section: 'form',
    label: 'Form (TSB)',
    tone: 'form',
    caption: null,
  },
];

/**
 * One card per row in a narrow panel, two from 24rem and all in one row from
 * 48rem. Cards grow, so a row the coach's choice leaves short is filled.
 */
const METRIC_CARD_FLEX_CLASS =
  'flex-[1_1_100%] @sm:flex-[1_1_calc(50%-0.375rem)] @3xl:flex-[1_1_0]';

const RESTING_HR_LABEL = 'Resting HR 7D';

/** A 28-day trend line. Decorative: the card states the value. */
function TrendLine({
  values,
  tone,
}: {
  values: readonly (number | null)[];
  tone: Tone;
}): ReactElement {
  const path = trendPath(values);
  return (
    <svg
      viewBox={TREND_VIEW_BOX}
      preserveAspectRatio="none"
      aria-hidden="true"
      data-testid="trend-line"
      className="h-8 min-w-10 flex-[0_1_120px] overflow-visible"
    >
      {path && (
        <path
          d={path}
          fill="none"
          stroke={TONE_STROKE[tone]}
          strokeWidth={1.75}
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function CardFrame({
  label,
  caption,
  testId,
  wide = false,
  children,
}: {
  label: string;
  caption?: string;
  testId: string;
  /** Takes a whole row however wide the panel is. */
  wide?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <article
      aria-label={label}
      data-testid={testId}
      className={`${CARD_CLASS} flex min-w-0 flex-col gap-1.5 ${wide ? 'basis-full' : METRIC_CARD_FLEX_CLASS}`}
    >
      <h3 className={MONO_LABEL_CLASS}>{label}</h3>
      {children}
      {caption && <p className={CAPTION_CLASS}>{caption}</p>}
    </article>
  );
}

function ValueCard({
  label,
  testId,
  value,
  unit,
  change,
  trend,
  tone,
  caption,
}: {
  label: string;
  testId: string;
  /** Already formatted for display. */
  value: string;
  unit?: string;
  /** Already formatted signed change, or null for none. */
  change?: string | null;
  trend: readonly (number | null)[];
  tone: Tone;
  caption: string;
}): ReactElement {
  return (
    <CardFrame label={label} caption={caption} testId={testId}>
      <div className="flex items-end justify-between gap-2">
        <p className="shrink-0 text-[30px] font-bold leading-none tracking-[-0.02em] text-[#1b2540]">
          <span data-testid={`${testId}-value`}>{value}</span>
          {unit && (
            <span className="ml-1 text-sm font-medium tracking-normal text-[#4b5563]">
              {unit}
            </span>
          )}
          {change && (
            <span
              data-testid={`${testId}-change`}
              className={`ml-2 text-sm font-semibold tracking-normal ${
                change.startsWith('-') ? 'text-[#b91c1c]' : 'text-[#16a34a]'
              }`}
            >
              {change}
              <span className="sr-only"> since 7 days earlier</span>
            </span>
          )}
        </p>
        <TrendLine values={trend} tone={tone} />
      </div>
    </CardFrame>
  );
}

function FitnessCards({
  section,
  today,
  cards,
}: {
  section: AthletePanelSection<PlanMyPeakAthleteTrainingLoad>;
  today: string;
  cards: typeof FITNESS_CARDS;
}): ReactElement {
  if (section.status === 'loading') {
    return (
      <>
        {cards.map((card) => (
          <CardFrame
            key={card.key}
            label={card.label}
            testId={`card-${card.key}`}
          >
            <p className={QUIET_CLASS}>Loading…</p>
          </CardFrame>
        ))}
      </>
    );
  }

  if (section.status === 'not_served') {
    return (
      <CardFrame
        label="Fitness, fatigue and form"
        testId="card-fitness-not-served"
        wide
      >
        <p className={QUIET_CLASS}>{ATHLETE_PANEL_STRINGS.NOT_SERVED}</p>
      </CardFrame>
    );
  }

  if (section.status === 'error') {
    return (
      <CardFrame
        label="Fitness, fatigue and form"
        testId="card-fitness-error"
        wide
      >
        <p role="alert" className={ERROR_CLASS}>
          Could not load fitness. Try again in a moment.
        </p>
        <div>
          <button
            type="button"
            onClick={section.retry}
            className={RETRY_BUTTON_CLASS}
          >
            Retry training load
          </button>
        </div>
      </CardFrame>
    );
  }

  if (!section.data.available) {
    return (
      <>
        {cards.map((card) => (
          <CardFrame
            key={card.key}
            label={card.label}
            testId={`card-${card.key}`}
            caption="There is no completed week of fitness history to start from yet."
          >
            <p className="text-lg font-semibold text-[#4b5563]">
              Fitness unavailable
            </p>
          </CardFrame>
        ))}
      </>
    );
  }

  const summary = fitnessSummary(section.data.days, today);
  const point = summary.today;
  return (
    <>
      {cards.map((card) => {
        const base =
          card.caption ??
          (point
            ? FORM_ZONE_LABEL[formZone(point.tsb)]
            : 'No fitness recorded yet');
        const change =
          card.key === 'tsb' ? null : fitnessChange(summary, card.key);
        return (
          <ValueCard
            key={card.key}
            label={card.label}
            testId={`card-${card.key}`}
            value={formatWhole(point?.[card.key])}
            change={change === null ? null : formatSignedWhole(change)}
            trend={summary.recent.map((day) => day[card.key])}
            tone={card.tone}
            caption={point?.warmUp ? `Still calibrating · ${base}` : base}
          />
        );
      })}
    </>
  );
}

/**
 * Resting heart rate over the last 7 days. Left out, not shown empty, when
 * nothing was recorded in 28 days; a failed read leaves it out too, because
 * many athletes record none and an error card would be noise.
 */
function RestingHeartRateCard({
  section,
  today,
}: {
  section: AthletePanelSection<PlanMyPeakAthleteWellness>;
  today: string;
}): ReactElement | null {
  if (section.status !== 'ready') {
    return null;
  }
  const summary = restingHeartRateSummary(section.data.days, today);
  if (!summary) {
    return null;
  }

  const caption = [
    summary.todayBpm === null
      ? null
      : `today ${formatWhole(summary.todayBpm)} bpm`,
    summary.todaySleepHours === null
      ? null
      : `sleep ${formatSleep(summary.todaySleepHours)}`,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  return (
    <ValueCard
      label={RESTING_HR_LABEL}
      testId="card-resting-hr"
      value={formatWhole(summary.averageBpm)}
      unit={summary.averageBpm === null ? undefined : 'bpm'}
      trend={summary.trend}
      tone="restingHr"
      caption={caption || 'Nothing recorded today'}
    />
  );
}

/** The athlete's training state: fitness, fatigue, form and resting HR. */
export function MetricCards({
  trainingLoad,
  wellness,
  today,
  show,
}: {
  trainingLoad: AthletePanelSection<PlanMyPeakAthleteTrainingLoad>;
  wellness: AthletePanelSection<PlanMyPeakAthleteWellness>;
  today: string;
  /** The coach's choice of cards. */
  show: Pick<
    AthletePanelSectionVisibility,
    'fitness' | 'fatigue' | 'form' | 'restingHr'
  >;
}): ReactElement | null {
  const cards = FITNESS_CARDS.filter((card) => show[card.section]);
  if (cards.length === 0 && !show.restingHr) {
    return null;
  }
  return (
    <section
      aria-label="Training state"
      className="@container mt-3 flex flex-wrap gap-3"
    >
      {cards.length > 0 && (
        <FitnessCards section={trainingLoad} today={today} cards={cards} />
      )}
      {show.restingHr && (
        <RestingHeartRateCard section={wellness} today={today} />
      )}
    </section>
  );
}
