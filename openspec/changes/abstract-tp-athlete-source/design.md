# Design

## Context

Today one parser, `parseTrainingPeaksAthleteRoute(url)`, answers "which athlete does this
tab show?". Its consumers:

| Consumer                                               | Uses                                                           | Effect of this change                                                             |
| ------------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `useTabAthlete` → `useAthletePanel`                    | `tabAthlete` for the gate and query keys                       | Calls the resolver instead; same shape, so keys and gates are unchanged           |
| `AthletePanel.tsx`                                     | `tabAthlete` for the workout check, sandbox badge              | Unchanged: compares against whichever athlete the resolver returned               |
| `athletePanelChip.ts` (inlined regex, imports nothing) | shows the chip on an athlete route                             | Also shows on bare `#calendar`; still no data or account info in the page         |
| `workoutViewWatcher.ts`                                | the ids of `GET …/athletes/{id}/workouts/{id}` plus the dialog | Unchanged, provided the athlete's dialog sends the same request (open question 2) |
| `athletePanelService`, `OpenAthletePanelButton`        | TrainingPeaks origin only                                      | Unchanged                                                                         |

## Decisions

### 1. A resolver over a URL and an account, not a strategy object per role

```ts
type TrainingPeaksAccount =
  | {
      kind: 'athlete';
      ownAthleteId: string;
      tpEnvironment: TrainingPeaksEnvironment;
    }
  | { kind: 'coach'; tpEnvironment: TrainingPeaksEnvironment }
  | null; // unknown

interface TabAthlete extends TrainingPeaksAthleteRoute {
  source: 'route' | 'self';
}

function resolveTabAthlete(
  url: string | null,
  account: TrainingPeaksAccount
): TabAthlete | null;
```

The rules, in order:

1. Not a TrainingPeaks app origin → `null`.
2. An athlete route (`#{view}/athletes/{id}`):
   - for a coach or an unknown account → `{ id, source: 'route' }`, exactly as today;
   - for an athlete → that id only if it equals `ownAthleteId`, else `null`.
3. The bare `#calendar` route → `{ ownAthleteId, source: 'self' }`, only when the account
   is an athlete **and** the account's TrainingPeaks environment equals the tab's.
   Otherwise `null`.
4. Anything else → `null`.

A pure function is enough here. There are two sources and one shared output, and both
inputs are already available where the answer is needed. A strategy registry would add
indirection without adding a case it handles.

Keeping `route` independent of the account means a coach's panel works as it does today
even when the account reads are slow or fail. Only `self` waits for the account.

### 2. `self` fails closed

A coach can also be on `#calendar`. If `self` resolved for a coach, or for an account of
unknown kind, the panel would show the coach's own id as an athlete. Rule 3 therefore
requires both of these:

- a confirmed athlete account (decision 3);
- matching environments: a sandbox tab never gets an id confirmed against production.

An athlete on someone else's athlete route gets `null` for the same reason.

### 3. PlanMyPeak says "athlete", a self-lookup ties it to the TrainingPeaks user

The account kind comes from **PlanMyPeak**, not from the TrainingPeaks profile. The link
between the two accounts comes from PlanMyPeak's **role-neutral lookup**
(`GET /api/backend/me/lookup/training-peaks/{tpAthleteId}`, final path, not served yet,
in the constant `PLANMYPEAK_ATHLETE_LOOKUP_PATH`). It answers
`200 { athleteId, displayName }` when the id is linked to the caller's own athlete profile
**or** to an athlete the caller coaches, and `404` for everything else.

Because the route also answers for coached athletes, a `200` alone does not mean "this is
me". The equality in step 3 below is what turns it into a self-check, so it is required,
not a safeguard on top. A user who is both coach and athlete is handled by the same rule
(decision 7).

The coach `/athletes/{id}/…` data routes are not reused for athletes. They return
coach-only data, such as draft feedback the coach has not approved. Athlete reads use
PlanMyPeak's `/athlete/me/…` routes in the follow-up.

