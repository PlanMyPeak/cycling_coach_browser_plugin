# Design

## Context

- The extension has no side panel and does not watch TrainingPeaks navigation. The manifest
  (`public/manifest.json`) grants `storage` and `tabs` plus host permissions for the
  TrainingPeaks and PlanMyPeak origins, and `action.default_popup` opens the popup.
- TrainingPeaks routes are fragment-based: `https://app.trainingpeaks.com/#calendar/athletes/{id}`.
  Only this one shape has been observed.
- PlanMyPeak calls go through the background (`src/background/api/planMyPeak.ts`,
  `apiRequest` / `makeApiRequest`), which resolves the stored credential and runs the
  credential recovery introduced by the auth-recovery changes.
- The only athlete-related PlanMyPeak call today is a write (the athlete-groups ingest).
  There is no read by TrainingPeaks athlete id yet. A PlanMyPeak change adds one, and it
  is built **after** the extension side: the extension is developed against the dev-only
  lookup mock of decision 8 and released only once the real endpoint is in production
  (see Impact in the proposal).
- The account-match rule lives UI-free in `src/utils/accountMatch.ts` and is consumed
  through `usePlanMyPeakAccountMatch`.
- `src/services/badgeService.ts` is the single owner of the action badge.
- Chrome constraint, from the `chrome.sidePanel` reference: `sidePanel.open()` "may only be
  called in response to a user action". Tab-specific panels are configured with
  `sidePanel.setOptions({ tabId, path, enabled })`; `open()` needs Chrome 116.

- Health telemetry (`src/services/telemetryService.ts`, `src/types/telemetry.types.ts`)
  reports a fixed list of anonymous events from the background only. Its rules: every
  field is an enum, a count or an HTTP status; one sender; nothing awaited on a user
  path; the privacy documents list every event and field and change in the same commit as
  the event union. Today the only PlanMyPeak signals are auth validation and upload
  outcomes; `extension_api_request_failed` is TrainingPeaks-only, and
  `REPORT_UI_ERROR` accepts the surface `popup` only.

## Goals / Non-Goals

**Goals:**

- Show a resolved athlete's PlanMyPeak summary beside TrainingPeaks, read-only.
- Never show the wrong athlete: unresolved means no data, and a late answer never lands
  under another athlete.
- Add the panel without changing any existing surface.
- Keep PlanMyPeak data out of the TrainingPeaks page.

**Non-Goals:**

- Any write to PlanMyPeak or TrainingPeaks.
- Notes, weekly review, power profile, wellness, charts.
- Athlete names in the New Workouts tab (a natural follow-up once the lookup exists).
- Changing the badge, the popup's tabs, the overlay or the site-control channel.
- Supporting browsers without `chrome.sidePanel` beyond hiding the entry points.

## Decisions

### 1. Native side panel, configured per tab

The panel is a new extension page, `src/sidepanel/index.html`, added as a second Rollup
input in `vite.config.ts` next to the popup. The manifest gains the `sidePanel` permission
but **no** `side_panel.default_path`: with a default path the panel would be offered on
every site. Instead the background enables it per tab:

```
tabs.onUpdated (status "loading") / startup sweep
        │
        ▼
  TrainingPeaks app origin?
     yes → sidePanel.setOptions({ tabId, path: 'src/sidepanel/index.html?tabId=…', enabled: true })
     no  → sidePanel.setOptions({ tabId, enabled: false })
```

`openPanelOnActionClick` is never set, so the toolbar icon keeps opening the popup.

_As built:_ availability is re-decided when a tab starts loading (`tabs.onUpdated` with
`status: 'loading'`) and once for every open tab at startup. `tabs.onActivated` is not
used: options are per tab, so switching tabs changes nothing that has to be set again.
Fragment changes are ignored on purpose, because calling `setOptions` with a path on a
tab whose panel is open would reload the panel on every athlete switch. The page and the
routing live in `src/services/athletePanelService.ts` and
`src/background/runtimeMessageListener.ts`; `src/background/index.ts` only registers them.

_Alternative considered:_ an in-page panel on TrainingPeaks reusing the overlay pattern.
Rejected: it would be the first place PlanMyPeak athlete data sits in a third-party page's
DOM, and it would have to fight TrainingPeaks' layout.

### 2. The panel reads its own tab; the background keeps no per-tab state

The panel learns its tab id from the `tabId` query parameter set in decision 1, reads the
tab's URL with `chrome.tabs.get`, and listens to `chrome.tabs.onUpdated` for that tab.
Fragment navigation reports a new `url` through `tabs.onUpdated`, and the `tabs` permission
plus the existing host permissions make the URL readable. Nothing about "the current
athlete" is held in service-worker memory, so a worker restart loses nothing.

