/**
 * UI string constants
 *
 * Centralized strings for UI components to enable consistency and easier maintenance.
 * This also prepares the codebase for potential i18n/localization in the future.
 */

import { PLANMYPEAK_HOST_LABEL } from './constants';
import { SUPPORT_EMAIL } from './errorReport';

/**
 * Connection health summary status messages
 */
export const CONNECTION_HEALTH_MESSAGES = {
  ALL_AUTHENTICATED: 'All enabled connections authenticated',
  SOME_NOT_AUTHENTICATED: 'Some enabled connections are not authenticated',
  NONE_AUTHENTICATED: 'No enabled connections authenticated',
  /**
   * Rendered as its own control rather than appended to the count, so the
   * Settings it names is somewhere the reader can actually go. Kept as a
   * separate string for that reason - re-joining it to `authenticatedCount`
   * would turn the one actionable part of this summary back into prose.
   */
  MANAGE_SETTINGS_SUFFIX: 'Manage optional providers in Settings.',
  authenticatedCount: (authenticated: number, enabled: number): string =>
    `Authenticated ${authenticated}/${enabled} enabled connections.`,
} as const;

/**
 * Settings page strings
 */
export const SETTINGS_STRINGS = {
  TITLE: 'Settings',
  SUBTITLE: 'Manage provider connections',
  TRAINING_PEAKS_REQUIRED: 'TrainingPeaks (Required)',
  TRAINING_PEAKS_DESCRIPTION:
    'This connection is mandatory for loading workouts and training plans.',
  PLANMYPEAK_OPTIONAL: 'PlanMyPeak (Optional)',
  PLANMYPEAK_DESCRIPTION:
    'Enable if you want to export directly to PlanMyPeak.',
  INTERVALS_OPTIONAL: 'Intervals.icu (Optional)',
  INTERVALS_DESCRIPTION: 'Enable if you want Intervals.icu export options.',
  AUTO_AUTH_REFRESH_TITLE: 'Refresh sign-in automatically',
  AUTO_AUTH_REFRESH_DESCRIPTION:
    'When the popup opens and TrainingPeaks or PlanMyPeak is signed out, look for your session in a background tab. Nothing is brought to the front.',
  TELEMETRY_TITLE: 'Anonymous health reports',
  TELEMETRY_DESCRIPTION:
    'Tells us when sign-in, loading or uploads stop working, so breakages get fixed quickly. Sends outcome codes and counts only: never workouts, names, ids or account details.',
  CONNECTION_DISABLED:
    'Connection disabled. Enable to configure authentication.',
  ENABLED: 'Enabled',
  DISABLED: 'Disabled',
} as const;

/**
 * Auth status display strings
 */
export const AUTH_STATUS_STRINGS = {
  CHECKING: 'Checking...',
  AUTHENTICATED: 'Authenticated',
  NOT_AUTHENTICATED: 'Not Authenticated',
  CONNECTED: 'Connected',
  NOT_CONNECTED: 'Not Connected',
  VALIDATION_NEEDED: 'Validation Needed',
  ATHLETE_ACCOUNT: 'Signed in as an athlete',
  ERROR: 'Error',
  TOKEN_AGE_PREFIX: 'Token',
  API_KEY_CONFIGURED: 'API key configured',
  // Provider-specific
  TRAINING_PEAKS: {
    LABEL: 'TrainingPeaks',
    OPEN_TO_CAPTURE: 'Open TrainingPeaks to capture a token',
    REQUIRED_PREFIX: 'Required connection. ',
  },
  PLANMYPEAK: {
    LABEL: 'PlanMyPeak',
    OPEN_TO_SIGN_IN: `Open ${PLANMYPEAK_HOST_LABEL} and sign in`,
    openToSignIn: (hostLabel: string): string =>
      `Open ${hostLabel} and sign in`,
    SUPABASE_SUFFIX: '(Supabase)',
  },
  INTERVALS: {
    LABEL: 'Intervals.icu',
    ADD_API_KEY: 'Add your Intervals.icu API key below.',
  },
} as const;

/**
 * PlanMyPeak auth errors held in the auth store. `NOT_COACH` is matched by
 * the status row to explain that the signed-in account is an athlete.
 */
export const PLANMYPEAK_AUTH_ERRORS = {
  TOKEN_MISSING: 'PlanMyPeak authentication token missing',
  VALIDATION_FAILED: 'PlanMyPeak token present but validation failed',
  NOT_COACH: 'Signed-in PlanMyPeak account is not a coach account',
} as const;