All of this runs in the background, in one message that takes no arguments,
`RESOLVE_PLANMYPEAK_SELF_ACCOUNT` (`handleResolvePlanMyPeakSelfAccount`). Both accounts
are read from the stored sessions, never from the panel:

1. `/api/backend/me` gives the session's own athlete profile id
   (`readPlanMyPeakSessionAthleteId`), whether or not `coach` is also set. A session with
   no athlete profile (a coach-only account) stops here as `not_athlete`, with no
   TrainingPeaks call.
2. The signed-in TrainingPeaks user id is read (`fetchUser`, `/users/v3/user` `userId`).
   For an athlete, this equals the athlete id in their calendar's requests (confirmed). A
   sandbox TrainingPeaks user is never looked up against production PlanMyPeak.
3. That id is looked up with the role-neutral route only, never the coach-only fallback
   of decision 7. The account is an athlete only when the answer's
   `athleteId` **equals** the `/me` athlete id (`confirmAthleteAccount`, beside
   `resolveAccountMatch` in `accountMatch.ts`). Then `ownAthleteId` = the TrainingPeaks
   user id.

PlanMyPeak alone is not enough. The PlanMyPeak session and the TrainingPeaks session are
separate sign-ins. A coach signed in to TrainingPeaks while a PlanMyPeak athlete session is
stored would be on their own `#calendar`, and the panel would put the athlete's data
beside the coach's calendar. Step 3 catches that: the coach's TrainingPeaks id is not the
athlete's.

| PlanMyPeak `/me`     | Self-lookup of the TrainingPeaks user | Answer                                         |
| -------------------- | ------------------------------------- | ---------------------------------------------- |
| coach                | not sent                              | `not_athlete`                                  |
| athlete              | names the `/me` athlete               | `athlete`, `ownAthleteId` = TrainingPeaks user |
| athlete              | names another athlete, or `404`       | `unconfirmed`                                  |
| athlete              | refused or failed                     | failure (unknown)                              |
| no session or failed | not sent                              | failure (unknown)                              |

Failures are not reported to telemetry. Until PlanMyPeak serves the self-lookup, its
refusal is the normal answer for every athlete.

No id is derived from intercepted request URLs or from the page's HTML. Both show which
calendar is loaded, not whose sessions the extension holds.

`useTabAthlete` asks for the account only while the tab is at `#calendar`, under the
panel's query prefix, so Refresh re-asks. While the question is being asked, a `self`
answer is loading. A `route` answer is never held back.

### 4. The chip shows on both routes

The chip imports nothing and may carry no data, so it cannot know the account kind. It
tests two inlined patterns, the athlete route and the bare `#calendar`, and shows on both
(decided). A test keeps those patterns and the resolver in agreement, the same way the
current regex is kept in step. A coach on their own calendar sees a chip that leads to
"no athlete".

### 5. The open workout needs no change

On an athlete's own calendar, opening a workout sends
`GET https://tpapi.trainingpeaks.com/fitness/v6/athletes/{ownId}/workouts/{workoutId}`
(observed), inside the same `.quickViewContainer` (observed). The existing matcher and the
two-signal rule already cover it. The panel still shows the workout only when its athlete
id equals the tab's athlete, which is now `ownAthleteId`.

### 6. PlanMyPeak reads are the follow-up

After this change, `tabAthlete.source` tells the panel which path it is on. The follow-up
change lets an athlete session through the panel's sign-in gate (and only that gate:
import surfaces keep requiring a coach), and reads from PlanMyPeak's self-scoped
`/athlete/me/…` routes for a `self` athlete (the coach `/athletes/{id}/…` routes stay
coach-only). The confirmed account already carries the athlete's PlanMyPeak id and name.

### 7. A coach who is also an athlete: whose data is decided by the lookup's answer

A user can be a PlanMyPeak coach and have their own athlete profile. The URL and the role
do not say whether a calendar is theirs; the lookup's answer does:

