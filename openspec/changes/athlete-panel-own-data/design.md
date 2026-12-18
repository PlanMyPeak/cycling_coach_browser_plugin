# Design

## Context

After `abstract-tp-athlete-source`:

- `useTabAthlete` returns a `TabAthlete` with `source: 'route' | 'self'`. A `self` athlete
  exists only when `RESOLVE_PLANMYPEAK_SELF_ACCOUNT` confirmed that the PlanMyPeak session's
  athlete profile and the signed-in TrainingPeaks user are the same person; that answer
  also carries the PlanMyPeak `athleteId` and `displayName`, which `useTabAthlete` currently
  drops.
- `useMyPeakAuth` exposes `isAuthenticated` (a coach session) and `isNotCoachAccount` (a
  real session without a coach profile, from `f0c2c4c`). A coach who is also an athlete
  is `isAuthenticated` and has an athlete profile in `/me`.
- Every panel read is a `RuntimeMessage` carrying a PlanMyPeak `athleteId` (or
  `activityId`), refused from tabs, sent passively. The API client reads coach routes.

Callers of the code changed here, and the effect on each:

| Caller                                                 | Effect                                                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `useAthletePanel` (side panel)                         | Gate accepts athlete sessions; `self` skips the lookup                                           |
| `useActivityPanel` (side panel)                        | Unchanged API; the background picks the route                                                    |
| Popup `AthleteAccountView`, `OpenAthletePanelButton`   | Unchanged                                                                                        |
| Import surfaces (popup export, overlay, captured send) | Unchanged: they gate on `isAuthenticated` and `usePlanMyPeakAccountMatch`, not on the panel gate |
| Site-control channel                                   | Unchanged: no panel message is a site-control type                                               |
| Telemetry `extension_athlete_panel_read_failed`        | Same fields; "not served yet" is not reported                                                    |

## Decisions

### 1. The panel gate is its own, not a change to `isAuthenticated`

`isAuthenticated` means "a coach session" to every import surface. Widening it would let
athlete sessions reach imports. The panel instead accepts
`auth.isAuthenticated || auth.isNotCoachAccount === true`. While `isNotCoachAccount` is
`null` (not yet known) and the session is not a coach's, the panel keeps showing
`loading`, then `sign_in` once validation answers otherwise.

`accountMatchBlocksImport` keeps applying. For an athlete session it reports `unknown`
(no coach profile) and does not block; the own-calendar check is the athlete's
equivalent.

### 2. Own or coached is decided in the background, by equality, per request

A read is for the session's own data exactly when its `athleteId` equals the session's own
athlete (`/me` `athlete.id`). The background decides this for every read; the panel never
passes a "scope".

If the panel chose the scope, a bug or a stale render could send a coached athlete's id
with "own". The athlete routes take no id; they would return the session's own data, and
the panel would draw it under the coached athlete's name. Deciding by equality in the
background makes that impossible: the athlete routes are used only for the id they are
about.

The session's athlete id is read from `/me` and held **in service-worker memory only**,
keyed by the token's subject and PlanMyPeak environment, for at most
`PANEL_STALE_MS`. A worker restart, a token change or an environment switch drops it. It
is never written to storage: nothing about an athlete is persisted.

If `/me` cannot be read, the read fails (fail closed). It does not fall back to the coach
route, because for a coach-and-athlete user the coach route of their own id is the
draft-carrying one.

### 3. Routes, one constant each

Own reads map to PlanMyPeak's athlete routes. The athlete routes authenticate any session
with an athlete profile, including a coach who is also an athlete, and always answer for
that session's own athlete (the same id as `/me` `athlete.id`). An activity that is not the
athlete's answers `404`.

