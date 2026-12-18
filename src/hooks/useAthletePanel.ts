/**
 * State of the athlete side panel for one TrainingPeaks tab.
 *
 * ```
 *          ┌─ no PlanMyPeak session / connection off ─▶ sign_in
 * tab URL ─┼─ confirmed account mismatch ─────────────▶ mismatch
 *          ├─ no athlete in the URL ──────────────────▶ no_athlete
 *          └─ athlete id ── lookup ─┬─ not found ─────▶ not_linked
 *                                   ├─ refused ───────▶ unsupported
 *                                   ├─ failed ────────▶ unavailable (retry)
 *                                   └─ resolved ──────▶ athlete + sections
 * ```
 *
 * Rules:
 *
 * - **Fail closed.** Athlete data is requested only for a resolved athlete,
 *   and "resolved" is only ever a successful lookup answer.
 * - **Data is addressed by athlete.** Every query key carries the athlete it
 *   belongs to and no previous data is kept as a placeholder, so an answer
 *   that arrives late for a previous athlete cannot render under the current
 *   one.
 * - **No retry loop.** A failed read is retried only when the coach asks, so
 *   the panel cannot hammer a rejected session while the coach moves between
 *   athletes.
 * - **Nothing is persisted.** Results live in the panel's QueryClient only.
 * - **Read-only.** Every message sent here is a read.
 */

import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useConnectionSettings } from '@/hooks/useConnectionSettings';
import { useMyPeakAuth } from '@/hooks/useMyPeakAuth';
import { usePlanMyPeakAccountMatch } from '@/hooks/usePlanMyPeakAccountMatch';
import { usePlanMyPeakEnvironment } from '@/hooks/usePlanMyPeakEnvironment';
import { useTabAthlete } from '@/hooks/useTabAthlete';
import type {
  PlanMyPeakAthleteResolution,
  PlanMyPeakAthleteFatigueResistance,
  PlanMyPeakAthleteLoadCheck,
  PlanMyPeakAthletePeakPower,
  PlanMyPeakAthletePowerModel,
  PlanMyPeakAthleteProfile,
  PlanMyPeakAthleteTrainingLoad,
  PlanMyPeakAthleteWeeks,
  PlanMyPeakAthleteWellness,
} from '@/schemas/planMyPeakAthlete.schema';
import type {
  GetPlanMyPeakAthleteFatigueResistanceMessage,
  GetPlanMyPeakAthleteLoadCheckMessage,
  GetPlanMyPeakAthletePeakPowerMessage,
  GetPlanMyPeakAthletePowerModelMessage,
  GetPlanMyPeakAthleteProfileMessage,
  GetPlanMyPeakAthleteTrainingLoadMessage,
  GetPlanMyPeakAthleteWellnessMessage,
  GetPlanMyPeakAthleteWeekMessage,
  ResolvePlanMyPeakAthleteMessage,
} from '@/types';
import type { ApiResponse } from '@/types/api.types';
import { accountMatchBlocksImport } from '@/utils/accountMatch';
import { localToday } from '@/utils/athletePanelModel';
import { POWER_ANALYSIS_DAYS, trailingRange } from '@/utils/athletePowerModel';
import {
  ATHLETE_PANEL_NOT_SERVED_CODE as NOT_SERVED_CODE,
  type PlanMyPeakEnvironment,
} from '@/utils/constants';
import { isPlanMyPeakAuthErrorCode } from '@/utils/planMyPeakAuthErrors';
import type { TabAthlete } from '@/utils/trainingPeaksTabAthlete';

import {
  ATHLETE_PANEL_QUERY_KEY,
  PANEL_STALE_MS,
} from '@/hooks/athletePanelQueryKeys';

export { ATHLETE_PANEL_QUERY_KEY, PANEL_STALE_MS };

/**
 * The power reads are trusted for longer: PlanMyPeak works each one out from
 * months or years of rides, and the answer changes only when a ride syncs.
 * Refresh still re-reads them at once.
 */
const POWER_STALE_MS = 15 * 60 * 1000;

export type AthletePanelSection<T> =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  /** PlanMyPeak does not serve this read for a person's own data yet. */
  | { status: 'not_served' }
  | { status: 'ready'; data: T };

export interface ResolvedPanelAthlete {
  athleteId: string;
  displayName: string;
}