- **The panel's lookup is role-neutral for everyone.** `RESOLVE_PLANMYPEAK_ATHLETE` (the
  coach view, `#…/athletes/{id}`) now asks `/api/backend/me/lookup/training-peaks/{id}`,
  which answers for the caller's own athlete as well as coached ones. A coach whose own
  calendar is shown under an athlete route now resolves to their own athlete instead of
  "not found".
- **`/me` is read for its athlete profile whatever `coach` says** (decision 3, step 1).
  The `coach: null` test was a stand-in for "is an athlete"; the equality with the lookup
  is the real check, so dropping the stand-in loses nothing. A coach-only session still
  stops at step 1.
- **Whose data it is decides which routes are read (follow-up).** When the resolved
  PlanMyPeak athlete equals the session's own athlete, the panel reads PlanMyPeak's
  `/athlete/me/…` routes, which return approved data only. Otherwise it reads the coach
  routes as today. A coach looking at their own rides then sees what an athlete sees, not
  their own unapproved drafts. This change does not read any data, so the rule is recorded
  here and built in the follow-up.

**Transitional fallback.** The role-neutral route is not served yet. Until it is, a `404`
or a refusal from it on the coach view is followed by the coach-only lookup
(`PLANMYPEAK_COACH_ATHLETE_LOOKUP_PATH`), whose answer is returned, so coaches keep
working. A malformed `200` is not followed: the route exists and broke, which is a
failure. The own-calendar path never falls back. Both answers are PlanMyPeak's own, so
nothing is guessed. The fallback and its constant are removed once the route is deployed
everywhere (task 6.1).

## Open questions

1. **Backend: the role-neutral lookup is not served yet.** The coach lookup refuses athlete
   sessions (`403`, "An active coach profile is required", observed on production for both
   the athlete's own id and another id), and opening coach routes to athletes would expose
   coach-only data. PlanMyPeak is adding
   `GET /api/backend/me/lookup/training-peaks/{tpAthleteId}` (final path) and the other self-scoped reads. Until the self-lookup is served, every
   athlete account is unknown and `self` never resolves. Blocks the athlete path, not the
   seam.
2. **A coach's own calendar in TrainingPeaks.** Is it bare `#calendar` (the `self`
   path) or `#calendar/athletes/{id}` (the `route` path, resolved by the role-neutral
   lookup)? If it is the route, is that id the coach's TrainingPeaks `userId`? This does
   not change decision 7, only which path a dual-role user takes.
3. **Other athlete-own routes.** Only bare `#calendar` was observed. Dated or other views,
   such as `#calendar/{date}` and `#home`, stay "no athlete" until they are observed.

## Resolved

- A dual-role `/me` answers `roles: ["athlete", "coach"]` with both `athlete` and `coach`
  at the top level, and its `athlete.id` is the id the role-neutral lookup returns for the
  user's own TrainingPeaks id (PlanMyPeak, covered by its tests). A TrainingPeaks id linked
  to more than one athlete record answers `404`, which the extension reads as "unknown".

- `/api/backend/me` for an athlete (observed on production; values invented):
  `{ "userId": "<uuid>", "roles": ["athlete"], "athlete": { "id": "<uuid>", "firstName", "lastName", "email", "timeZone", "coach": { "firstName", "lastName" }, … }, "coach": null }`.
  The top-level `coach: null` is present, and the athlete profile carries no TrainingPeaks
  id, which is why decision 3 uses a lookup. Only `athlete.id` is read; the name, email
  and the nested `coach` are not.

- For an athlete account, the TrainingPeaks `userId` equals the athlete id in their own
  calendar's requests.
- The workout request and dialog on an athlete's own calendar match the coach's (decision 5).
- The chip shows on bare `#calendar` for everyone (decision 4).

## Risks

- `self` depends on four reads (PlanMyPeak `/me`, the TrainingPeaks profile, the
  self-lookup, the tab URL).
  If any fails, an athlete sees "no athlete", which is the fail-closed outcome.
- Coaches see the chip on their own calendar, leading to "no athlete".