The athlete is parsed by one pure helper, `src/utils/trainingPeaksAthleteRoute.ts`,
exact-match like `src/content/workoutCaptureDetection.ts`: origin must satisfy
`trainingPeaksEnvironmentForAppOrigin`, the fragment must be `{view}/athletes/{digits}`
with optional further segments. The panel, the chip script and the popup entry all use it.

_Alternative considered:_ a `hashchange` listener in the content script that reports to the
background. Rejected for the panel: it adds a page-to-background message and stored state
for something the extension page can read directly. The chip script does read
`location.hash` locally, because it runs in the page and needs no message for it.

### 3. Three background messages, extension pages only

New `RuntimeMessage` types in `src/types/index.ts`, routed in
`src/background/messageHandler.ts`:

| Message                                                     | Calls                                                        | Returns                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| `RESOLVE_PLANMYPEAK_ATHLETE { tpAthleteId, tpEnvironment }` | `GET /backend/athletes/lookup/training-peaks/{id}`           | `{ athleteId, displayName }` or a typed "not linked" |
| `GET_PLANMYPEAK_ATHLETE_TRAINING_LOAD { athleteId }`        | `GET /backend/athletes/{id}/training-load?startDate&endDate` | the latest non-projected day, or "unavailable"       |
| `GET_PLANMYPEAK_ATHLETE_WEEK { athleteId }`                 | `GET /backend/athletes/{id}/weekly-summary?weeks=1`          | the current week's totals                            |

- Each handler rejects a sender that has a `tab`, the same rule the captured-workout
  handlers use, so a content script (including one on an allowlisted PlanMyPeak page)
  cannot call them. None is added to the site-control request list, and the existing
  site-control test that pins `PING.supports` gains an assertion for these names.
- All three go through `apiRequest` with **no auth run**, exactly like the popup's existing
  passive reads (libraries, coach profile). Read from `makeApiRequest`:
  - no usable stored credential (missing, stale, or captured on another environment) →
    it throws `NO_TOKEN`, which `credentialFailure` turns into the `NO_TOKEN` failure. No
    recovery tab opens, because recovery runs only for a caller that passes a run. The
    panel shows "sign in".
  - a 401 → `reportCredentialRejected(token)` removes **that** token if it is still the
    stored one and leaves a newer one in place, then the 401 is returned. This is the
    existing clearing path every passive read already takes, not a new one. An export or
    captured-workout import running at the same time holds its own run and recovers
    through it, as it would after any other reader's 401.
  - The panel adds no retry loop on `NO_TOKEN` or 401, so it cannot hammer a rejected
    session while the coach navigates between athletes.
- The lookup maps a failure with `status === 404` (the status `responseFailure` puts on
  the error) to "not linked". Every other failure maps to "unavailable".
- The lookup path is **not final**. It lives in exactly one constant in
  `src/utils/constants.ts` (a path template taking the TrainingPeaks athlete id); the API
  function builds its URL from that constant and nothing else spells the path, so a
  rename on the PlanMyPeak side is a one-line change here.
- `tpEnvironment` is derived by the panel from the tab's origin; the handler refuses
  `sandbox` when the PlanMyPeak environment is `production`.
- Responses are validated with Zod. The training-load schema is strict about the fields
  used (`date`, `ctl`, `atl`, `tsb`, `warmUp`, `projected`, `available`, `reason`). The
  weekly-summary schema reads only `weeks[].isoWeek`, `totals`, `plannedTss` and
  `plannedTotals`, and ignores everything else, because that response is a large,
  additive shape.

"Current" training load: the handler asks for yesterday through tomorrow in UTC (three
days cover every athlete time zone) and returns the last day with `projected === false`.
Values are kept at full precision and rounded only in the component.

### 4. Panel state machine

```
            ┌──────────────── no PlanMyPeak session / connection off ──▶ SIGN_IN
            │
 tab URL ───┼── confirmed account mismatch ───────────────────────────▶ MISMATCH
            │
            ├── no athlete in URL ───────────────────────────────────▶ NO_ATHLETE
            │
            └── athlete id ── lookup ─┬─ 404 ───────────────────────▶ NOT_LINKED
                                       ├─ error ────────────────────▶ UNAVAILABLE (retry)
                                       ├─ sandbox × production ─────▶ UNSUPPORTED
                                       └─ resolved ─▶ ATHLETE: name + [load] + [week] + link
```

