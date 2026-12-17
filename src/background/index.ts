/**
 * Background service worker entry point
 *
 * Handles messages from content scripts and popup UI
 *
 * DEBUG MODE: Enhanced logging to troubleshoot message handling
 */

import { onRuntimeMessage } from './runtimeMessageListener';
import { registerAthletePanel } from '@/services/athletePanelService';
import { refreshBadge } from '@/services/badgeService';
import { recoverInterruptedOperations } from './capturedImports/importOperations';
import { captureTelemetry } from '@/services/telemetryService';

const DEBUG = import.meta.env.DEV;
const logDebug = (...args: unknown[]): void => {
  if (DEBUG) {
    console.log('[TP Extension - Background]', ...args);
  }
};

logDebug('🚀 Background service worker loaded');

// A captured-workout import runs inside this worker and cannot outlive it. On
// every start, anything storage still calls running is marked interrupted so a
// PlanMyPeak page polling it is told to retry rather than left waiting.
void recoverInterruptedOperations();

// Daily heartbeat (throttled per install): the baseline every failure signal
// is read against, and a drop in it is itself the sign of a build that no
// longer starts.
captureTelemetry({ name: 'extension_active' });

// Listen for extension installation
chrome.runtime.onInstalled.addListener((details) => {
  logDebug('📦 Extension installed/updated, reason:', details.reason);
  // Badge text does not survive a restart or reload; recompute it from
  // stored state (export progress, pending captured workouts).
  void refreshBadge();
});

chrome.runtime.onStartup.addListener(() => {
  logDebug('🔁 Browser started');
  void refreshBadge();
});

// Listen for messages from content scripts and popup. The listener opens the
// athlete side panel itself, synchronously, ahead of the async router.
chrome.runtime.onMessage.addListener(onRuntimeMessage);

// Athlete side panel: enable it on TrainingPeaks tabs only, wire the chip
// visibility and the keyboard command.
void registerAthletePanel();

export {};
