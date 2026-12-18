# Tasks

## 1. Inputs

- [x] 1.1 Record in design.md the athlete-route bodies, whether the own review carries `activity.athleteId` (yes), and whether the athlete routes answer a coach who is also an athlete (yes)
- [ ] 1.3 (done 2026-12-18: activity lookup; own training load via the athlete weekly summary's daily fitness; own power reads via the performance app by own id, refusals shown as not served) When PlanMyPeak approves and serves athlete training load, activity lookup and power reads, add their path constants and tests
- [ ] 1.2 Agree the copy (drafted in `ATHLETE_PANEL_STRINGS`: `NOT_SERVED`, `ACTIVITY_NOT_SERVED`, `SIGN_IN_*`, `NO_ATHLETE_*`; awaiting sign-off) for the "not available yet" notice and the athlete sign-in state

## 2. Gate and own-calendar resolution

- [x] 2.1 Failing tests in `tests/unit/hooks/useAthletePanel.test.tsx`: an athlete session (`isNotCoachAccount: true`) passes the gate; `null` stays loading; no session still asks to sign in; the import gate (`usePlanMyPeakAccountMatch`) is unchanged
- [x] 2.2 Implement the panel gate in `useAthletePanel`; verify, and verify no import surface reads it
- [x] 2.3 Failing tests: a `self` tab athlete carries the confirmed PlanMyPeak athlete, and `useAthletePanel` resolves from it without sending `RESOLVE_PLANMYPEAK_ATHLETE`; query keys still carry both environments and both ids
- [x] 2.4 Implement in `trainingPeaksTabAthlete.ts`, `useTabAthlete.ts`, `useAthletePanel.ts`; verify

- [x] 2.5 An athlete session (no coach profile) resolves a coach route only for its confirmed own TrainingPeaks id: found in testing that a TrainingPeaks sandbox coach's tab showed the PlanMyPeak athlete's data, because the account-match gate compares coach profiles only

## 3. Own or coached routes in the background

- [x] 3.1 Failing tests for the session-athlete cache: read from `/me` once per subject and environment, dropped on a token subject change, an environment switch and after `PANEL_STALE_MS`; never written to storage
- [x] 3.2 Implement it beside the panel handlers; verify
- [x] 3.3 Failing handler tests, per read: own id → athlete route only; other id → coach route only; `/me` failure → failure with no coach request; own read with no served route → `NOT_SERVED`, not reported
- [x] 3.4 Add the athlete route constants and the own/coached choice to the handlers and API client; the own profile comes from the cached `/me` `athlete` (only `id` and `timeZone` kept), every other own body uses the coach schema; verify
- [x] 3.5 Activity view: own review, efforts and comparison through the athlete routes, with the resolved-athlete guard kept; tests for own and coached, including a review with null `feedback` and a comparison with null `comparison`; while the own activity lookup is not served, the whole own activity view shows the notice

## 4. Panel

- [x] 4.1 Failing component tests: a `NOT_SERVED` section shows the notice without retry while other sections show data
- [x] 4.2 Implement the section state and copy; verify

## 5. Docs and checks

- [x] 5.1 `PLANMYPEAK_INTEGRATION.md` (athlete routes, the own/coached rule), `CLAUDE.md` side panel rules
- [x] 5.2 `make check`, `make test-unit`, `make build`; record results (2026-12-18: `make check` passed; `npm run test:unit -- --exclude '.tmp/**'` 169 files, 2706 passed, 3 skipped (the exclude keeps out another session's worktree under `.tmp/`, whose tests run against this tree's `src`); `npm run build:bundle` OK, run without the `prebuild` version bump)
- [ ] 5.3 With the role-neutral lookup on staging or local: open the panel as an athlete on their own calendar and as a coach on a coached athlete; record which sections show data