- The panel has its own `QueryClient` (the popup's config from `src/config/queryClient.ts`)
  with no persistence. Query keys are `['athletePanel', environment, tpAthleteId]` for the
  lookup and `[..., athleteId, 'load' | 'week']` for the sections, so data is addressed by
  athlete and a late answer for a previous athlete cannot render under the current one.
- The gate reuses `usePlanMyPeakAccountMatch` and blocks on the same statuses as
  `accountMatchBlocksImport` (a confirmed mismatch). `not-linked` and `unknown` do not
  block: PlanMyPeak scopes the lookup to the token's coach, so a coach on the wrong
  account gets "not linked" for athletes that are not theirs, not someone else's data.
- "Open in PlanMyPeak" builds `{getPlanMyPeakAppUrl()}/athletes/{athleteId}` and opens a
  new tab. No host is hardcoded.
- `PlanMyPeakEnvironmentIndicator` is shown in the panel on non-production environments.

### 5. Opening the panel

- **Chip.** A new content script on TrainingPeaks origins only,
  `src/content/athletePanelChip.ts`, with no imports (the URL test is small enough to
  inline and is covered by a test that checks it agrees with the shared helper). It shows
  a fixed-label button in a shadow root when the fragment names an athlete, and on click
  sends `OPEN_ATHLETE_PANEL`. The `onMessage` listener in `src/background/index.ts`
  handles this one message itself, before it hands anything to the async `handleMessage`
  router: it checks `sender.tab` and the sender origin synchronously and calls
  `sidePanel.open({ tabId: sender.tab.id })` in the same tick, so the user gesture is
  still in effect. It is accepted only from a tab on a TrainingPeaks app origin and
  carries no payload.
- **Popup entry.** The popup resolves the active tab when it renders and shows "Open
  athlete panel" only if that tab is a TrainingPeaks tab. The click handler calls
  `sidePanel.open` with the already-known tab id, with no `await` before it.
- **Command.** A `commands` entry calls the same open function for the active tab.
- The chip toggles the panel. The panel page holds a port to its tab's chip while it is
  open, which is how the chip knows in every browser (some have no panel open/close
  events and draw no close button). A click with the panel open asks the panel to close
  over that port, and the panel closes itself; the background keeps no per-tab state.
- Dismissal is stored as a boolean in `chrome.storage.local` and surfaced as a toggle in
  the Settings page.
- All three entry points are hidden when `chrome.sidePanel` is undefined.

_As built:_

- The chip's label is "PlanMyPeak panel".
- The listener that handles `OPEN_ATHLETE_PANEL` is `onRuntimeMessage` in
  `src/background/runtimeMessageListener.ts`, which `src/background/index.ts` registers.
- The read handlers live in `src/background/athletePanel/handlers.ts`; only their
  routing is in `src/background/messageHandler.ts`.
- The lookup mock is compiled out of distribution builds, not switched off in them:
  `ATHLETE_LOOKUP_OVERRIDE_AVAILABLE` is a bare comparison of build-time values that the
  bundler folds to `false`, every use site tests it directly, and
  `tests/unit/build/athleteLookupOverrideBundle.test.ts` builds the production bundle and
  asserts that the mock's code and strings are not in any emitted file.
- A content script cannot see `chrome.sidePanel`, so the background writes one more
  boolean, `athlete_panel_supported`, at startup and the chip reads it. With the
  dismissal flag that makes two booleans in `chrome.storage.local`; neither says anything
  about an athlete.
- The command (`open-athlete-panel`) ships without a suggested key, so it cannot collide
  with a browser or TrainingPeaks shortcut; the coach assigns one under the browser's
  extension shortcuts.
- Local-target builds add loopback hosts to the PlanMyPeak content scripts. The chip is
  excluded from that: it matches TrainingPeaks origins in every build.

### 6. What does not change

| Surface                                       | Effect of this change                            |
| --------------------------------------------- | ------------------------------------------------ |
| Toolbar icon / `action.default_popup`         | none; `openPanelOnActionClick` stays unset       |
| `badgeService.refreshBadge()`                 | none; no new badge state                         |
| Site-control channel, `PING.supports`         | none; a test asserts the new messages are absent |
| `mainWorldInterceptor`, `isolatedWorldBridge` | not edited; the chip is a separate script        |
| Capture flow, New Workouts tab                | none                                             |
| Credential recovery                           | panel reads use the passive credential only      |
| `captured_workouts` and other storage keys    | one new boolean key for chip dismissal           |
| `chrome.storage.session`                      | none                                             |
| Health telemetry                              | one new event, one widened `surface`; see 7      |
| Production bundles                            | carry no lookup mock; see 8                      |

### 7. Health telemetry for the panel

The panel is a new surface that depends on a new backend contract, which is exactly what
the health reports exist to watch. It adds two signals and nothing else. Reporting read
failures was confirmed by Eduardo on 2026-12-16.

- **Read failures.** One new event, reported in the three background handlers of
  decision 3 (the choke point: the panel is their only caller):

  ```
  extension_athlete_panel_read_failed
    operation:   'lookup' | 'training_load' | 'week'
    failureCode: ErrorReportFailureCode        (via classifyErrorMessage)
    httpStatus?: number
  ```

  It is added to `THROTTLED_EVENTS`, so an install reports each distinct outcome at most
  once a day and alerts count installs, not athlete views.
  - A lookup 404 is **not** reported. "Not linked" is a normal answer, and its frequency
    would describe a coach's roster rather than the extension's health.
  - `NO_TOKEN` is not reported either: a signed-out coach is not a broken extension, and
    `extension_auth_validation` already covers rejected sessions.
  - A 200 whose body fails the Zod schema **is** reported, as `validation_failed`. A
    moved contract is the break this is for.
  - The event carries no athlete id, TrainingPeaks id, name, URL or message. The
    operation is a fixed enum of its own, not `classifyOperationName`, because that
    allowlist describes TrainingPeaks operations.

- **Render crashes.** The panel gets the same error boundary as the popup. The
  `REPORT_UI_ERROR` message and the `extension_ui_error` event widen their `surface` from
  `'popup'` to `'popup' | 'side-panel'`; the handler's `surface === 'popup'` check becomes
  an allowlist of the two values. The message stays payload-free.
- **No usage events.** Opening the panel, switching athletes and successful reads are not
  reported. That would be product analytics, which the telemetry section rules out.
- **Existing signals are unchanged in meaning.** The panel reuses `useMyPeakAuth`, so it
  can trigger the same validation the popup does and therefore the same
  `extension_auth_validation` events. Those are throttled per install per day, so a panel
  that stays open does not inflate them.
- **The chip stays outside telemetry.** It is a content script and imports nothing, so it
  cannot reach the service, and `OPEN_ATHLETE_PANEL` maps to no capture.
- **Privacy documents change in the same commit**: `PRIVACY.md` and
  `docs/PRIVACY_AND_PERMISSIONS.md` gain the new event and its fields, the widened
  `surface`, the `sidePanel` permission, the chip content script on TrainingPeaks, and a
  statement of what the panel reads from PlanMyPeak and that it is held in memory only.
- **No new host permission.** The telemetry section notes that a new `host_permissions`
  entry disables the extension on update until the user re-approves. This change adds
  none: the reads go to PlanMyPeak origins already granted. Whether the `sidePanel`
  API permission prompts is the spike's task 1.4.

### 8. Dev-only lookup mock

The lookup endpoint is built last, so until it exists the extension needs another way to
turn a TrainingPeaks athlete id into a PlanMyPeak athlete id. That is one fixed pair, a
TrainingPeaks athlete id and the PlanMyPeak athlete id it stands for, answered **in place
of the lookup call** and nowhere else. Decided by Eduardo on 2026-12-17, replacing the
typed field of 2026-12-16: the mocked athlete resolves, every other athlete is "not found",
and the panel has no field to type an id in.

- **The pair is not in the repository.** It names a real athlete, and this repository is
  public. It lives in an ignored file on the developer's machine
  (`.tmp/athlete-lookup-mock.json`, with `tpAthleteId`, `planMyPeakAthleteId` and an
  optional `tpEnvironment` that defaults to production). `vite.config.ts` reads it for a
  local-target build or dev server and injects it as a build constant; every other build
  is given `null`. Tests and documents use invented ids.
- **Where it answers.** Only when all hold: the build is a local-target build, it was
  given a well-formed pair, and the selected PlanMyPeak environment is `staging` or
  `local`. Never on production, even in a local-target build: production is where a wrong
  pair would put a real athlete's data under another athlete's name. Without a pair the
  real lookup is called, so a checkout with no file behaves like a released build.
- **Excluded from distribution builds the way the `local` environment is.** One constant
  in `src/utils/constants.ts` derived from the build target says whether the mock
  exists. A test loads the modules as a production build, hands it a pair and asserts the
  real lookup is still called; the bundle test asserts the code, the strings and the ids
  of the developer's own pair file are absent from a production bundle.
- **While it is on it answers for every athlete.** The athlete of the pair resolves;
  any other athlete, and a sandbox athlete with the same number, is "not found" without a
  request. The TrainingPeaks environment is part of the match. One pair serves exactly
  one athlete, with no default and no fallback to another.
- **Nothing is stored and nothing is typed.** There is no field, no storage key, no
  runtime message and no site-control request for it, so it cannot be set by a web page.
  "Resolved athletes are not persisted" has no exception any more.
- **Where it applies.** Inside the `RESOLVE_PLANMYPEAK_ATHLETE` handler, after the sender
  gate and after the sandbox × production refusal, immediately before the lookup call.
  The state machine and the "extension pages only" rule are unchanged. The resolved
  answer carries a `source` of `'lookup'` or `'override'` so the panel can show that the
  mock is in effect ("Development lookup mock").
- **Display name.** The real lookup supplies the name; the pair does not. A mocked
  resolution uses the fixed placeholder `Athlete {tpAthleteId} (lookup mock)` until the
  athlete's own record names them (decision 9).
- **Everything else is real.** Training load and the other reads are the real calls, so
  the mocked id has to be a real athlete of the signed-in coach on the selected
  PlanMyPeak environment. A wrong or foreign id produces the same section errors a real
  failure would.
- **Telemetry.** A mocked answer makes no lookup request, so it can report no lookup
  failure. Local-target builds send no health events in any case.
- **Removed with the typed field:** the panel and the popup entry on non-TrainingPeaks
  tabs in local-target builds, and the id typed with no TrainingPeaks athlete in the tab.
  The panel is offered on TrainingPeaks tabs only in every build.

### 9. Content follows the PlanMyPeak athlete dashboard

Added after the first working version, at the coach's request: the panel should read like
the athlete dashboard in PlanMyPeak, so a coach sees the same numbers in both places.

- **What is shown.** Four stacked cards (fitness, fatigue, form, resting HR 7D) with a
  28-day trend line each, then a "This week" card: TSS, duration and sessions against plan
  with a bar and percentage, then distance, work, 28-day compliance and the 4-week average.
  Inside that card, the "next week load check": a score out of 100 with PlanMyPeak's own
  one-line explanation, or the reason there is none.
- **Reads.** Training load now asks for 45 days (28 for the trend, 7 more for the change,
  slack for time zones) and returns every completed day; projected days are dropped in the
  background so the panel cannot show a forecast as a measurement. The weekly summary asks
  for 5 weeks (current plus four completed). Two reads are new, both `GET`, both extension
  pages only, both refused for a sender with a tab: the athlete's own record
  (`GET /backend/athletes/{id}`, of which only `athlete.firstName`, `lastName` and
  `timeZone` are parsed) and daily wellness
  (`GET /backend/athletes/{id}/daily-wellness?from&to`, resting heart rate and sleep per
  day). A third, the load check, is `GET /backend/athletes/{id}/weeks/{isoWeek}/absorption`,
  of which only `components.loadProgression` is parsed; it is asked for the week the
  weekly summary calls current, so it waits for that read, and the week is validated as an
  ISO week before it is put in a path. (An earlier note here said the check was a compute
  request the read-only panel could not send; the route is a plain `GET`.) The health
  event's operation enum gains `profile`, `wellness` and `load_check`.
- **One model, UI-free.** `src/utils/athletePanelModel.ts` holds the rules: which day is
  "today", the change over 7 days, the form zones, the resting-HR average, the trend path,
  the progress rows, compliance and the week's date range. `src/sidepanel/format.ts` holds
  the rounding. Components only lay out what those return.
- **"Today" is the athlete's.** The dashboard dates today in the athlete's time zone. The
  panel reads the zone from the athlete's record and falls back to the viewer's zone when
  it is missing or the read fails, so coach and athlete in different zones still agree.
- **Name.** A linked athlete keeps the name the lookup returns. A mocked athlete has
  only a placeholder, so its name comes from the athlete's record; the mock stays
  marked ("Development lookup mock").
- **Failure.** The profile read never surfaces an error: it only refines the date and a
  mocked athlete's name. The resting-HR card is left out on a failed read as it is when nothing
  was recorded, because many athletes record none.
- **Look.** The dashboard's light theme, with colours written as values (the extension has
  no token layer), system fonts, and trend lines and bars drawn as inline SVG: no chart
  library and no web font. The layout follows the panel's width, measured on the cards'
  own containers (container queries, no script): metric cards go from one per row to two
  (from 24rem) to one row (from 48rem) and grow to fill a row the coach's choice leaves
  short; a week row takes two lines until the card is 32rem wide and one line, as on the
  dashboard, after that; the four week figures go from two columns to four at 28rem. The
  page is capped at 960px.
