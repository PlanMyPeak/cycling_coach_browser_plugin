# Privacy and Permissions Reference

This document is the engineering-level explanation of what the extension stores,
what it sends over the network, and why each permission exists.

## External Services

| Service                            | Why it is used                                                       |
| ---------------------------------- | -------------------------------------------------------------------- |
| `app.trainingpeaks.com`            | Observe authenticated browser traffic to capture TrainingPeaks auth  |
| `tpapi.trainingpeaks.com`          | Read user profile, libraries, workouts, plans, notes, and events     |
| `api.peakswaresb.com`              | Read RxBuilder structured workout data used by TrainingPeaks         |
| `api.uat.peakswaresb.com`          | Same RxBuilder data when the TrainingPeaks sandbox environment is on |
| `portal.planmypeak.com`            | Observe auth state and export data to PlanMyPeak in production       |
| `staging.app.planmypeak.com`       | Same, when the staging environment is selected                       |
| `nwvtltfibnkdogdeeluh.supabase.co` | Validate PlanMyPeak auth in production                               |
| `intervals.icu`                    | Export workout libraries and plans to Intervals.icu                  |
| `us.i.posthog.com`                 | Receive anonymous health reports from released builds                |
| `localhost` / `127.0.0.1` ports    | Support local PlanMyPeak and local Supabase development builds       |

## Chrome Permissions

### `storage`

Used to store:

- Auth tokens and timestamps
- Intervals.icu API key
- Integration toggles
- Export progress state
- Local development port overrides
- Debug logs

### `tabs`

Used to:

- Open a temporary **background** tab on TrainingPeaks or PlanMyPeak to
  refresh sign-in, and close it again as soon as the site's own page load has
  produced an authenticated request. This happens when the user asks the
  extension to refresh sign-in and, unless turned off in Settings
  (**Refresh sign-in automatically**), when the popup opens while a site looks
  signed out; after an automatic attempt finds no sign-in, the next automatic
  one for that site waits 15 minutes. The user's open tabs are never reloaded
  or focused. An automatic refresh that finds no sign-in closes its tab; only
  a refresh the user asked for brings the tab forward when no sign-in was
  found, so the user can sign in there.
- Find and reload the PlanMyPeak tab only when the user explicitly asks to see
  freshly imported data in PlanMyPeak
- Read the URL of a TrainingPeaks tab so the athlete side panel knows which
  athlete's calendar is open (`#calendar/athletes/{id}`), and enable the panel
  on TrainingPeaks tabs only
- Let the open side panel ask its own TrainingPeaks tab which workout is open
  on the calendar. The answer is two TrainingPeaks ids (athlete and workout),
  goes to the side panel only, is not stored and is not sent anywhere

### `sidePanel`

Used to show the **athlete side panel**: a read-only PlanMyPeak summary (name,
fitness, fatigue and form with their recent trend, resting heart rate and
sleep, the current week against its plan, cycling power over the last 90
days (peaks, power levels, power-duration curve, fatigue resistance), a link to the athlete's PlanMyPeak
page)
of the athlete whose TrainingPeaks calendar is open.

- The manifest declares no default panel, so the panel is not offered on other
  sites. The background enables it per TrainingPeaks tab and disables it
  everywhere else.
