## MODIFIED Requirements

### Requirement: Athlete is recognised from the TrainingPeaks URL

The extension SHALL determine a tab's athlete from the tab's URL and the signed-in
TrainingPeaks account, and SHALL record which source produced it. A tab whose origin is not
a TrainingPeaks app origin SHALL have no athlete.

- **Route source.** When the URL fragment has the form `#{view}/athletes/{id}`, where `{id}`
  consists only of digits, the tab's athlete SHALL be `{id}` for a coach account or an
  account of unknown kind. For an athlete account it SHALL be `{id}` only when `{id}` equals
  the account's own athlete id; otherwise the tab SHALL have no athlete. Further fragment
  segments after the id SHALL NOT change the result.
- **Self source.** When the URL fragment is exactly `#calendar`, the tab's athlete SHALL be
  the account's own athlete id, but only when TrainingPeaks has confirmed that the account
  is an athlete and the account's TrainingPeaks environment equals the tab's. Otherwise the
  tab SHALL have no athlete.
- Any other URL SHALL yield no athlete.

#### Scenario: Athlete calendar URL

- **WHEN** a coach's TrainingPeaks tab is at `https://app.trainingpeaks.com/#calendar/athletes/4100001`
- **THEN** the tab's athlete is TrainingPeaks athlete `4100001` from the route source

#### Scenario: Account not yet known on an athlete route

- **WHEN** a TrainingPeaks tab is at `#calendar/athletes/4100001` and the signed-in account
  has not been read
- **THEN** the tab's athlete is TrainingPeaks athlete `4100001` from the route source

#### Scenario: Trailing segments

- **WHEN** a TrainingPeaks tab is at `#calendar/athletes/4100001/2026-12-14`
- **THEN** the tab's athlete is TrainingPeaks athlete `4100001`

#### Scenario: Athlete on their own calendar

- **WHEN** the signed-in TrainingPeaks account is confirmed to be athlete `4100001` and its
  production tab is at `https://app.trainingpeaks.com/#calendar`
- **THEN** the tab's athlete is TrainingPeaks athlete `4100001` from the self source

#### Scenario: Coach on their own calendar

- **WHEN** the signed-in TrainingPeaks account is a coach and the tab is at `#calendar`
- **THEN** the tab has no athlete

#### Scenario: Unknown account on the bare calendar

- **WHEN** the signed-in TrainingPeaks account's kind is unknown and the tab is at `#calendar`
- **THEN** the tab has no athlete

#### Scenario: Athlete account on another athlete's route

- **WHEN** the signed-in account is confirmed to be athlete `4100001` and the tab is at
  `#calendar/athletes/4100002`
- **THEN** the tab has no athlete

#### Scenario: Athlete account on a tab of the other environment

- **WHEN** the signed-in account is a production athlete and a TrainingPeaks sandbox tab is
  at `#calendar`
- **THEN** the tab has no athlete

#### Scenario: No athlete in the URL

- **WHEN** a TrainingPeaks tab is at `#home`
- **THEN** the tab has no athlete

#### Scenario: Non-numeric id

- **WHEN** a TrainingPeaks tab is at `#calendar/athletes/4100001abc`
- **THEN** the tab has no athlete

#### Scenario: Same fragment on another site

- **WHEN** a tab on an origin that is not a TrainingPeaks app origin has the fragment
  `#calendar/athletes/4100001` or `#calendar`
- **THEN** the tab has no athlete

### Requirement: Athlete is resolved by PlanMyPeak for the signed-in coach

The extension SHALL resolve a TrainingPeaks athlete id to a PlanMyPeak athlete only by asking
PlanMyPeak, using the stored PlanMyPeak session of the selected environment, through the
role-neutral lookup, which answers for the user's own athlete profile and for athletes the
user coaches. A resolved athlete consists of the PlanMyPeak athlete id and a display name. No
build has a stand-in for the lookup, and no athlete id can be typed. Until the role-neutral
lookup is served, a "not found" or a refusal from it SHALL be followed by the coach-only
lookup, whose answer is used.