- **Privacy.** Resting heart rate and sleep are a new kind of data for the extension. Like
  everything else in the panel they are held in memory only and shown only in the side
  panel page; the storage test covers them.

### 10. The coach chooses which sections the panel shows

Added on request. Settings gains an "Athlete panel contents" card with one checkbox per
section: Fitness, Fatigue, Form, Resting HR, This week, Next week load check.

- **Where.** A card on the popup's existing Settings page, beside the chip setting. A
  separate options page was considered and rejected: every other preference already
  lives on that page, and a second place for settings would have to be discovered.
- **What is stored.** One key in `chrome.storage.local`, `athlete_panel_hidden_sections`,
  holding the names of the hidden sections. Storing what is hidden (not what is shown)
  means a section added later is visible by default. Unknown names are ignored on read.
  The choice is global, not per athlete, so the key says nothing about any athlete.
- **One definition.** `src/utils/athletePanelSections.ts` owns the section list, the
  labels and the one dependency (the load check is drawn inside This week, so hiding the
  week hides it and disables its checkbox). The card and the panel both use it.
- **Hidden means not requested.** The panel passes the reads it needs to
  `useAthletePanel`, which disables the others. Training load is read when any of
  Fitness, Fatigue or Form is shown. The athlete record is always read: it gives the name
  and the time zone.
