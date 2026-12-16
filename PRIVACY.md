# Privacy Policy

Last updated: December 15, 2026

## Overview

PlanMyPeak Extension is a browser extension for reading TrainingPeaks data and
exporting it to supported destinations. The extension runs locally in your
browser and talks directly to third-party services that you use.

This project is not affiliated with TrainingPeaks, PlanMyPeak, or Intervals.icu.

## Data Stored Locally

Depending on which features you use, the extension may store the following in
`chrome.storage.local`:

- TrainingPeaks bearer token and timestamp
- PlanMyPeak auth token and timestamp
- PlanMyPeak Supabase API key observed from browser requests
- Intervals.icu API key that you enter manually
- Export progress state, connection toggles, and local development port settings
- Debug logs that you explicitly generate while troubleshooting
- A random identifier for anonymous health reports, your health-report
  preference, and when each daily report was last sent

This data is stored in the extension's local browser storage within your Chrome
profile. The extension does not add a separate application-level encryption
layer on top of `chrome.storage.local`.

## Network Requests

The extension makes direct requests to the following services:

- TrainingPeaks web and API endpoints to capture auth and read workout data
- `api.peakswaresb.com` (sandbox: `api.uat.peakswaresb.com`) for TrainingPeaks RxBuilder structured workout data
- PlanMyPeak APIs when PlanMyPeak features or auth validation are used
- PlanMyPeak Supabase auth endpoint to validate PlanMyPeak auth state
- Intervals.icu APIs when that integration is enabled and an API key is present

- PostHog (`us.i.posthog.com`) for the anonymous health reports described
  below, in released builds, unless you turn them off

## Anonymous Health Reports

Released builds send a small set of anonymous health reports to PostHog, a
third-party analytics service hosted in the United States. Their only purpose
is to tell the maintainers when the extension has stopped working (for example
when sign-in no longer validates or every upload fails), so that a breakage is
fixed in days instead of going unnoticed.

What is sent:

| Event                                 | When                                                        | Fields                                                                       |
| ------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `extension_active`                    | The background worker started                               | none                                                                         |
| `extension_token_captured`            | A TrainingPeaks or PlanMyPeak sign-in was observed          | provider                                                                     |
| `extension_auth_validation`           | A stored sign-in was checked with its provider              | provider, outcome, HTTP status, failure code                                 |
| `extension_api_request_failed`        | A TrainingPeaks request failed                              | operation code, failure code, HTTP status                                    |
| `extension_upload_finished`           | An export or import to PlanMyPeak or Intervals.icu finished | destination, source kind, outcome, workout count, failed count, failure code |
| `extension_plan_import_start`         | A training-plan import was started                          | outcome, HTTP status, failure code                                           |
| `extension_ui_error`                  | The popup crashed                                           | surface (`popup`)                                                            |
| `extension_athlete_panel_read_failed` | A PlanMyPeak read behind the athlete side panel failed      | which read (`lookup`, `training_load` or `week`), failure code, HTTP status  |

Every report also carries the extension version and a random identifier
generated on your device when the first report is sent. Failure codes and
operation codes come from short fixed lists (for example
`authentication_required` or `network_request_failed`).

What is never sent: workouts, training plans, library or workout names,
athlete or coach names, emails, account or athlete ids, tokens or API keys,
URLs, error message text, or anything you see on a TrainingPeaks or PlanMyPeak
page. The random identifier is not linked to your TrainingPeaks, PlanMyPeak or
Intervals.icu account. The extension does not record clicks, page views or
sessions.

As with any network request, PostHog's servers receive the IP address the
report arrives from. Every report asks PostHog not to derive a location from
it and not to build a per-person profile.

Signals that would otherwise repeat (every event except
`extension_upload_finished` and `extension_plan_import_start`) are sent at
most once a day per distinct outcome.

You can turn health reports off at any time in the extension's Settings under
"Anonymous health reports". When off, nothing is sent to PostHog. Builds made
from source without a PostHog project key, and development builds, never send
reports.

## What We Do Not Do

- We do not sell your data
- We do not run ad trackers, and we do not track how you use the extension
  beyond the anonymous health reports described above
- We do not ask you to paste TrainingPeaks session tokens manually
- We do not send your training data, account details or credentials to any
  service other than the providers you connect

## Permissions

The extension requests:

- `storage` to persist credentials, settings, and export progress locally
- `tabs` to find and focus TrainingPeaks or PlanMyPeak tabs for re-auth flows
- `notifications` to show export progress and completion state
- Host permissions for TrainingPeaks, PlanMyPeak, Intervals.icu, Supabase, and
  local development endpoints used by the app

See [docs/PRIVACY_AND_PERMISSIONS.md](./docs/PRIVACY_AND_PERMISSIONS.md) for a
full permission and host breakdown.

## User Control

You can:

- Remove stored credentials by clearing connection state in the extension UI
- Turn anonymous health reports off in Settings
- Remove all extension data by uninstalling the extension
- Revoke provider access by rotating or revoking tokens and API keys on the
  provider side

## Security Notes

- Treat auth tokens and API keys as secrets
- Do not include raw tokens, API keys, or personal training data in public bug
  reports
- For sensitive disclosures, follow [SECURITY.md](./SECURITY.md)

## Contact

- General questions and bug reports:
  `https://github.com/PlanMyPeak/cycling_coach_browser_plugin/issues`
- Sensitive security matters: follow [SECURITY.md](./SECURITY.md)