| Panel read                                  | Coach route (today)                                   | Own route                                          | Own body                                           |
| ------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------- |
| profile (time zone)                         | `/athletes/{id}`                                      | none: `/me` `athlete`                              | flat profile, see below                            |
| week                                        | `/athletes/{id}/weekly-summary`                       | `/athlete/me/weekly-summary`                       | same                                               |
| load check                                  | `/athletes/{id}/weeks/{w}/absorption`                 | `/athlete/me/weeks/{w}/absorption`                 | same                                               |
| wellness                                    | `/athletes/{id}/daily-wellness`                       | `/athlete/me/daily-wellness`                       | same                                               |
| activity review                             | `/activities/{a}/review`                              | `/athlete/me/activities/{a}/review`                | same, coaching text withheld                       |
| activity efforts                            | `/activities/{a}/efforts`                             | `/athlete/me/activities/{a}/efforts`               | same                                               |
| activity comparison                         | `/activities/{a}/comparison`                          | `/athlete/me/activities/{a}/comparison`            | same, `comparison` withheld                        |
| training load                               | `/athletes/{id}/training-load`                        | `/athlete/me/weekly-summary?…&dailyFitness=true`   | daily fitness per week; flattened to the same days |
| activity lookup                             | `/athletes/{id}/activities/lookup/training-peaks/{w}` | `/athlete/me/activities/lookup/training-peaks/{w}` | same; every miss is `404` `not_found`              |
| peak power, power model, fatigue resistance | performance API, by athlete                           | performance API, by the own athlete id             | same; refused (401/403/404) until served           |

What the differences mean for the panel:

- **Profile.** There is no athlete read of the profile; `/me` carries it as a flat
  `athlete` object (`id`, `firstName`, `lastName`, `timeZone`, the athlete's own coach's
  name, …), where the coach route wraps it as `{ athlete: { … }, … }`. The panel reads only
  `timeZone` from the profile, so the own profile comes from the same `/me` read that the
  session-athlete cache (decision 2) already makes; no extra request. Only `id` and
  `timeZone` are kept.
- **Week.** Same body. `weeks[].compliance` is always null for an athlete (it holds the
  coach's notes); the panel does not read it.
- **Activity review.** Same body, with `activity.athleteId` present, so the panel's guard
  (the review names the resolved athlete before efforts and comparison are read) is kept
  as is. Until the coach releases the review, `feedback` and `coachEditedMarkdown` are null
  and the athlete-feedback fields are empty; measured data is always present. The review
  schema already accepts a null feedback; the feedback card then shows its empty state.
- **Activity comparison.** Same body; `comparison` is null until released, while
  `eligible`, `sessions` and `droppedMatches` are always filled.

Each own path lives in one constant beside the coach one. Where an own body differs from
the coach body (only the profile), it is mapped to the same panel type, so the panel's
model and rounding (`athletePanelModel.ts`, `format.ts`) stay the one implementation.

**Consequence for the activity view.** The activity cards are reached through the
workout → activity lookup. Its athlete route answers `404 { code: "not_found" }` for every
miss; a `404` without that code is a route PlanMyPeak does not serve, and the own activity
view then shows "not available yet"

### 4. "Not served yet" is a section state, not an error

For an own read whose route PlanMyPeak does not serve (no constant yet, or a `404` from
an own route), the background answers with code `NOT_SERVED`. The section shows a fixed
notice ("Not available for your own calendar yet") instead of an error and retry, and
nothing is reported. A `404` on a **coach** route keeps today's meaning.

The activity view's guard is unchanged: the review must name the resolved athlete before
efforts and comparison are read. If the own review body does not carry the athlete id,
the own route's scoping to the session is the guard, and the background asserts the
equality of decision 2 before sending.

### 5. The own calendar does not look the athlete up again

For a `self` tab athlete, `useTabAthlete` returns the confirmed `{ athleteId,
displayName }` and `useAthletePanel` uses it as the resolution, with the same query-key
discipline (PlanMyPeak environment, TrainingPeaks environment and id, resolved id). A
`route` athlete still goes through `RESOLVE_PLANMYPEAK_ATHLETE`; if that resolves to the
session's own athlete (a coach on their own athlete route), decision 2 sends the reads to
the own routes.

## Open questions

1. **Training load, the activity lookup and the power reads for an athlete.** PlanMyPeak
   has proposed `/athlete/me/training-load` and
   `/athlete/me/activities/lookup/training-peaks/{tpWorkoutId}` with the coach bodies, and
   athlete support on the existing performance API paths with the session's own athlete
   id. None is approved yet. Until they are, those sections and the activity view show
   "not available yet" for a person's own data; adding each later is a path constant and a
   test.
2. **Copy for the "not served yet" notice and the athlete sign-in state**, in the panel's
   existing tone.

## Resolved

- The athlete route bodies and their differences from the coach routes (decision 3),
  read from PlanMyPeak's staging code; dual-role sessions are answered for their own
  athlete profile.

## Risks

- An extra `/me` read per session-cache miss. Bounded by the cache; it is the same
  endpoint validation already calls.
- An own route that later changes its body shows that section as unavailable (schema
  failure, reported as today), not wrong data.