- **No flash.** Until the stored choice has been read the panel draws no section and
  requests none, so a hidden section is never shown or fetched for a moment on open.
- **Live.** The panel listens to storage changes, so a change in Settings applies to an
  open panel without a reload.
- With every section hidden the panel keeps the athlete's name and the PlanMyPeak link
  and says that every section is hidden in Settings.

### 11. Power sections from PlanMyPeak's power analysis

Added on request: five more sections, each one the coach can hide.

| Section              | What it shows                                                              | Read                 |
| -------------------- | -------------------------------------------------------------------------- | -------------------- |
| Peaks, last 90 days  | 5 s, 1, 5 and 20 min bests against the best ever                           | peak power           |
| Daily peaks          | Each day's best by energy system, with a trend per duration in W/week      | peak power           |
| Power levels         | The model's nine levels with power and share of FTP or duration            | power-duration model |
| Power-duration curve | Best power per duration with the fitted model, max power and modeled FTP   | power-duration model |
| Fatigue resistance   | 5 and 20 min power after 1,000 and 1,500 kJ against fresh, with the rating | fatigue resistance   |

- **A second service on the same origin.** The power analysis is served beside the main
  API on the app's origin and takes the same coach session, so no host permission is
  added. Its path prefix lives in one constant.
- **Its 401 is a section failure.** The main API's reads remove a rejected credential.
  These do not: a second service's verdict must not sign the coach out of the first, and
  a session that has really ended is already caught by the main reads.
