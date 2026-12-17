/**
 * Health telemetry events.
 *
 * This union is the complete list of what the extension may report. Every
 * field is an enum, a count or an HTTP status: there is deliberately no
 * free-text field, so no error message, URL, id, name or workout content can
 * be attached to an event. Adding an event means adding a member here.
 */

import type {
  ErrorReportFailureCode,
  ErrorReportOperation,
} from '@/utils/errorReport';

export type TelemetryAuthProvider = 'trainingpeaks' | 'planmypeak';

/** The background worker started; at most one per install per day. */
export interface ExtensionActiveEvent {
  name: 'extension_active';
}

export interface TokenCapturedEvent {
  name: 'extension_token_captured';
  provider: TelemetryAuthProvider;
}

export interface AuthValidationEvent {
  name: 'extension_auth_validation';
  provider: TelemetryAuthProvider;
  /** `rejected`: the provider answered non-2xx. `error`: no usable answer. */
  outcome: 'valid' | 'rejected' | 'error';
  httpStatus?: number;
  failureCode?: ErrorReportFailureCode;
}

export interface ApiRequestFailedEvent {
  name: 'extension_api_request_failed';
  provider: 'trainingpeaks';
  operation: ErrorReportOperation;
  failureCode: ErrorReportFailureCode;
  httpStatus?: number;
}

export interface UploadFinishedEvent {
  name: 'extension_upload_finished';
  destination: 'planmypeak' | 'intervals';
  source: 'library' | 'captured' | 'plan';
  outcome: 'completed' | 'partial' | 'failed';
  total: number;
  failed: number;
  failureCode?: ErrorReportFailureCode;
}

export interface PlanImportStartEvent {
  name: 'extension_plan_import_start';
  outcome: 'started' | 'failed';
  httpStatus?: number;
  failureCode?: ErrorReportFailureCode;
}

/** Extension pages whose render crashes are reported. */
export const UI_ERROR_SURFACES = ['popup', 'side-panel'] as const;
export type UiErrorSurface = (typeof UI_ERROR_SURFACES)[number];

export interface UiErrorEvent {
  name: 'extension_ui_error';
  surface: UiErrorSurface;
}

/** Which of the athlete side panel's reads failed. */
export type AthletePanelReadOperation =
  | 'lookup'
  | 'training_load'
  | 'week'
  | 'profile'
  | 'wellness'
  | 'load_check'
  | 'peak_power'
  | 'power_model'
  | 'fatigue_resistance'
  | 'activity_review'
  | 'activity_efforts'
  | 'activity_comparison'
  | 'activity_lookup';

/**
 * A read behind the athlete side panel failed. Never carries an athlete id,
 * a TrainingPeaks id, a name, a URL or a message. A lookup that answers "not
 * found" and a read not sent for lack of a session are not reported.
 */
export interface AthletePanelReadFailedEvent {
  name: 'extension_athlete_panel_read_failed';
  operation: AthletePanelReadOperation;
  failureCode: ErrorReportFailureCode;
  httpStatus?: number;
}

export type TelemetryEvent =
  | ExtensionActiveEvent
  | TokenCapturedEvent
  | AuthValidationEvent
  | ApiRequestFailedEvent
  | UploadFinishedEvent
  | PlanImportStartEvent
  | UiErrorEvent
  | AthletePanelReadFailedEvent;

export type TelemetryPropertyValue = string | number | boolean;
