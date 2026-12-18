# Tasks

## 1. Answer the open questions

- [x] 1.1 TrainingPeaks: for an athlete account, `userId` in `/users/v3/user` equals the id in `…/athletes/{id}/workouts/…` on their own calendar (confirmed)
- [ ] 1.2 Backend: PlanMyPeak serves the role-neutral lookup `GET /api/backend/me/lookup/training-peaks/{id}` (path final and already in `PLANMYPEAK_ATHLETE_LOOKUP_PATH`); re-run the browser check and record the result in design.md

## 2. Account input

- [x] 2.1 Tests in `tests/unit/schemas/planMyPeakAthlete.schema.test.ts`: an athlete `/me` yields its PlanMyPeak athlete id only; a coach session, a missing `coach` key, no or a malformed athlete id yield none
- [x] 2.2 `readPlanMyPeakSessionAthleteId` and `PlanMyPeakSelfAccount` in `src/schemas/planMyPeakAthlete.schema.ts`
- [x] 2.3 `confirmAthleteAccount` beside `resolveAccountMatch` in `src/utils/accountMatch.ts`, with tests for every non-confirming case
- [x] 2.4 `RESOLVE_PLANMYPEAK_SELF_ACCOUNT` (no arguments, extension pages only) with `handleResolvePlanMyPeakSelfAccount`, `fetchPlanMyPeakSessionAthleteId` and `lookupPlanMyPeakAthleteRoleNeutral`; tests in `tests/unit/background/athletePanel.selfAccount.test.ts` (tab refused, confirmed, another athlete, `404`, refusal returned without telemetry, coach-only session without a TrainingPeaks call, TrainingPeaks failure without a lookup, sandbox × production without a lookup); added to the site-control "not served" lists

## 3. Resolver

- [x] 3.1 Tests in `tests/unit/utils/trainingPeaksTabAthlete.test.ts` for every scenario of the modified route requirement
- [x] 3.2 `resolveTabAthlete` and `parseTrainingPeaksSelfCalendar` in `src/utils/trainingPeaksTabAthlete.ts` on top of `parseTrainingPeaksAthleteRoute`; existing route tests unchanged
- [x] 3.3 `useTabAthlete` asks for the account only at `#calendar` (query under the panel prefix, shared keys moved to `src/hooks/athletePanelQueryKeys.ts`); hook tests for a route not waiting, `self` loading then resolving, coach/unconfirmed/failure giving none, and a confirmed athlete not resolving another route
- [x] 3.4 `useAthletePanel` and `AthletePanel` tests pass unchanged

## 4. Watcher and chip

- [x] 4.1 Test that the workout-view matcher accepts an athlete's own `GET …/fitness/v6/athletes/{id}/workouts/{id}` (invented ids)
- [x] 4.2 The chip shows on bare `#calendar`; the agreement test compares it with both rules; the built chip still imports nothing

## 5. Coach who is also an athlete

- [x] 5.1 `readPlanMyPeakSessionAthleteId` reads the athlete profile whatever `coach` says; tests for a dual-role session, a coach-only session and a coach with a null athlete
- [x] 5.2 `RESOLVE_PLANMYPEAK_ATHLETE` asks the role-neutral lookup (`PLANMYPEAK_ATHLETE_LOOKUP_PATH`) and falls back to the coach-only one (`PLANMYPEAK_COACH_ATHLETE_LOOKUP_PATH`) on a `404` or refusal, not on a malformed answer; the own-calendar path uses `lookupPlanMyPeakAthleteRoleNeutral` with no fallback; tests for both, a dual-role confirmation, and a coached athlete rejected on the own-calendar path
- [ ] 5.3 Record the answer to open question 2 (a coach's own calendar URL in TrainingPeaks) in design.md; the dual-role `/me` shape is recorded

## 6. After PlanMyPeak serves the role-neutral lookup

- [ ] 6.1 Remove the coach-only fallback and `PLANMYPEAK_COACH_ATHLETE_LOOKUP_PATH`, with their tests and docs

## 7. Docs and checks

- [x] 7.1 `CLAUDE.md` (key files, rule, known limits), `PLANMYPEAK_INTEGRATION.md` (provisional self-lookup), route comment in `trainingPeaksAthleteRoute.ts`
- [x] 7.2 `make check` passed; `make test-unit` 168 files, 2672 passed, 3 skipped; `make build` passed, and the built chip carries `/^calendar$/` and no imports