/**
 * True when PlanMyPeak validated the session and it has no coach profile: a
 * correct sign-in (the status row is green) that cannot import.
 */
export function isPlanMyPeakAthleteSession(error: string | null): boolean {
  return error === PLANMYPEAK_AUTH_ERRORS.NOT_COACH;
}

/**
 * The error line of the PlanMyPeak status row. An athlete account is not an
 * error: the row shows it signed in, and a separate notice says what it
 * cannot do.
 */
export function planMyPeakRowError(error: string | null): string | null {
  return isPlanMyPeakAthleteSession(error) ? null : error;
}

/** The notice under the status row of an athlete account. */
export const PLANMYPEAK_ATHLETE_IMPORT_NOTICE =
  'The athlete panel works with this account. Importing workouts needs a coach account.';

/**
 * Subtitle for the PlanMyPeak status row when it is not authenticated.
 */
export function planMyPeakSignInHint(
  hostLabel: string,
  error: string | null
): string {
  if (error === PLANMYPEAK_AUTH_ERRORS.NOT_COACH) {
    return 'The athlete panel works with this account. Importing workouts needs a coach account';
  }
  return AUTH_STATUS_STRINGS.PLANMYPEAK.openToSignIn(hostLabel);
}

/**
 * Export dialog strings
 */
export const EXPORT_DIALOG_STRINGS = {
  NO_DESTINATIONS_ENABLED: 'No export destinations enabled',
  OPEN_SETTINGS_GUIDANCE:
    'Open Settings and enable PlanMyPeak and/or Intervals.icu',
} as const;

/**
 * Error boundary strings
 */
export const ERROR_BOUNDARY_STRINGS = {
  TITLE: 'Something went wrong',
  DEFAULT_MESSAGE: 'An unexpected error occurred.',
  TRY_AGAIN: 'Try again',
  SEND_REPORT: 'Copy report for email',
  REPORT_COPIED: `Report copied. Paste it into an email to ${SUPPORT_EMAIL}.`,
  REPORT_COPY_FAILED: `Could not copy the report. Please email ${SUPPORT_EMAIL}.`,
  PRIVACY_NOTICE: `The report contains limited diagnostic details. Review it and remove any personal or training information before emailing ${SUPPORT_EMAIL}.`,
} as const;

/**
 * Format token age for display
 * @param age - Token age in milliseconds
 * @returns Formatted string like "2h 30m ago" or "15m ago"
 */