- **Three reads, five sections.** Each read is requested when either of its sections is
  shown. All use the 90 days ending on the athlete's own today, the analysis's default
  range and the one its levels table always uses; the panel has no range picker. The
  reads wait until the athlete's time zone is known (or known to be unavailable), so a
  heavy read is not sent for one day and again for the next.
- **Trusted for longer.** The other reads are refetched on focus after a minute. These
  are worked out from months or years of rides and change only when a ride syncs, so
  they are trusted for 15 minutes; Refresh still re-reads them at once.
- **Only what is drawn is kept.** The background parses the fields each section draws and
  drops the rest of each answer.
- **Rules are ported, not re-derived.** The range rule, the least-squares trend, shares of
  the best ever, level rows and the "nothing to compare" cases live in
  `src/utils/athletePowerModel.ts` with tests. The fatigue rating is PlanMyPeak's own and
  is never worked out in the extension. Zero rides past a threshold, or zero rides with
  power, is a dash, not 0 W or "Bad".
- **Charts.** Inline SVG placed by shares of the plot, with text and dots at fixed size, so
  they follow the panel's width without script. The energy system picked on Daily peaks
  is in memory only.
- **Left out.** The analysis's other charts (new bests, weekly peaks, the fatigue curves
  and loss chart, the model's contribution, residuals and history) and its range picker.
- **Visible by default.** Under decision 10 a new section is shown until hidden, so every
  panel open now sends three more reads unless the coach hides those sections.
- **Not yet confirmed against real data.** The routes answer 401 unauthenticated on
  staging and production; whether they take the PlanMyPeak athlete id the panel holds is
  checked in task 5b.12. A 404 shows the section's error and no other id is tried.

### 12. Following the workout open on the calendar

TrainingPeaks opens a workout in a dialog and leaves the URL on the athlete's calendar, so
the tab URL cannot say which workout is open. Observed on 2026-12-17:

- Opening a workout sends `GET /fitness/v6/athletes/{athleteId}/workouts/{workoutId}`
  (then `…/details` and others). The dialog's own arrows send it again for the next one.
- Closing the dialog sends nothing.
- The dialog is rendered inside a `.quickViewContainer` element that stays in the page
  and is empty while nothing is open.

Decisions:

- **Two signals, both required.** The main-world interceptor posts the two ids of that
  exact GET (a new matcher beside the capture matcher; the response is never read). A new
  TrainingPeaks-only isolated content script, `workoutViewWatcher.ts`, watches the dialog.
  A workout is "open" only while the dialog is on screen and a request for it arrived
  within 3 seconds before the dialog, or while it is up. A request alone is a background
  read; a dialog alone is an unknown workout; a dialog reopened later does not reuse the
  previous workout. Each of those reports nothing, and the panel stays on the athlete.
- **A port from the panel to its own tab.** The panel calls `tabs.connect(tabId)`; the
  watcher answers with the current state and each change. No runtime message, nothing in
  the service worker, nothing stored. The watcher serves a port only when it was opened
  by this extension from a page that is not a tab's content. When the tab reloads the
  port closes (nothing open) and the panel connects again once the tab has loaded.
- **The panel checks the athlete.** A workout is shown only in the `athlete` state and
  only when its athlete id equals the athlete in the tab URL.
- **"Back to athlete"** holds until that workout is closed or another is opened.

### 13. What the activity view shows

The coach asked for four things PlanMyPeak already has for an activity: the coach
feedback, aerobic decoupling, the repeats of the same effort within the ride, and the
comparison with earlier rides of the same session.

- **Three reads on the main backend**, by activity id: the review (the activity, the
  feedback and decoupling in one answer), the efforts and the comparison. All passive
  `GET`s like the athlete reads; no polling and no writes (no regenerate, no choosing
  between feedback versions).
