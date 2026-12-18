# Proposal

## Why

`abstract-tp-athlete-source` taught the side panel to find an athlete on their own
TrainingPeaks calendar, but the panel still shows nothing there. Two things stop it:

- **Sign-in.** The panel loads data only for a coach session (`isAuthenticated`). An
  athlete's session is recognised (`isNotCoachAccount`) but stops at the sign-in screen.
- **Reads.** Every panel read goes to a coach route (`/api/backend/athletes/{id}/…`,
  `/api/backend/activities/{id}/…`). PlanMyPeak refuses those for an athlete, and must:
  the coach versions carry coach-only data, such as draft feedback the coach has not
  approved. An athlete's own data is served by `/api/backend/athlete/me/…`.

The same gap affects a coach who is also an athlete, looking at their own calendar: the
coach routes would show them their own unapproved coach drafts as if they were the
athlete's.

## What Changes

- **The panel accepts an athlete session.** The sign-in gate lets through a PlanMyPeak
  session that is a coach **or** a recognised athlete. Only the panel changes: imports,
  the overlay and captured-workout sends stay coach-only.
- **Own data comes from the athlete routes, decided in the background.** Every panel
  read keeps its `athleteId` argument. The background compares it with the session's own
  athlete (`/me` `athlete.id`, held in memory only) and reads `/athlete/me/…` when they
  are equal, the coach route otherwise. The panel never says which; it cannot make the
  background read someone's own routes for another athlete's id.
- **No second lookup on the own calendar.** A `self` tab athlete is already resolved by
  `RESOLVE_PLANMYPEAK_SELF_ACCOUNT`, which returns the PlanMyPeak athlete id and name;
  the panel uses that instead of `RESOLVE_PLANMYPEAK_ATHLETE`.
- **Own reads PlanMyPeak does not serve yet show "not available yet".** Training load, the
  workout → activity lookup and the power reads have no athlete version yet. For a
  person's own data those sections show a fixed notice instead of an error, and are not
  reported to telemetry. They start working when PlanMyPeak adds the routes, with no
  extension change beyond their paths.
- **The account-mismatch gate is unchanged.** For an athlete session there is no coach to
  compare; the own-calendar check (`confirmAthleteAccount`) is what ties the TrainingPeaks
  and PlanMyPeak sign-ins together.

## Capabilities

### Modified Capabilities

- `athlete-side-panel`: the panel opens for athlete sessions and shows a person's own
  data from PlanMyPeak's athlete routes.

## Impact

- `src/hooks/useAthletePanel.ts` (gate; `self` resolution), `src/hooks/useTabAthlete.ts`
  and `src/utils/trainingPeaksTabAthlete.ts` (carry the confirmed PlanMyPeak athlete),
  `src/hooks/useActivityPanel.ts` (activity reads for own data).
- `src/background/athletePanel/handlers.ts`, `src/background/api/planMyPeak.ts`: the
  own/coached route choice, the session-athlete cache, the athlete route paths (one
  constant each).
- Schemas for any athlete route whose body differs from the coach one
  (`src/schemas/planMyPeakAthlete.schema.ts`, `planMyPeakActivity.schema.ts`).
- `src/sidepanel/` (the "not available yet" notice), `src/utils/uiStrings.ts`.
- Docs: `PLANMYPEAK_INTEGRATION.md` (athlete routes), `CLAUDE.md` (side panel rules),
  the privacy documents only if a telemetry field changes (none planned).
- Backend dependency: the role-neutral lookup (for the own calendar) and, per section,
  the athlete routes. Response shapes are requested from the PlanMyPeak side; tasks that
  need them are marked.