export function formatTokenAge(age: number | null): string {
  if (age === null) return 'Unknown';
  const hours = Math.floor(age / (1000 * 60 * 60));
  const minutes = Math.floor((age % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) {
    return `${hours}h ${minutes}m ago`;
  }
  return `${minutes}m ago`;
}

/**
 * Build provider status label
 * @param provider - Provider name
 * @param isLoading - Whether auth check is in progress
 * @param isAuthenticated - Whether provider is authenticated
 * @param error - Error message if any
 * @param userName - Optional user name for display
 */
export function buildProviderStatusLabel(
  provider: 'TrainingPeaks' | 'PlanMyPeak' | 'Intervals.icu',
  isLoading: boolean,
  isAuthenticated: boolean,
  error: string | null,
  userName?: string
): string {
  if (isLoading) {
    return `${provider}: ${AUTH_STATUS_STRINGS.CHECKING}`;
  }
  if (error) {
    if (
      provider === 'PlanMyPeak' &&
      error === PLANMYPEAK_AUTH_ERRORS.NOT_COACH
    ) {
      return `${provider}: ${AUTH_STATUS_STRINGS.ATHLETE_ACCOUNT}`;
    }
    return provider === 'PlanMyPeak'
      ? `${provider}: ${AUTH_STATUS_STRINGS.VALIDATION_NEEDED}`
      : `${provider}: ${AUTH_STATUS_STRINGS.ERROR}`;
  }
  if (isAuthenticated) {
    if (provider === 'Intervals.icu') {
      return `${provider}: ${AUTH_STATUS_STRINGS.CONNECTED}`;
    }
    const displayName = userName?.trim() ?? AUTH_STATUS_STRINGS.AUTHENTICATED;
    return `${provider}: ${displayName}`;
  }
  if (provider === 'Intervals.icu') {
    return `${provider}: ${AUTH_STATUS_STRINGS.NOT_CONNECTED}`;
  }
  return `${provider}: ${AUTH_STATUS_STRINGS.NOT_AUTHENTICATED}`;
}

/**
 * Status lines for the quiet auth refresh (temporary background tab).
 * Keyed by the background's outcome, plus the in-flight state.
 */
export const AUTH_REFRESH_MESSAGES = {
  trainingpeaks: {
    refreshing: 'Refreshing TrainingPeaks sign-in in a background tab…',
    refreshed: 'TrainingPeaks sign-in refreshed.',
    sign_in_required:
      'Sign in to TrainingPeaks in the tab we opened, then try again.',
    cancelled: 'The TrainingPeaks tab was closed before sign-in was captured.',
    error: 'Could not refresh TrainingPeaks sign-in',
    auto_sign_in_required:
      'Not signed in to TrainingPeaks. Sign in there, then press Refresh.',
  },
  planmypeak: {
    refreshing: 'Refreshing PlanMyPeak sign-in in a background tab…',
    refreshed: 'PlanMyPeak sign-in refreshed.',
    sign_in_required:
      'Sign in to PlanMyPeak in the tab we opened, then try again.',
    cancelled: 'The PlanMyPeak tab was closed before sign-in was captured.',
    error: 'Could not refresh PlanMyPeak sign-in',
    auto_sign_in_required:
      'Not signed in to PlanMyPeak. Sign in there, then press Refresh.',
  },
} as const;

/**
 * PlanMyPeak authentication failures, worded by outcome.
 *
 * None of these says a sign-in tab was opened: a run that is latched or
 * cooling down opens none, and the same message is used either way. Shown in
 * the popup and — for page-driven imports — sent to the PlanMyPeak page, so
 * they must never carry a credential.
 */
export const PLANMYPEAK_AUTH_MESSAGES = {
  SIGN_IN_REQUIRED:
    'PlanMyPeak sign-in required. Sign in to PlanMyPeak, then try again.',
  ENVIRONMENT_MISMATCH:
    'The PlanMyPeak sign-in belongs to a different environment than the one selected in Settings. Sign in on the selected environment, then try again.',
  /** One shared reason for the libraries a batch did not reach. */
  STOPPED_AFTER_AUTH_FAILURE:
    'Not exported: PlanMyPeak sign-in is required. Sign in to PlanMyPeak, then export again.',
  /** The duplicate check could not run because the coach is signed out. */
  DUPLICATE_CHECK_SIGN_IN_REQUIRED:
    'Sign in to PlanMyPeak to check for existing libraries before exporting.',
  GATE_TITLE: 'PlanMyPeak sign-in required',
  GATE_ACTION: 'Sign in to PlanMyPeak',
  RECOVERING: 'Refreshing PlanMyPeak sign-in…',
} as const;

export const ATHLETE_PANEL_STRINGS = {
  REFRESH: 'Refresh',
  REFRESHING: 'Refreshing…',
  REFRESHED: 'Updated',
  OPEN: 'Open athlete panel',
  OPEN_DESCRIPTION:
    "Show this athlete's PlanMyPeak summary beside TrainingPeaks.",
  CLOSE: 'Close athlete panel',
  CLOSE_DESCRIPTION: 'Hide the PlanMyPeak summary beside TrainingPeaks.',
  ATHLETE_ACCOUNT_NOTICE:
    'Signed in to PlanMyPeak as an athlete. Importing needs a coach account.',
  SECTIONS_SETTING_TITLE: 'Athlete panel contents',
  SECTIONS_SETTING_DESCRIPTION: 'Hidden sections are not loaded',
  SECTION_INSIDE: 'in',
  SECTIONS_VIEW_TABS: 'Panel view',
  HIDE_ALL: 'Hide all',
  SHOW_ALL: 'Show all',
  ALL_SECTIONS_HIDDEN:
    "Every section is hidden. Choose what to show under Athlete panel contents in the extension's Settings.",
  CHIP_SETTING_TITLE: 'PlanMyPeak button on TrainingPeaks',
  CHIP_SETTING_DESCRIPTION:
    "Opens the athlete panel from an athlete's calendar. Shows no athlete data.",
  /** A section PlanMyPeak does not share for a person's own data yet. */
  NOT_SERVED: 'Not available for your own calendar yet.',
  /** The activity view on a person's own calendar, for the same reason. */
  ACTIVITY_NOT_SERVED:
    'Activity details are not available for your own calendar yet.',
  SIGN_IN_TITLE: 'Sign in to PlanMyPeak',
  SIGN_IN_BODY:
    'Open the extension and connect your PlanMyPeak account to see training data here.',
  NO_ATHLETE_TITLE: 'Open a calendar',
  NO_ATHLETE_BODY:
    "The PlanMyPeak summary appears here while an athlete's calendar, or your own, is open in TrainingPeaks.",
} as const;