- **PlanMyPeak names the activity for a TrainingPeaks workout id.** The resolve message
  carries the resolved athlete and asks
  `GET /backend/athletes/{athleteId}/activities/lookup/training-peaks/{workoutId}`,
  which answers `{ activityId }` only for an activity synced from exactly that workout
  and belonging to that athlete, and 404 otherwise (another athlete's workout, a hidden
  activity, more than one match). A 404 is "not available"; any other failure is
  "unavailable" with a retry, and is reported as `activity_lookup`. In local-target
  builds the development mock answers first (one activity, from the same ignored file as
  the athlete pair, optionally tied to one workout). Listing the athlete's activities and
  filtering by provider workout id was considered and not built: it needs a date the page
  never gives us.
- **The activity must be this athlete's.** The review is refused in the background unless
  its athlete is the resolved one, and the other two reads are sent only after it passed.
  With a mock that maps any workout to one activity this is what keeps a ride from
  showing under the wrong athlete.
- **The review is projected in the background.** Its body carries the full sample
  streams; the panel gets a dozen fields.
- **Tolerant per block, strict on identity.** The response shapes were taken from what
  the PlanMyPeak page uses, not verified field by field against a live answer, so each
  block is parsed on its own and falls back to "nothing" without failing the others.
- **Same rules as PlanMyPeak's activity page**, in one UI-free module: repeats are efforts
  of one zone within 10% of the shortest moving time; decoupling tiers at 0, 5 and 10%;
  this ride against the mean of the earlier ones with a 2% noise band. The coach's own
  edit of the feedback is shown as plain text, never interpreted as markup.
- **A typed activity id, in development only.** Looking at a second activity meant
  editing the ignored file and rebuilding, so a local-target build has a field on the
  activity view. The typed id lives in the panel's state (not stored, no message of its
  own), is offered on staging and local only, and replaces only the "which activity"
  answer: the review's athlete check still applies. Distribution builds are compiled
  without it. No such field exists for the athlete.
- **Drawn as PlanMyPeak draws it.** Every activity card uses the layout, wording, order
  and colours of PlanMyPeak's activity review, without the actions the panel does not have
  (edit, revert, generate, regenerate, choose a version):
  - coach feedback: heading with its badge ("Cached" / "Coach edit"), narrative, then
    Strengths, Areas for Improvement, Action Items and Segment Notes, each with its icon;
  - aerobic decoupling: the signed value large and toned, a direction pill, EF first →
    second half, duration and confidence, then "Lower is better" and the three-band track
    (under 5%, 5-10%, above 10%) with a marker;
  - similar efforts: one row per metric (range, a line scaled to its own range, first →
    last, change toned good / watch / bad and untoned inside 2%), a metric picker, a hover
    read-out and a table toggle;
  - progress comparison: the description, the verdict panel (or a pending panel) beside
    the four headline numbers with their bars, the trend across the rides (normalised
    power and average heart rate by default, each line on its own range), the read-out
    with "What improved" and "Next time", then the session detail table;
  - compliance: a score tile beside a coach-only note, the ride's indoor/outdoor
    classification and the summary, under the time of the analysis;
  - activity profile, under the coach feedback: the planned workout as zone bars (each
    step as long as planned and as high as its top target, coloured by the ride's zone
    holding the middle of its target, with a "Planned zones" legend), power, heart rate,
    cadence (with its planned band), elevation (a filled silhouette) and temperature over
    time with legend toggles (power, heart rate and cadence on at first), the FTP as a
    dashed line, watts and bpm axes, a hover read-out and the smoothing slider (off to 60 s,
    30 s at first). The streams are cropped to where power was produced and start at the
    plan's start. Detected segments, where PlanMyPeak offers them (a performance report with
    any, a compliance report scoring 6 or more), are a toggle: dashed boundaries and hatched
    stops on the plot, the PLAN and RIDE lanes above it (each planned step, each detected
    part with the steps it matched, a ribbon from one to the other, a repeated block too
    dense to draw rep by rep as one "{steps} · {n}×" bar, hovering lighting the match on
    both lanes and the plot), the "On plan time / Matched to ride" switch that moves the
    planned bars to where each step was ridden, and a table of step (or kind, for a
    ride-only report), start, duration, average power and confidence under it. The plan
    lane comes from the planned workout's structure, unrolled as PlanMyPeak places it in
    time (blocks repeated, time-based steps only, power target in the middle of its range,
    a share of the FTP when given as one); a merged detection's ride time is shared among
    its steps by planned length. The review body carries the ride's
    samples and the full analysis; the background averages the samples into 5-second
    buckets (wider for long rides, at most 2000) and sends only the five channels, the
    planned steps' durations, targets and zones, the FTP, the zone names and the detected
    segments and the planned workout's steps, so the panel never receives the recording.
    The planned bars come from the analysis once it exists, otherwise from the planned
    workout. PlanMyPeak leaves the lanes out of its own phone layout; the panel draws them
    because the coach asked for them, with the lane names above each lane instead of in a
    side gutter. Not drawn: zooming (so a set bar does not zoom when clicked), selection
    statistics, zone colours on ride-only detections and the grouped detail table with
    expandable sets; average power in the table is taken from the buckets.
    The panel is usually narrower than PlanMyPeak's page, so cards show the narrow form of
    the same layout (stacked columns, rows wrapping). The coach's edited feedback is shown as
    plain text, not rendered as markdown, and its editor is not named (that needs another
    read); the trend has no axis labels or hover read-out and the session table has no
    column picker.