#### Scenario: Athlete is linked

- **WHEN** PlanMyPeak answers the lookup for `4100001` with an athlete id and a display name
- **THEN** the athlete is resolved to that PlanMyPeak athlete

#### Scenario: Athlete is not linked or not visible to the coach

- **WHEN** PlanMyPeak answers the lookup with "not found"
- **THEN** the athlete is unresolved with the reason "not linked"

#### Scenario: A coach's own athlete

- **WHEN** a coach who is also athlete `pmp-athlete-a` views the athlete route of their own
  TrainingPeaks id, and the role-neutral lookup resolves it to `pmp-athlete-a`
- **THEN** the athlete is resolved to `pmp-athlete-a`

#### Scenario: Role-neutral lookup not served yet

- **WHEN** the role-neutral lookup answers "not found" or is refused and the coach-only
  lookup resolves `4100001`
- **THEN** the athlete is resolved from the coach-only answer

#### Scenario: Malformed role-neutral answer

- **WHEN** the role-neutral lookup answers successfully without a valid athlete id
- **THEN** the coach-only lookup is not asked and the athlete is unresolved with the reason
  "unavailable"

## ADDED Requirements

### Requirement: An athlete account is confirmed on both sides, never guessed

The extension SHALL treat the signed-in account as an athlete only when the PlanMyPeak
session has an athlete profile and PlanMyPeak's athlete lookup for the signed-in
TrainingPeaks user id resolves to that same PlanMyPeak athlete. Its own athlete id SHALL
be the TrainingPeaks user id. Otherwise the account SHALL be unknown. An own athlete id
SHALL NOT be derived from request URLs, the page's HTML or the tab's URL.

#### Scenario: Both sides agree

- **WHEN** the PlanMyPeak session is athlete `pmp-athlete-a`, the signed-in TrainingPeaks
  user is `4100001`, and the lookup for `4100001` resolves to `pmp-athlete-a`
- **THEN** the account is athlete `4100001`

#### Scenario: Lookup names another athlete

- **WHEN** the PlanMyPeak session is athlete `pmp-athlete-a`, the signed-in TrainingPeaks
  user is `4100009`, and the lookup for `4100009` resolves to `pmp-athlete-b`
- **THEN** the account is unknown and a tab at `#calendar` has no athlete

#### Scenario: Lookup does not resolve

- **WHEN** the PlanMyPeak session is an athlete and the lookup for the signed-in
  TrainingPeaks user answers "not found" or fails
- **THEN** the account is unknown

#### Scenario: Lookup names an athlete the user coaches

- **WHEN** the PlanMyPeak session is a coach who is also athlete `pmp-athlete-a`, and the
  lookup for the signed-in TrainingPeaks user resolves to coached athlete `pmp-athlete-b`
- **THEN** the account is unknown

#### Scenario: Coach who is also an athlete

- **WHEN** the PlanMyPeak session is a coach with athlete profile `pmp-athlete-a`, the
  signed-in TrainingPeaks user is `4100001`, and the lookup for `4100001` resolves to
  `pmp-athlete-a`
- **THEN** the account is athlete `4100001`

#### Scenario: Coach-only session

- **WHEN** the PlanMyPeak session has no athlete profile
- **THEN** no lookup or TrainingPeaks read is sent, and the account is not an athlete

#### Scenario: No fallback on the own calendar

- **WHEN** the lookup for the signed-in TrainingPeaks user answers "not found" or is refused
- **THEN** the coach-only lookup is not asked and the account is unknown

#### Scenario: A read fails

- **WHEN** the TrainingPeaks user read fails
- **THEN** the account is unknown, tabs on an athlete route still resolve from the route
  source, and tabs at `#calendar` have no athlete
