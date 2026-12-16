import type { ReactElement, ReactNode } from 'react';

import { useAthleteLookupOverride } from '@/hooks/useAthleteLookupOverride';
import {
  useAthletePanel,
  type AthletePanelSection,
  type AthletePanelState,
} from '@/hooks/useAthletePanel';
import { usePlanMyPeakAppUrl } from '@/hooks/usePlanMyPeakAppUrl';
import { PlanMyPeakEnvironmentIndicator } from '@/popup/components/PlanMyPeakEnvironmentIndicator';
import type {
  PlanMyPeakAthleteTrainingLoad,
  PlanMyPeakAthleteWeek,
} from '@/schemas/planMyPeakAthlete.schema';
import { ATHLETE_LOOKUP_OVERRIDE_AVAILABLE } from '@/utils/constants';
import { LookupOverrideField } from '@/sidepanel/LookupOverrideField';
import {
  formatCalendarDate,
  formatDuration,
  formatWhole,
} from '@/sidepanel/format';

interface AthletePanelProps {
  /** The tab this panel belongs to, from the panel page's `?tabId=`. */
  tabId: number | null;
}

function Notice({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}): ReactElement {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      {children && <div className="mt-1 text-xs text-gray-600">{children}</div>}
    </div>
  );
}

function RetryButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-2 rounded border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-800 hover:bg-gray-50"
    >
      {label}
    </button>
  );
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}): ReactElement {
  return (
    <section className="mt-3 rounded-lg border border-gray-200 bg-white p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {title}
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Metric({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId: string;
}): ReactElement {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd
        data-testid={testId}
        className="text-lg font-semibold tabular-nums text-gray-900"
      >
        {value}
      </dd>
    </div>
  );
}

function SectionBody<T>({
  section,
  retryLabel,
  children,
}: {
  section: AthletePanelSection<T>;
  retryLabel: string;
  children: (data: T) => ReactElement;
}): ReactElement {
  if (section.status === 'loading') {
    return <p className="text-xs text-gray-500">Loading…</p>;
  }
  if (section.status === 'error') {
    return (
      <div>
        <p className="text-xs text-red-700">This could not be loaded.</p>
        <RetryButton label={retryLabel} onClick={section.retry} />
      </div>
    );
  }
  return children(section.data);
}

function TrainingLoad({
  data,
}: {
  data: PlanMyPeakAthleteTrainingLoad;
}): ReactElement {
  if (!data.available) {
    return (
      <p className="text-xs text-gray-600">
        Training load is not available yet for this athlete.
      </p>
    );
  }

  return (
    <div>
      <dl className="grid grid-cols-3 gap-2">
        <Metric label="CTL" value={formatWhole(data.ctl)} testId="load-ctl" />
        <Metric label="ATL" value={formatWhole(data.atl)} testId="load-atl" />
        <Metric label="TSB" value={formatWhole(data.tsb)} testId="load-tsb" />
      </dl>
      <p className="mt-2 text-xs text-gray-500">
        As of {formatCalendarDate(data.date)}
      </p>
      {data.warmUp && (
        <p className="mt-1 text-xs text-amber-700">
          These values are not yet stable: the series is still settling.
        </p>
      )}
    </div>
  );
}

function Week({ data }: { data: PlanMyPeakAthleteWeek }): ReactElement {
  return (
    <dl className="grid grid-cols-3 gap-2">
      <Metric
        label="TSS done / planned"
        value={`${formatWhole(data.completedTss)} / ${formatWhole(data.plannedTss)}`}
        testId="week-tss"
      />
      <Metric
        label="Duration"
        value={formatDuration(data.durationSeconds)}
        testId="week-duration"
      />
      <Metric
        label="Activities"
        value={formatWhole(data.activityCount)}
        testId="week-activities"
      />
    </dl>
  );
}

function StateNotice({
  state,
}: {
  state: AthletePanelState;
}): ReactElement | null {
  switch (state.kind) {
    case 'loading':
    case 'resolving':
      return <p className="p-4 text-xs text-gray-500">Loading…</p>;
    case 'sign_in':
      return state.reason === 'connection_off' ? (
        <Notice title="PlanMyPeak connection is turned off">
          Turn it on in the extension's Settings to see athlete data here.
        </Notice>
      ) : (
        <Notice title="Sign in to PlanMyPeak">
          Open the extension and connect your PlanMyPeak account to see athlete
          data here.
        </Notice>
      );
    case 'mismatch':
      return (
        <Notice title="Accounts do not match">
          The TrainingPeaks account in this browser is not the one linked to the
          signed-in PlanMyPeak coach, so no athlete data is shown. Open the
          extension for details.
        </Notice>
      );
    case 'no_athlete':
      return (
        <Notice title="Open an athlete's calendar">
          The PlanMyPeak summary appears here while an athlete's calendar is
          open in TrainingPeaks.
        </Notice>
      );
    case 'not_linked':
      return (
        <Notice title="This athlete is not linked in PlanMyPeak">
          PlanMyPeak does not know this TrainingPeaks athlete for the signed-in
          coach.
        </Notice>
      );
    case 'unsupported':
      return (
        <Notice title="Not supported for this TrainingPeaks environment">
          Athletes of the TrainingPeaks sandbox cannot be looked up in
          production PlanMyPeak.
        </Notice>
      );
    case 'unavailable':
      return (
        <Notice title="PlanMyPeak could not be reached">
          The athlete could not be looked up, so no data is shown.
          <div>
            <RetryButton label="Try again" onClick={state.retry} />
          </div>
        </Notice>
      );
    case 'athlete':
      return null;
  }
}

/**
 * Read-only PlanMyPeak summary of the athlete shown in a TrainingPeaks tab.
 *
 * Renders athlete data only in the `athlete` state; every other state is an
 * explanation with no data.
 */
export function AthletePanel({ tabId }: AthletePanelProps): ReactElement {
  const {
    state,
    tabAthlete,
    environment,
    hostLabel,
    refresh,
    setTypedAthleteId,
  } = useAthletePanel(tabId);
  const override = useAthleteLookupOverride(tabAthlete, environment);
  const appUrl = usePlanMyPeakAppUrl(environment);

  const showOverrideField =
    override.offered &&
    (tabAthlete !== null
      ? state.kind === 'not_linked' || state.kind === 'unavailable'
      : state.kind === 'no_athlete');
  // With a TrainingPeaks athlete in the tab the id is saved for that athlete;
  // with none it is only shown, and kept in memory.
  const saveTypedId = async (athleteId: string): Promise<void> => {
    if (tabAthlete !== null) {
      await override.save(athleteId);
    } else {
      setTypedAthleteId(athleteId);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 p-3 text-gray-900">
      <PlanMyPeakEnvironmentIndicator
        environment={environment}
        hostLabel={hostLabel}
      />

      <StateNotice state={state} />
      {ATHLETE_LOOKUP_OVERRIDE_AVAILABLE && showOverrideField && (
        <LookupOverrideField onSave={saveTypedId} />
      )}

      {state.kind === 'athlete' && (
        <div>
          <header className="flex items-start justify-between gap-2">
            <h1 className="text-base font-semibold text-gray-900">
              {state.athlete.displayName}
            </h1>
            <button
              type="button"
              onClick={refresh}
              className="rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Refresh
            </button>
          </header>

          {ATHLETE_LOOKUP_OVERRIDE_AVAILABLE &&
            state.athlete.source === 'override' &&
            override.offered && (
              <button
                type="button"
                onClick={() => void saveTypedId('').catch(() => undefined)}
                className="mt-1 text-xs font-medium text-amber-700 underline"
              >
                Clear override
              </button>
            )}

          <SectionCard title="Training load">
            <SectionBody
              section={state.trainingLoad}
              retryLabel="Retry training load"
            >
              {(data) => <TrainingLoad data={data} />}
            </SectionBody>
          </SectionCard>

          <SectionCard title="This week">
            <SectionBody section={state.week} retryLabel="Retry this week">
              {(data) => <Week data={data} />}
            </SectionBody>
          </SectionCard>

          {appUrl && (
            <a
              href={`${appUrl}/athletes/${encodeURIComponent(state.athlete.athleteId)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block text-sm font-medium text-blue-700 underline"
            >
              Open in PlanMyPeak
            </a>
          )}
        </div>
      )}
    </main>
  );
}