- **Six more sections** in the coach's section list (compliance and the activity profile
  come from the review answer and cost no read), so each can be hidden and a hidden one is not
  requested.
- **Fragile by nature.** The dialog is recognised by TrainingPeaks' markup. If that
  changes, the panel no longer follows workouts and stays on the athlete view.

## Risks / Trade-offs

- **Relayed click may not count as a user gesture** → Task group 1 is a spike that proves
  chip → message → `sidePanel.open` works in a built extension. If it does not, the chip
  becomes a hint that points at the popup entry and the command, which open the panel from
  an extension page directly.
- **Spike results so far (task group 1, 2026-12-16, Brave, unpacked build)** → observed:
  a `?tabId=` query set through `sidePanel.setOptions` is readable by the panel page and
  `tabs.get` returns that tab's URL; a message from the panel page arrives with no
  `sender.tab`, with the panel page's own URL as `sender.url`; fragment changes reach
  `tabs.onUpdated` in the background with the new URL. Two routes were seen that carry no
  athlete: `#calendar/blank` and a transient `#calendar/athletes/undefined` during
  start-up. Not yet observed: the chip click opening the panel (1.2), and the id
  comparison (1.1), which moves to the release gate now that development uses the lookup
  mock.
- **Three browser behaviours were assumed** → the same spike checks that
  a fragment change reaches `tabs.onUpdated` with the new URL, that a `?tabId=` query on
  the panel path survives `setOptions`, and that a message sent from the side-panel page
  arrives with no `sender.tab`. The "extension pages only" rule in decision 3 depends on
  the last one; if it does not hold, the handlers gate on the sender URL being the
  extension's own panel page instead.
- **The URL id may not be the id PlanMyPeak stores** → checked first, and without waiting
  for the lookup endpoint: PlanMyPeak's athlete roster response already lists each
  athlete's TrainingPeaks identity, so one linked athlete's stored id is compared with the
  id in their TrainingPeaks calendar URL. If they differ, every athlete would read "not
  linked", which is safe but useless, and the design stops here.
- **Only one TrainingPeaks route shape is known** → an unrecognised route shows "open an
  athlete's calendar". That costs a missing panel, not wrong data, so it fails soft; new
  shapes are added to the one helper.
- **`sidePanel` permission may prompt on update** → Chrome's permission list shows no
  warning for `sidePanel`, and only a permission with a warning disables an extension on
  update. A packed-build update test (task 1.4, 2026-12-16, Brave) showed no permission
  dialog, but it is not conclusive: the browser disables any packed extension that is not
  from its store, so the update could not be seen enabled. The spike instead compares the
  warnings the browser computes for the manifest with and without the permission. The
  release note still says what the permission is for.
- **Panel data is a snapshot** → sections refetch on panel focus and when the tab's athlete
  changes; there is no live push. A manual refresh control is included.
- **Chip sits in TrainingPeaks' page** → it is one fixed-position element in a shadow root
  with no data; if TrainingPeaks' layout makes it obstructive, the coach can dismiss it
  for good.
- **Built against the mock, released only once the real endpoint is in production**
  → released earlier, every athlete reads "not linked". The extension treats a 404 from a
  missing route the same as an unlinked athlete, so the release order is a usefulness
  concern, not a safety one.
- **The real lookup is exercised late** → everything before release is verified against
  the mock, which never sends the lookup request. The lookup's parsing is covered by
  unit tests against the documented shape, the path sits in one constant, and the manual
  integration check is repeated against the real endpoint before release (task 6.5). If
  the final response shape differs, the schema and that constant are the only edits.
- **A dev mock is a way to show a chosen athlete** → it exists only in local-target
  builds against the staging and local environments, is fixed when the bundle is built,
  and cannot be set by a message or a page. PlanMyPeak still scopes the two data reads to
  the signed-in coach, so a mapped id the coach cannot see yields errors, not data.

## Open Questions

- Which other TrainingPeaks routes carry an athlete id (dashboard, home with an athlete
  selected)? Only the calendar route is specified until others are observed.
- Should the chip be on by default, or opt-in from Settings? The design assumes on by
  default with permanent dismissal.
- Default key binding for the command, or leave it unbound for the coach to set?
