# Proposal

## Why

The athlete side panel learns two things from TrainingPeaks: which athlete the tab is
showing and which workout is open. Both rules were written for a coach. The athlete comes
from the URL `#{view}/athletes/{id}`, and a coach is the only TrainingPeaks user who sees
that route.

An athlete viewing their own calendar is at `https://app.trainingpeaks.com/#calendar`.
That URL has no id, so the panel says "no athlete" before PlanMyPeak is ever asked. The
workout dialog is the same element for both roles (`.quickViewContainer`), so the open
workout can be watched the same way for both.

To support athletes, the question "which athlete does this tab show?" needs more than one
way to be answered, chosen by who is signed in to TrainingPeaks. It also has to stay one
rule that the panel, the popup and the chip all share, not a second copy beside the first.

## What Changes

- **One resolver, two sources.** A UI-free function decides which TrainingPeaks athlete a
  tab shows from the tab URL plus the signed-in TrainingPeaks account. It returns the
  same `{ tpAthleteId, tpEnvironment }` as today, plus the `source` it used:
  - `route`: the coach view. `#{view}/athletes/{id}` behaves exactly as it does today.
  - `self`: the athlete's own calendar. The bare `#calendar` route resolves to the
    signed-in account's own athlete id, and only when TrainingPeaks has confirmed that
    account is an athlete.
- **PlanMyPeak says whether the account is an athlete; a self-lookup ties it to
  TrainingPeaks.** `/api/backend/me` already tells an athlete from a coach and gives the
  athlete's PlanMyPeak id. The background reads the signed-in TrainingPeaks user id (for an
  athlete, the same as their calendar's athlete id) and asks PlanMyPeak's athlete
  self-lookup about it. The account counts as an athlete only when the answer names the
  same PlanMyPeak athlete as `/me`. Anything else is "unknown", and an unknown account
  never resolves `self`. Coach routes are not opened to athletes.
- **A coach who is also an athlete is supported by the same check.** `/me` is read for its
  athlete profile whether or not `coach` is set, and the panel's lookup on the coach view
  becomes the role-neutral one, so a coach's own athlete resolves too. While the
  role-neutral route is not served, the coach view falls back to the coach-only lookup.
  Which data routes to read (own: `/athlete/me/…`; coached: the coach routes) is decided in
  the follow-up by whether the resolved athlete is the session's own.
- **The open workout is checked against the resolved athlete, whatever the source.** An
  athlete's own calendar sends the same `GET …/athletes/{id}/workouts/{id}` inside the same
  `.quickViewContainer`, so the watcher and its two-signal rule are unchanged. The panel keeps comparing the workout's athlete id
  with the tab's athlete, which is now the resolver's answer.
- **The chip** also appears on the bare `#calendar` route, for every account. It cannot
  know the account kind, because it imports nothing and carries no data. A coach on their
  own calendar who opens it sees "no athlete".

Nothing changes for a coach on an athlete route: same id, same query keys, same gates.

Out of scope, in a follow-up change once the backend answers:

- athlete sign-in (today an athlete session is "not a coach");
- reading the athlete's data from PlanMyPeak's self-scoped `/athlete/me/…` routes;
- the athlete version of the account check.

The `self` source is built and tested here, but the panel cannot show an athlete their data
until that change lands, because the PlanMyPeak gates still require a coach.

## Capabilities

### Modified Capabilities

- `tp-athlete-context`: the tab's athlete is resolved from the URL and the signed-in
  TrainingPeaks account, with a `self` source for an athlete's own calendar.

## Impact

- New: `src/utils/trainingPeaksTabAthlete.ts` (the resolver);
  `src/utils/trainingPeaksAthleteRoute.ts` stays as the `route` parser it calls.
- Changed: `src/schemas/planMyPeakApi.schema.ts` (the athlete profile's PlanMyPeak id,
  parsed tolerantly), `src/hooks/useTabAthlete.ts` (feeds the account in), `src/content/athletePanelChip.ts`
  (inlined route test), and the tests for each.
- Backend dependency: PlanMyPeak's athlete self-lookup
  (`/api/backend/me/lookup/training-peaks/{id}`, role-neutral, not served yet). Until it does, the `self` source never resolves; the seam still lands.
- Unchanged: `src/schemas/user.schema.ts`, `useAthletePanel` gates, query keys, `workoutViewWatcher.ts`,
  `athletePanelService` (enables the panel per TrainingPeaks origin, not per route),
  `OpenAthletePanelButton`, every background PlanMyPeak read.
- No new permission, message type, storage key or telemetry event.