- It opens only on a user action: the button on the TrainingPeaks page, the
  **Open athlete panel** entry in the popup, or the keyboard command (unbound
  by default; assign one under the browser's extension shortcuts). The toolbar
  icon keeps opening the popup.
- Chrome's permission documentation lists no install or update warning for
  `sidePanel`.

### Content script on TrainingPeaks (the panel button)

Besides the scripts that observe sign-in and calendar writes, one small script
runs on TrainingPeaks app origins only and draws the button that opens the
panel. It has a fixed label, carries no PlanMyPeak data, no athlete name and
no athlete id, sends a single payload-free message when clicked, and can be
hidden for good. PlanMyPeak data never enters the TrainingPeaks page.

## Host Permissions

### TrainingPeaks

- `https://app.trainingpeaks.com/*`
- `https://tpapi.trainingpeaks.com/*`
- `https://api.peakswaresb.com/*`
- `https://api.uat.peakswaresb.com/*`

These permissions let the extension observe page requests for auth capture and
make direct TrainingPeaks API calls from the background worker.

### PlanMyPeak and Supabase

- `https://portal.planmypeak.com/*`
- `https://staging.app.planmypeak.com/*`
- `https://nwvtltfibnkdogdeeluh.supabase.co/*`

Local development builds additionally request loopback hosts
(`http://localhost/*`, `https://localhost/*`, and the same for `127.0.0.1`);
released builds do not.

These permissions support:

- Capturing PlanMyPeak auth from browser traffic
- Validating PlanMyPeak auth against the selected PlanMyPeak environment
- Exporting to the hosted (production or staging) or locally running
  PlanMyPeak environment the user selects in Settings

### Intervals.icu

- `https://intervals.icu/*`

This permission is only relevant when the user enables the Intervals.icu
integration and saves an API key.

## Data Stored Locally

All of the data below is stored in the extension's local browser storage within
the user's Chrome profile. The extension does not add its own encryption layer
on top of `chrome.storage.local`.

| Data                   | How it gets there                                  | Why it is stored                                |
| ---------------------- | -------------------------------------------------- | ----------------------------------------------- |
| TrainingPeaks token    | Observed from authenticated TrainingPeaks requests | Reuse the active TrainingPeaks session          |
| PlanMyPeak token       | Observed from PlanMyPeak auth requests             | Export to PlanMyPeak without manual token entry |
| Supabase API key       | Observed from PlanMyPeak auth requests             | Validate PlanMyPeak auth state                  |
| Intervals.icu API key  | Entered by the user                                | Authenticate Intervals.icu exports              |
| Export progress        | Generated during export runs                       | Recover progress after reopening the popup      |
| Connection toggles     | Set in Settings                                    | Let users disable optional integrations         |
| Local port config      | Set in Settings for local builds                   | Support local app and Supabase instances        |
| Debug logs             | Generated by the user                              | Troubleshooting                                 |
| Health-report id       | Generated randomly on the first health report      | Count installs without identifying anyone       |
| Health-report setting  | Set in Settings                                    | Let users turn health reports off               |
| Health-report throttle | Written after a daily report is delivered          | Send repeating signals at most once a day       |
| Side-panel support     | Written by the extension when it starts            | Hide the TrainingPeaks button where unsupported |
| Panel button hidden    | Set from the button or in Settings                 | Keep a dismissed button hidden                  |
| Hidden panel sections  | Set in Settings                                    | Show only the sections the coach wants          |

**Not stored:** anything about an athlete shown in the side panel. The
athlete's name, PlanMyPeak id, time zone, training load, weekly summary,
resting heart rate, sleep and cycling power figures, and what PlanMyPeak has
for an open activity (title and date, coach feedback, the ride's power,
heart rate, cadence, elevation and temperature over time, the planned
workout's steps, detected segments, aerobic decoupling, efforts
within the ride, comparison with earlier rides, compliance
assessment), are read from
PlanMyPeak with the coach's own session, held in memory while the panel is
open, and never written to extension storage.

## Data That Is Not Collected

- No clicks, page views, sessions or other usage analytics
- No ad trackers
- No training data, names, ids, URLs, error text or credentials in health
  reports (see below)

## Anonymous Health Reports

Released builds report a fixed set of health events to PostHog
(`https://us.i.posthog.com`) so the maintainers learn when the extension is
broken in the field. The request needs no host permission: it is an ordinary
cross-origin POST from the background worker. Content scripts never send it,
and a web page cannot trigger it.

| Event                                 | When                                                        | Fields                                                                                                                                                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extension_active`                    | The background worker started                               | none                                                                                                                                                                                                                                                 |
| `extension_token_captured`            | A TrainingPeaks or PlanMyPeak sign-in was observed          | provider                                                                                                                                                                                                                                             |
| `extension_auth_validation`           | A stored sign-in was checked with its provider              | provider, outcome, HTTP status, failure code                                                                                                                                                                                                         |
| `extension_api_request_failed`        | A TrainingPeaks request failed                              | operation code, failure code, HTTP status                                                                                                                                                                                                            |
| `extension_upload_finished`           | An export or import to PlanMyPeak or Intervals.icu finished | destination, source kind, outcome, workout count, failed count, failure code                                                                                                                                                                         |
| `extension_plan_import_start`         | A training-plan import was started                          | outcome, HTTP status, failure code                                                                                                                                                                                                                   |
| `extension_ui_error`                  | The popup or the athlete side panel crashed                 | surface (`popup` or `side-panel`)                                                                                                                                                                                                                    |
| `extension_athlete_panel_read_failed` | A PlanMyPeak read behind the athlete side panel failed      | which read (`lookup`, `training_load`, `week`, `profile`, `wellness`, `load_check`, `peak_power`, `power_model`, `fatigue_resistance`, `activity_review`, `activity_efforts`, `activity_comparison` or `activity_lookup`), failure code, HTTP status |

Each event also carries the extension version and a random per-install
identifier that is not linked to any account. Failure and operation codes are
chosen from fixed lists; raw error text is read only to choose a code and is
never sent. Every event except `extension_upload_finished` and
`extension_plan_import_start` is sent at most once a day per distinct outcome.
Each report sets `$geoip_disable` and opts out of person profiles.

Reports are off when the user disables "Anonymous health reports" in Settings,
in development and local-target builds, and in any build made without a
PostHog project key.

- No manual copy-paste token collection flow for TrainingPeaks

## Reporting and Redaction

Before sharing logs or screenshots publicly:

- Remove bearer tokens
- Remove API keys
- Remove email addresses and personal identifiers unless necessary
- Remove private plan names, notes, or athlete data if not required

For security-sensitive issues, use [SECURITY.md](../SECURITY.md).
