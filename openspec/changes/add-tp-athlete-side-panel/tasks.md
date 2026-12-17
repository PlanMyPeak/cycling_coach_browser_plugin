# Tasks

## 1. Spike: prove the two assumptions

- [x] 1.1 Compare one linked athlete's TrainingPeaks identity, as listed in PlanMyPeak's athlete roster response, with the id in that athlete's TrainingPeaks calendar URL; verify they are equal and record the result in design.md (no endpoint or code needed; if they differ, stop and revisit the design)
- [ ] 1.2 In a throwaway branch, add the `sidePanel` permission and a blank panel page, send a message from a content-script click on TrainingPeaks and call `sidePanel.open({ tabId })` synchronously in the `onMessage` listener; verify in a built extension that the panel opens, and record the result in design.md (Risks)
- [x] 1.3 In the same branch verify and record three behaviours: a fragment change on TrainingPeaks reaches `tabs.onUpdated` with the new URL; a `?tabId=` query on the panel path set through `sidePanel.setOptions` is readable by the panel page; a message sent from the panel page arrives with no `sender.tab`
- [ ] 1.4 Load the built extension as an update over the current release and note whether Chrome shows a permission prompt for `sidePanel`; record it in design.md

## 2. Athlete route helper

- [x] 2.1 Write failing tests in `tests/unit/utils/trainingPeaksAthleteRoute.test.ts` for every scenario of "Athlete is recognised from the TrainingPeaks URL" (calendar URL, trailing segments, no athlete, non-numeric id, foreign origin, sandbox origin)
- [x] 2.2 Implement `src/utils/trainingPeaksAthleteRoute.ts` returning `{ tpAthleteId, tpEnvironment } | null`; verify the tests pass

## 3. PlanMyPeak reads in the background

- [x] 3.1 Add Zod schemas for the lookup, training-load and weekly-summary responses in `src/schemas/planMyPeakAthlete.schema.ts` with tests covering valid, `available: false`, extra fields ignored and missing athlete id rejected; verify with `make test-unit`
- [x] 3.2 Write failing tests in `tests/unit/background/api/` for three API functions: lookup success, lookup 404 → "not linked", lookup error → "unavailable", training load picks the last non-projected day, training load `no_seed`, week totals from `weeks=1`
- [x] 3.3 Implement the three functions in `src/background/api/planMyPeak.ts` through `apiRequest`, with the lookup path built from a single constant in `src/utils/constants.ts` (the path is not final); verify the tests pass and that the path is spelled nowhere else in `src/`
- [x] 3.4 Write failing tests in `tests/unit/background/messageHandler.athletePanel.test.ts`: each of the three messages is refused from a sender with a `tab`, served from an extension page, and the lookup is refused for sandbox × production without a fetch
- [x] 3.5 Add the three message types to `src/types/index.ts` and their handlers to `src/background/messageHandler.ts`; verify the tests pass
- [x] 3.6 Add tests that a panel read with no usable credential returns `NO_TOKEN` without opening a tab, and that a 401 removes only the rejected token; verify they pass
- [x] 3.7 Document the lookup request and response shape in `PLANMYPEAK_INTEGRATION.md` without naming backend internals, marked as provisional until the endpoint exists; verify it matches the schema from 3.1
- [x] 3.8 Extend `tests/unit/background/messageHandler.siteControl.test.ts` to assert none of the new message names is in `PING.supports` or served by the site-control router; verify it passes
- [x] 3.9 Write failing tests for the new health event: reported from each of the three handlers on a non-404 failure and on a schema failure, not reported for a lookup 404 or `NO_TOKEN`, carries only `operation`, `failureCode` and `httpStatus`, is throttled, and is never awaited by the handler
- [x] 3.10 Add `extension_athlete_panel_read_failed` to `src/types/telemetry.types.ts` and `THROTTLED_EVENTS`, report it from the three handlers, and list the event and its fields in `PRIVACY.md` and `docs/PRIVACY_AND_PERMISSIONS.md` in the same commit; verify the 3.9 tests and the existing telemetry tests pass
- [x] 3.11 Write failing tests for the dev-only lookup override in `tests/unit/services/athleteLookupOverride.test.ts`, loading the modules per build like `distributionConnections.test.ts`: a local-target build on staging or local saves and returns a typed id; the key separates PlanMyPeak environment, TrainingPeaks environment and athlete; production selected returns nothing and refuses to save; a production build returns nothing with a stale mapping in storage and refuses to save; an invalid id (empty, too long, other characters) is refused; saving empty removes the mapping; only `chrome.storage.session` is written
- [x] 3.12 Implement `src/services/athleteLookupOverride.ts` and the availability constant in `src/utils/constants.ts`; verify the 3.11 tests pass
- [x] 3.13 Write failing handler tests: with a typed id `RESOLVE_PLANMYPEAK_ATHLETE` resolves without a fetch, with the placeholder display name and `source: 'override'`; an athlete without one reaches the real lookup; the sender gate and the sandbox × production refusal still win over a typed id; a production build with a stale mapping still calls the real lookup
- [x] 3.14 Apply the override in the `RESOLVE_PLANMYPEAK_ATHLETE` handler immediately before the lookup call; verify the 3.13 tests pass
- [x] 3.15 ~~Document the lookup mock for developers~~ Superseded by 5b.19d: the mock was removed

