import { useState, type ReactElement, type ReactNode } from 'react';

import {
  useAthletePanel,
  type AthletePanelState,
} from '@/hooks/useAthletePanel';
import { useActivityPanel } from '@/hooks/useActivityPanel';
import { useAthletePanelSections } from '@/hooks/useAthletePanelSections';
import { usePlanMyPeakAppUrl } from '@/hooks/usePlanMyPeakAppUrl';
import { useTabWorkoutView } from '@/hooks/useTabWorkoutView';
import { PlanMyPeakEnvironmentIndicator } from '@/popup/components/PlanMyPeakEnvironmentIndicator';
import {
  effectiveAthletePanelSections,
  isActivityViewSection,
  type AthletePanelSectionKey,
} from '@/utils/athletePanelSections';
import { ATHLETE_LOOKUP_OVERRIDE_AVAILABLE } from '@/utils/constants';
import { ATHLETE_PANEL_STRINGS } from '@/utils/uiStrings';
import { ActivityView } from '@/sidepanel/ActivityView';
import { MetricCards } from '@/sidepanel/MetricCards';
import {
  DailyPeaksCard,
  FatigueResistanceCard,
  PowerCurveCard,
  PowerLevelsCard,
  RangePeaksCard,
} from '@/sidepanel/PowerCards';
import { ThisWeekCard } from '@/sidepanel/ThisWeekCard';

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
        <Notice title="Athlete not found in PlanMyPeak">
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
  // What the coach chose to see; a hidden section is not requested either.
  const sections = useAthletePanelSections();
  const show = effectiveAthletePanelSections(sections.visibility);
  // The activity sections belong to the activity view, not to this one.
  const nothingShown =
    sections.isLoaded &&
    !(Object.keys(show) as AthletePanelSectionKey[]).some(
      (key) => show[key] && !isActivityViewSection(key)
    );
  const { state, tabAthlete, environment, hostLabel, refresh } =
    useAthletePanel(tabId, {
      trainingLoad:
        sections.isLoaded && (show.fitness || show.fatigue || show.form),
      week: sections.isLoaded && show.thisWeek,
      wellness: sections.isLoaded && show.restingHr,
      loadCheck: sections.isLoaded && show.loadCheck,
      // One read feeds both peak sections, and one both model sections.
      peakPower: sections.isLoaded && (show.rangePeaks || show.dailyPeaks),
      powerModel: sections.isLoaded && (show.powerLevels || show.powerCurve),
      fatigueResistance: sections.isLoaded && show.fatigueResistance,
    });
  const appUrl = usePlanMyPeakAppUrl(environment);

  // The workout open on the calendar, when it belongs to the athlete the
  // panel resolved. A workout of any other athlete is ignored, and closing
  // the dialog in TrainingPeaks brings the athlete view back by itself.
  const tabWorkout = useTabWorkoutView(tabId);
  const [dismissedWorkoutId, setDismissedWorkoutId] = useState<string | null>(
    null
  );
  const openWorkoutId =
    state.kind === 'athlete' &&
    tabWorkout !== null &&
    tabWorkout.tpAthleteId === tabAthlete?.tpAthleteId &&
    tabWorkout.tpWorkoutId !== dismissedWorkoutId
      ? tabWorkout.tpWorkoutId
      : null;
  // "Back to athlete" holds only while that same workout stays open: closing
  // it, or moving to another one, ends it.
  if (
    dismissedWorkoutId !== null &&
    tabWorkout?.tpWorkoutId !== dismissedWorkoutId
  ) {
    setDismissedWorkoutId(null);
  }

  const activity = useActivityPanel(
    state.kind === 'athlete' && tabAthlete !== null && openWorkoutId !== null
      ? {
          environment,
          tpEnvironment: tabAthlete.tpEnvironment,
          tpAthleteId: tabAthlete.tpAthleteId,
          athleteId: state.athlete.athleteId,
          tpWorkoutId: openWorkoutId,
        }
      : null,
    {
      efforts: sections.isLoaded && show.similarEfforts,
      comparison: sections.isLoaded && show.activityComparison,
    }
  );

  return (
    <main className="mx-auto min-h-screen max-w-[960px] bg-white p-3 text-[#1b2540] sm:p-4">
      <PlanMyPeakEnvironmentIndicator
        environment={environment}
        hostLabel={hostLabel}
      />

      <StateNotice state={state} />

      {state.kind === 'athlete' && (
        <div>
          <header className="flex items-start justify-between gap-2 border-b border-[#e5e7eb] pb-3">
            <div className="min-w-0">
              <h1 className="break-words text-xl font-semibold leading-7 text-gray-900">
                {state.athlete.displayName}
              </h1>
              {tabAthlete?.tpEnvironment === 'sandbox' && (
                <span
                  data-testid="tp-sandbox"
                  className="mt-1 inline-flex items-center rounded-full border border-[#d1d5db] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4b5563]"
                >
                  TrainingPeaks sandbox
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={refresh}
              aria-label="Refresh"
              title="Refresh"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <svg
                viewBox="0 0 20 20"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3h-3" />
              </svg>
              Refresh
            </button>
          </header>

          {ATHLETE_LOOKUP_OVERRIDE_AVAILABLE &&
            state.athlete.source === 'override' && (
              <p className="mt-1 text-xs font-medium text-amber-700">
                Development lookup mock
              </p>
            )}

          {openWorkoutId !== null && (
            <ActivityView
              // A new workout starts from a fresh view: nothing chosen in the
              // previous one (a group of repeats) carries over.
              key={openWorkoutId}
              activity={activity}
              show={sections.isLoaded ? show : null}
              onBack={() => setDismissedWorkoutId(openWorkoutId)}
            />
          )}

          {openWorkoutId === null && sections.isLoaded && (
            <MetricCards
              trainingLoad={state.trainingLoad}
              wellness={state.wellness}
              today={state.today}
              show={show}
            />
          )}

          {openWorkoutId === null && sections.isLoaded && show.thisWeek && (
            <ThisWeekCard
              section={state.week}
              loadCheck={show.loadCheck ? state.loadCheck : null}
            />
          )}

          {openWorkoutId === null && sections.isLoaded && show.rangePeaks && (
            <RangePeaksCard section={state.peakPower} />
          )}
          {openWorkoutId === null && sections.isLoaded && show.dailyPeaks && (
            <DailyPeaksCard section={state.peakPower} />
          )}
          {openWorkoutId === null && sections.isLoaded && show.powerLevels && (
            <PowerLevelsCard section={state.powerModel} />
          )}
          {openWorkoutId === null && sections.isLoaded && show.powerCurve && (
            <PowerCurveCard section={state.powerModel} />
          )}
          {openWorkoutId === null &&
            sections.isLoaded &&
            show.fatigueResistance && (
              <FatigueResistanceCard section={state.fatigueResistance} />
            )}

          {openWorkoutId === null && nothingShown && (
            <p className="mt-3 text-xs text-[#4b5563]">
              {ATHLETE_PANEL_STRINGS.ALL_SECTIONS_HIDDEN}
            </p>
          )}

          {appUrl && (
            <a
              href={`${appUrl}/athletes/${encodeURIComponent(state.athlete.athleteId)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block text-sm font-medium text-[#2563eb] underline"
            >
              Open in PlanMyPeak
            </a>
          )}
        </div>
      )}
    </main>
  );
}