export type AthletePanelState =
  | { kind: 'loading' }
  | { kind: 'sign_in'; reason: 'signed_out' | 'connection_off' }
  | { kind: 'mismatch' }
  | { kind: 'no_athlete' }
  | { kind: 'resolving' }
  | { kind: 'not_linked' }
  | { kind: 'unsupported' }
  | { kind: 'unavailable'; retry: () => void }
  | {
      kind: 'athlete';
      athlete: ResolvedPanelAthlete;
      /** Today's calendar date where the athlete lives. */
      today: string;
      trainingLoad: AthletePanelSection<PlanMyPeakAthleteTrainingLoad>;
      week: AthletePanelSection<PlanMyPeakAthleteWeeks>;
      wellness: AthletePanelSection<PlanMyPeakAthleteWellness>;
      loadCheck: AthletePanelSection<PlanMyPeakAthleteLoadCheck>;
      /** Peak power over the last 90 days of the athlete's calendar. */
      peakPower: AthletePanelSection<PlanMyPeakAthletePeakPower>;
      /** The power-duration model of the same 90 days, with its levels. */
      powerModel: AthletePanelSection<PlanMyPeakAthletePowerModel>;
      fatigueResistance: AthletePanelSection<PlanMyPeakAthleteFatigueResistance>;
    };

export interface UseAthletePanelResult {
  state: AthletePanelState;
  /** The TrainingPeaks athlete in the tab URL, resolved or not. */
  tabAthlete: TabAthlete | null;
  environment: PlanMyPeakEnvironment;
  hostLabel: string;
  /** Re-read everything shown for the current athlete; settles once done. */
  refresh: () => Promise<void>;
}

export class PanelReadError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined
  ) {
    super(message);
    this.name = 'PanelReadError';
  }
}

export async function panelRead<M, T>(message: M): Promise<T> {
  const response = await chrome.runtime.sendMessage<M, ApiResponse<T>>(message);
  if (response?.success) {
    return response.data;
  }
  throw new PanelReadError(
    response?.error?.message ?? 'PlanMyPeak could not be reached',
    response?.error?.code
  );
}

function isSessionError(error: unknown): boolean {
  return (
    error instanceof PanelReadError && isPlanMyPeakAuthErrorCode(error.code)
  );
}

/** The background's answer for an own read PlanMyPeak does not serve yet. */
export function isNotServedError(error: unknown): boolean {
  return error instanceof PanelReadError && error.code === NOT_SERVED_CODE;
}

export function section<T>(query: {
  data: T | undefined;
  error?: unknown;
  isError: boolean;
  refetch: () => unknown;
}): AthletePanelSection<T> {
  if (query.data !== undefined && !query.isError) {
    return { status: 'ready', data: query.data };
  }
  if (query.isError) {
    return isNotServedError(query.error)
      ? { status: 'not_served' }
      : { status: 'error', retry: () => void query.refetch() };
  }
  return { status: 'loading' };
}

/** Which reads the panel needs; a section nobody sees is not requested. */
export interface AthletePanelReads {
  trainingLoad: boolean;
  week: boolean;
  wellness: boolean;
  loadCheck: boolean;
  peakPower: boolean;
  powerModel: boolean;
  fatigueResistance: boolean;
}

const ALL_READS: AthletePanelReads = {
  trainingLoad: true,
  week: true,
  wellness: true,
  loadCheck: true,
  peakPower: true,
  powerModel: true,
  fatigueResistance: true,
};