## 4. Side panel page

- [x] 4.1 Add `src/sidepanel/index.html` and `main.tsx`, the Rollup input in `vite.config.ts`, and the `sidePanel` permission and `minimum_chrome_version` in `public/manifest.json`; verify `make build` emits the page and the manifest validates
- [x] 4.2 Write failing hook tests for `useTabAthlete(tabId)`: initial URL, fragment change via `tabs.onUpdated`, navigation to no athlete
- [x] 4.3 Implement `src/hooks/useTabAthlete.ts`; verify the tests pass
- [x] 4.4 Write failing hook tests for `useAthletePanel`: every state of the design's state machine, including a late answer for a previous athlete not being exposed
- [x] 4.5 Implement `src/hooks/useAthletePanel.ts` on a non-persisted `QueryClient`, reusing `usePlanMyPeakAccountMatch` and `useMyPeakAuth`; verify the tests pass
- [x] 4.6 Write component tests for the panel: resolved athlete, not linked, unavailable with retry, sign-in, mismatch, no athlete, one section failing while the other renders, warm-up note, training load unavailable
- [x] 4.7 Implement `src/sidepanel/` components with display-only rounding and the "Open in PlanMyPeak" link built from `getPlanMyPeakAppUrl()`; verify the component tests pass
- [x] 4.8 Add a test that no athlete name, id or data is written to `chrome.storage` during a panel session, and that a session resolved through the dev-only lookup override writes only the typed id and only to `chrome.storage.session`; verify it passes
- [x] 4.9 Add an "Athlete Side Panel" section to `CLAUDE.md` with the key files and the rules to preserve (extension pages only, no persistence, no data in the TrainingPeaks page, fail closed on resolution, health events without athlete data and none for normal use), and update the project structure listing; verify every named file exists
- [x] 4.10 Write failing tests that a panel render crash shows the error state and sends `REPORT_UI_ERROR` with surface `side-panel` and no other field, and that the background accepts `popup` and `side-panel` and ignores any other surface; extend `tests/unit/background/messageHandler.telemetry.test.ts`
- [x] 4.11 Wrap the panel in the error boundary, widen the `surface` of `ReportUiErrorMessage` and `UiErrorEvent`, and update the two privacy documents for the widened surface; verify the 4.10 tests pass
- [x] 4.12 Write failing component tests for the override field: offered in the not-linked and unavailable states of a local-target build on staging or local, absent on production and in a production build, saving re-resolves the athlete, an overridden athlete shows the placeholder name with a clear control, an invalid id shows an error and saves nothing
- [x] 4.13 Implement the override field in `src/sidepanel/`; verify the 4.12 tests pass
- [x] 4.14 Dev only: let the panel be used with no TrainingPeaks athlete (panel and popup entry on any tab in local-target builds, typed id shown directly in the `no_athlete` state, in memory only), with hook, page, service and popup tests; verify the production bundle test still passes

## 5. Availability and opening

- [x] 5.1 Write failing tests for a background `athletePanelService`: enables the panel with a per-tab path on TrainingPeaks origins, disables it elsewhere, sweeps open tabs on startup, and is a no-op when `chrome.sidePanel` is undefined
- [x] 5.2 Implement the service and register it in `src/background/index.ts`; verify the tests pass
- [x] 5.3 Write failing tests for `OPEN_ATHLETE_PANEL`: accepted only from a tab on a TrainingPeaks app origin, `sidePanel.open` is called in the same tick as the listener (before `handleMessage` is entered), ignored otherwise
- [x] 5.4 Handle the message in the `onMessage` listener of `src/background/index.ts` ahead of the async router; verify the tests pass
- [x] 5.5 Add `src/content/athletePanelChip.ts` (no imports) and its manifest entry for TrainingPeaks origins only, with tests: shown on an athlete route, hidden otherwise, hidden when dismissed, contains no athlete id or name, its route test agrees with the shared helper on the task 2.1 cases; extend `tests/unit/content/contentScriptRegistration.test.ts`
- [x] 5.6 Add the "Open athlete panel" popup entry and the Settings toggle for the chip, with component tests for visible-on-TrainingPeaks-tab, hidden-otherwise and hidden-without-`sidePanel`; verify they pass
- [x] 5.7 Add the `commands` entry and its listener; verify by test that it opens the panel for the active TrainingPeaks tab and does nothing on other tabs
- [x] 5.8 Add tests that `badgeService.refreshBadge()` output is unchanged and that `openPanelOnActionClick` is never set; verify they pass
- [x] 5.9 Add an "Athlete side panel" section to `README.md` covering what it shows, how to open it and the "not linked" state; verify the described steps against the built extension
- [x] 5.10 Update `PRIVACY.md` and `docs/PRIVACY_AND_PERMISSIONS.md` for the `sidePanel` permission, the chip content script on TrainingPeaks, and what the panel reads from PlanMyPeak and keeps in memory only; verify each statement against the built manifest and the task 4.8 test

## 5b. Dashboard-style content (added on request after the first working version)

- [x] 5b.1 Write tests for a UI-free panel model: athlete-local today, latest day and the day 7 days earlier, 28-day trend, form zones, resting-HR summary, trend path, progress rows, 28-day compliance, 4-week average and the week's date range; implement `src/utils/athletePanelModel.ts`
- [x] 5b.2 Widen the training-load read to the completed days of the last 45 and the weekly read to five weeks with planned totals, distance and work; update the schema, API and handler tests
- [x] 5b.3 Add the athlete-record and daily-wellness reads (extension pages only, `GET`, id validated, `profile` and `wellness` health operations) with schema, API, handler and site-control tests
- [x] 5b.4 Name an overridden athlete from their record and date "today" in the athlete's time zone, with hook tests for the fallbacks
- [x] 5b.5 Build the metric cards with trend lines and the This week card to match the PlanMyPeak athlete dashboard, with component tests; extend the storage test to the new data
- [x] 5b.6 Update `README.md`, both privacy documents, `CLAUDE.md` and `PLANMYPEAK_INTEGRATION.md` for the new reads, the new data and the new health operations
- [x] 5b.8 Add the next-week load check to the This week card (read, handler, hook query keyed by the current week, score tile and reasons), with tests at every layer
- [x] 5b.9 Add the "Athlete panel contents" Settings card: a UI-free section model, the stored list of hidden sections, the panel hiding and not requesting hidden sections, with tests for the model, the card, the panel and the skipped reads; update `README.md`, both privacy documents and `CLAUDE.md`
- [x] 5b.10 Make the panel layout follow its width (container queries on the cards); verify by rendering the built panel at 320, 420, 620 and 1000px with no horizontal overflow
- [x] 5b.11 Add five power sections from PlanMyPeak's power analysis (peaks, daily peaks, power levels, power-duration curve, fatigue resistance): three reads with schema, API, handler, site-control and storage tests, a UI-free power model, formatters, cards and charts with tests, each section in the Settings card; update `README.md`, both privacy documents, `CLAUDE.md` and `PLANMYPEAK_INTEGRATION.md`
- [ ] 5b.12 On staging, with a linked athlete: confirm the power routes accept the PlanMyPeak athlete id and the five sections match the power analysis page for the same athlete and the last 90 days
- [x] 5b.13 Show the TrainingPeaks athlete id from the tab URL at the top of the panel in every state, marking the sandbox environment; component tests
- [x] 5b.14 Replace the typed lookup override with a fixed dev-only lookup mock: one TrainingPeaks/PlanMyPeak athlete pair read from an ignored file at build time, every other athlete "not found"; remove the text field, its session storage and the panel on non-TrainingPeaks tabs; retitle the state "Athlete not found in PlanMyPeak"; service, handler, panel, storage and production-bundle tests; update `README.md`, `CLAUDE.md`, the privacy document, `PLANMYPEAK_INTEGRATION.md`, the design and both specs. Supersedes 3.11 to 3.14, 4.12 to 4.14
- [x] 5b.15 Follow the workout open on the TrainingPeaks calendar: a workout-view matcher and main-world post (ids only), the `workoutViewWatcher` content script pairing that request with the dialog, a port-based `useTabWorkoutView` hook, and a placeholder activity view with "Back to athlete"; matcher, interceptor, watcher, hook, panel and registration tests; update `README.md`, both privacy documents, `CLAUDE.md`, the design and the spec
- [ ] 5b.16 On TrainingPeaks: opening a workout switches the panel to the activity view, closing it returns to the athlete, the dialog's arrows follow to the next workout, reopening the same workout is recognised, and strength, note and metric items either follow or are listed as a known limit
- [x] 5b.17 Activity view content: coach feedback, aerobic decoupling, similar efforts and progress comparison, from three passive activity reads projected in the background, refused unless the activity is the resolved athlete's; an optional activity in the dev mock; four new sections; model, handler, hook, view, mock, bundle and site-control tests; docs, privacy documents, design and spec
- [x] 5b.17b Dev-only field on the activity view to type a PlanMyPeak activity id: in memory, staging and local only, same athlete check, absent from distribution bundles; field, hook, panel and bundle tests; docs, design and spec
- [x] 5b.17c Similar efforts drawn as PlanMyPeak draws it (metric rows, picker, table toggle) and a compliance assessment card from the review answer, with its section; model, handler and view tests; docs, privacy documents, design and spec
- [x] 5b.17d Coach feedback, aerobic decoupling and progress comparison laid out and worded as PlanMyPeak's activity review (headings and icons, decoupling guidance track, verdict panel, headline bars, trend, read-out cards, session detail); model and view tests; design and spec
- [x] 5b.17e Activity profile chart under the coach feedback, as PlanMyPeak draws it: samples bucketed in the background, power, heart rate, cadence and elevation toggles, FTP line, hover read-out, smoothing; its section; model, handler and view tests; docs, privacy documents, design and spec
- [x] 5b.17f Activity profile: planned zone bars with the zone legend and cadence bands, temperature, the streams cropped to where power was produced, and detected segments where PlanMyPeak offers them (plot boundaries and table); model, handler and view tests; docs, privacy documents, design and spec
- [x] 5b.17g Detected-segment PLAN and RIDE lanes above the activity profile with the On plan time / Matched to ride switch, from the planned workout's structure (also the bars of a ride not yet analysed); model, lane model, handler and view tests; docs, design and spec
- [ ] 5b.18 On staging with a linked activity: each of the five cards matches the same activity's page in PlanMyPeak; note any block that comes back empty because the answer has a different shape than expected
- [x] 5b.19 Agree with PlanMyPeak a read that names the activity for a TrainingPeaks workout id, and replace the "not available" answer with it: `PLANMYPEAK_ACTIVITY_LOOKUP_PATH`, the resolve message carries the resolved athlete, 200 names the activity, 404 is "not available", other failures are "unavailable" and reported as `activity_lookup`, sandbox × production is not looked up, the dev mock answers first in local-target builds; handler, distribution, hook and view tests; docs, privacy documents, design and spec
- [x] 5b.19a Remove the dev-only activity id field now that the activity lookup exists: field, hook argument, panel state, tests, bundle markers, docs, design and spec. Supersedes 5b.17b
- [x] 5b.19b Remove the TrainingPeaks athlete and workout ids from the panel; athlete header with a sandbox mark; activity header as PlanMyPeak's activity review opens (title, sport and ride kind pills, date, FTP, duration); model, handler, view and panel tests; spec
- [x] 5b.19c TSS in the activity header, chosen as PlanMyPeak does (resolved load, provider, completed load, planned target), and the date, FTP, duration and TSS on one line that wraps when narrow; model, handler and view tests; docs and spec
- [x] 5b.19d Remove the dev-only lookup mock now that both lookups exist: the mock service, its build constant and build-time injection, the `source` of a resolution, the mock marks, the athlete name read from the athlete's record, the distribution and bundle tests; docs, design, proposal and specs. Supersedes 3.15 and 5b.14
- [ ] 5b.7 Compare the panel with the PlanMyPeak athlete dashboard for the same athlete on staging: every number and caption matches

## 6. Integration checks

- [x] 6.1 Run `make check` and `make test-unit`; verify both pass
- [ ] 6.2 Run `make build-local`, select PlanMyPeak staging, load the extension, and verify manually on TrainingPeaks: chip appears on an athlete calendar, panel opens, a linked athlete shows data that matches the athlete's PlanMyPeak page and any other athlete shows "Athlete not found in PlanMyPeak" with no field, a synced workout opens its activity, switching athletes updates the panel, the toolbar icon still opens the popup
- [ ] 6.3 Verify on a PlanMyPeak page that the import overlay and site-control `PING` behave as before
- [x] 6.4 Run `openspec validate add-tp-athlete-side-panel --strict`; verify it passes
- [x] 6.5 Release gate, once the real lookup endpoint exists: update the path constant and the lookup schema if the final contract differs, complete task 1.1 if it is still open, repeat 6.2 with a production build against the real endpoint (linked athlete resolves with its real name, unlinked athlete shows "Athlete not found in PlanMyPeak", a synced workout opens its activity)

## Workflow follow-up

- Release only once both PlanMyPeak lookup endpoints are in production and task 6.5 has passed.
- Archive the change once released.