export function useAthletePanel(
  tabId: number | null,
  reads: AthletePanelReads = ALL_READS
): UseAthletePanelResult {
  const queryClient = useQueryClient();
  const auth = useMyPeakAuth();
  const connection = useConnectionSettings();
  const accountMatch = usePlanMyPeakAccountMatch();
  const {
    environment,
    hostLabel,
    isLoading: isEnvironmentLoading,
  } = usePlanMyPeakEnvironment();
  // An athlete session shows only its own data, so only beside its own
  // TrainingPeaks calendar.
  const { athlete: tabAthlete, isLoading: isTabLoading } = useTabAthlete(
    tabId,
    { athleteSession: !auth.isAuthenticated && auth.isNotCoachAccount === true }
  );

  const isSettling =
    auth.isLoading || connection.isLoading || isEnvironmentLoading;
  const gate: AthletePanelState | null = isSettling
    ? { kind: 'loading' }
    : !connection.isPlanMyPeakEnabled
      ? { kind: 'sign_in', reason: 'connection_off' }
      : !auth.isAuthenticated && auth.isNotCoachAccount === null
        ? { kind: 'loading' }
        : !auth.isAuthenticated && auth.isNotCoachAccount !== true
          ? { kind: 'sign_in', reason: 'signed_out' }
          : accountMatchBlocksImport(accountMatch.status)
            ? { kind: 'mismatch' }
            : isTabLoading
              ? { kind: 'loading' }
              : tabAthlete === null
                ? { kind: 'no_athlete' }
                : null;

  const tpAthleteId = tabAthlete?.tpAthleteId ?? null;
  const tpEnvironment = tabAthlete?.tpEnvironment ?? null;
  const selfAthlete =
    tabAthlete?.source === 'self' ? tabAthlete.planMyPeakAthlete : null;
  const lookupKey = [
    ATHLETE_PANEL_QUERY_KEY,
    environment,
    tpEnvironment,
    tpAthleteId,
  ] as const;

  const lookup = useQuery<PlanMyPeakAthleteResolution, Error>({
    queryKey: lookupKey,
    queryFn: () =>
      panelRead<ResolvePlanMyPeakAthleteMessage, PlanMyPeakAthleteResolution>({
        type: 'RESOLVE_PLANMYPEAK_ATHLETE',
        tpAthleteId: tpAthleteId as string,
        tpEnvironment: tpEnvironment as NonNullable<typeof tpEnvironment>,
      }),
    enabled:
      gate === null &&
      selfAthlete === null &&
      tpAthleteId !== null &&
      tpEnvironment !== null,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  // An athlete's own calendar was resolved by its confirmation; every other
  // tab by the lookup. Only a successful answer resolves anything.
  const resolution: PlanMyPeakAthleteResolution | undefined = selfAthlete
    ? { status: 'resolved', ...selfAthlete }
    : lookup.data;
  const resolutionFailed = selfAthlete === null && lookup.isError;
  const resolved =
    gate === null && !resolutionFailed && resolution?.status === 'resolved'
      ? resolution
      : null;
  const athleteId = resolved?.athleteId ?? null;

  const trainingLoad = useQuery<PlanMyPeakAthleteTrainingLoad, Error>({
    queryKey: [...lookupKey, athleteId, 'load'],
    queryFn: () =>
      panelRead<
        GetPlanMyPeakAthleteTrainingLoadMessage,
        PlanMyPeakAthleteTrainingLoad
      >({
        type: 'GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD',
        athleteId: athleteId as string,
      }),
    enabled: athleteId !== null && reads.trainingLoad,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  const week = useQuery<PlanMyPeakAthleteWeeks, Error>({
    queryKey: [...lookupKey, athleteId, 'week'],
    queryFn: () =>
      panelRead<GetPlanMyPeakAthleteWeekMessage, PlanMyPeakAthleteWeeks>({
        type: 'GET_PLANMYPEAK_ATHLETE_WEEK',
        athleteId: athleteId as string,
      }),
    enabled: athleteId !== null && reads.week,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  // The athlete's own record: their time zone (which day is "today" for
  // them) and, for an overridden athlete, their name. A failure costs only
  // those two refinements, so it is never surfaced as an error.
  const profile = useQuery<PlanMyPeakAthleteProfile, Error>({
    queryKey: [...lookupKey, athleteId, 'profile'],
    queryFn: () =>
      panelRead<GetPlanMyPeakAthleteProfileMessage, PlanMyPeakAthleteProfile>({
        type: 'GET_PLANMYPEAK_ATHLETE_PROFILE',
        athleteId: athleteId as string,
      }),
    enabled: athleteId !== null,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  const wellness = useQuery<PlanMyPeakAthleteWellness, Error>({
    queryKey: [...lookupKey, athleteId, 'wellness'],
    queryFn: () =>
      panelRead<GetPlanMyPeakAthleteWellnessMessage, PlanMyPeakAthleteWellness>(
        {
          type: 'GET_PLANMYPEAK_ATHLETE_WELLNESS',
          athleteId: athleteId as string,
        }
      ),
    enabled: athleteId !== null && reads.wellness,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  // Asked for the week PlanMyPeak itself calls current, so it waits for the
  // weekly read instead of guessing the week from the clock.
  const currentIsoWeek = week.data?.weeks[week.data.weeks.length - 1]?.isoWeek;
  const loadCheck = useQuery<PlanMyPeakAthleteLoadCheck, Error>({
    queryKey: [...lookupKey, athleteId, 'loadCheck', currentIsoWeek ?? null],
    queryFn: () =>
      panelRead<
        GetPlanMyPeakAthleteLoadCheckMessage,
        PlanMyPeakAthleteLoadCheck
      >({
        type: 'GET_PLANMYPEAK_ATHLETE_LOAD_CHECK',
        athleteId: athleteId as string,
        isoWeek: currentIsoWeek as string,
      }),
    enabled:
      athleteId !== null && currentIsoWeek !== undefined && reads.loadCheck,
    retry: false,
    staleTime: PANEL_STALE_MS,
    refetchOnMount: true,
  });

  const [now, setNow] = useState(() => new Date());
  const today = localToday(now, profile.data?.timeZone ?? null);

  // The power sections cover the 90 days ending on the athlete's own today.
  // They wait until the athlete's time zone is known, or known to be
  // unavailable, so a heavy read is not sent for one day and again for the
  // next. The range is part of each key, so a new day is a new read.
  const powerRange = trailingRange(today, POWER_ANALYSIS_DAYS);
  const powerReady =
    athleteId !== null && (profile.data !== undefined || profile.isError);
  const powerKey = [powerRange.start, powerRange.end] as const;

  const peakPower = useQuery<PlanMyPeakAthletePeakPower, Error>({
    queryKey: [...lookupKey, athleteId, 'peakPower', ...powerKey],
    queryFn: () =>
      panelRead<
        GetPlanMyPeakAthletePeakPowerMessage,
        PlanMyPeakAthletePeakPower
      >({
        type: 'GET_PLANMYPEAK_ATHLETE_PEAK_POWER',
        athleteId: athleteId as string,
        ...powerRange,
        today,
      }),
    enabled: powerReady && reads.peakPower,
    retry: false,
    staleTime: POWER_STALE_MS,
    refetchOnMount: true,
  });

  const powerModel = useQuery<PlanMyPeakAthletePowerModel, Error>({
    queryKey: [...lookupKey, athleteId, 'powerModel', ...powerKey],
    queryFn: () =>
      panelRead<
        GetPlanMyPeakAthletePowerModelMessage,
        PlanMyPeakAthletePowerModel
      >({
        type: 'GET_PLANMYPEAK_ATHLETE_POWER_MODEL',
        athleteId: athleteId as string,
        ...powerRange,
      }),
    enabled: powerReady && reads.powerModel,
    retry: false,
    staleTime: POWER_STALE_MS,
    refetchOnMount: true,
  });

  const fatigueResistance = useQuery<PlanMyPeakAthleteFatigueResistance, Error>(
    {
      queryKey: [...lookupKey, athleteId, 'fatigueResistance', ...powerKey],
      queryFn: () =>
        panelRead<
          GetPlanMyPeakAthleteFatigueResistanceMessage,
          PlanMyPeakAthleteFatigueResistance
        >({
          type: 'GET_PLANMYPEAK_ATHLETE_FATIGUE_RESISTANCE',
          athleteId: athleteId as string,
          ...powerRange,
        }),
      enabled: powerReady && reads.fatigueResistance,
      retry: false,
      staleTime: POWER_STALE_MS,
      refetchOnMount: true,
    }
  );

  const sections = {
    today,
    trainingLoad: section(trainingLoad),
    week: section(week),
    wellness: section(wellness),
    loadCheck: section(loadCheck),
    peakPower: section(peakPower),
    powerModel: section(powerModel),
    fatigueResistance: section(fatigueResistance),
  };

  const refresh = useCallback(async (): Promise<void> => {
    setNow(new Date());
    // Resolves once every shown query has been read again, failed or not:
    // a failed section says so itself.
    await queryClient.invalidateQueries({
      queryKey: [ATHLETE_PANEL_QUERY_KEY],
    });
  }, [queryClient]);

  const refetchLookup = lookup.refetch;
  const retryLookup = useCallback((): void => {
    void refetchLookup();
  }, [refetchLookup]);

  let state: AthletePanelState;
  if (gate !== null) {
    state = gate;
  } else if (resolutionFailed) {
    state = isSessionError(lookup.error)
      ? { kind: 'sign_in', reason: 'signed_out' }
      : { kind: 'unavailable', retry: retryLookup };
  } else if (resolution === undefined) {
    state = { kind: 'resolving' };
  } else if (resolution.status === 'not_linked') {
    state = { kind: 'not_linked' };
  } else if (resolution.status === 'unsupported') {
    state = { kind: 'unsupported' };
  } else {
    state = {
      kind: 'athlete',
      athlete: {
        athleteId: resolution.athleteId,
        displayName: resolution.displayName,
      },
      ...sections,
    };
  }

  return { state, tabAthlete, environment, hostLabel, refresh };
}
