# Spec Delta

## Purpose

Identifies which TrainingPeaks athlete a browser tab is showing and resolves that athlete to
the matching PlanMyPeak athlete for the signed-in coach, so other features can show
PlanMyPeak data about the athlete without ever guessing who it is.

## ADDED Requirements

### Requirement: Athlete is recognised from the TrainingPeaks URL

The extension SHALL treat a tab as showing an athlete only when the tab's origin is a
TrainingPeaks app origin and its URL fragment has the form `#{view}/athletes/{id}` where
`{id}` consists only of digits. Further fragment segments after the id SHALL NOT change the
result. Any other URL SHALL yield no athlete.

#### Scenario: Athlete calendar URL

- **WHEN** a TrainingPeaks tab is at `https://app.trainingpeaks.com/#calendar/athletes/4100001`
- **THEN** the tab's athlete is TrainingPeaks athlete `4100001`

#### Scenario: Trailing segments

- **WHEN** a TrainingPeaks tab is at `#calendar/athletes/4100001/2026-12-14`
- **THEN** the tab's athlete is TrainingPeaks athlete `4100001`

#### Scenario: No athlete in the URL

- **WHEN** a TrainingPeaks tab is at `#home` or `#calendar`
- **THEN** the tab has no athlete

#### Scenario: Non-numeric id

- **WHEN** a TrainingPeaks tab is at `#calendar/athletes/4100001abc`
- **THEN** the tab has no athlete

#### Scenario: Same fragment on another site

- **WHEN** a tab on an origin that is not a TrainingPeaks app origin has the fragment
  `#calendar/athletes/4100001`
- **THEN** the tab has no athlete

### Requirement: Athlete follows in-page navigation

The extension SHALL update a tab's athlete when the tab's URL fragment changes without a
page load.

#### Scenario: Coach switches athlete

- **WHEN** a tab showing athlete `4100001` navigates in place to `#calendar/athletes/4100002`
- **THEN** the tab's athlete becomes `4100002`

#### Scenario: Coach leaves the athlete view

- **WHEN** a tab showing athlete `4100001` navigates in place to `#home`
- **THEN** the tab has no athlete

### Requirement: Athlete is resolved by PlanMyPeak for the signed-in coach

The extension SHALL resolve a TrainingPeaks athlete id to a PlanMyPeak athlete only by asking
PlanMyPeak, using the stored PlanMyPeak session of the selected environment. A resolved
athlete consists of the PlanMyPeak athlete id and a display name. The single exception is the
developer lookup override, which exists in local development builds only.

#### Scenario: Athlete is linked

- **WHEN** PlanMyPeak answers the lookup for `4100001` with an athlete id and a display name
- **THEN** the athlete is resolved to that PlanMyPeak athlete

#### Scenario: Athlete is not linked or not visible to the coach

- **WHEN** PlanMyPeak answers the lookup with "not found"
- **THEN** the athlete is unresolved with the reason "not linked"

### Requirement: Developer lookup override exists in local development builds only

A local development build SHALL let the developer type the PlanMyPeak athlete id for the
TrainingPeaks athlete on screen and SHALL use it in place of the lookup request on the
staging and local PlanMyPeak environments. A build made for distribution SHALL NOT offer the
field. A typed id SHALL apply only to the athlete and environments it was typed for, SHALL
last only until the browser restarts, and SHALL NOT be reachable from a web page.

#### Scenario: Typed id in a local development build

- **WHEN** a local development build on PlanMyPeak staging resolves athlete `4100001` and the
  developer has typed a PlanMyPeak athlete id for it
- **THEN** the athlete is resolved to the typed id without a lookup request, and the panel
  shows that the override is in use

#### Scenario: Athlete without a typed id

- **WHEN** a local development build resolves athlete `4100002` and no id was typed for it
- **THEN** the lookup request is sent as usual and no other athlete's typed id is used

#### Scenario: Production PlanMyPeak

- **WHEN** a local development build has a typed id and the selected PlanMyPeak environment
  is production
- **THEN** the field is not offered, the typed id is ignored and the lookup request is sent

#### Scenario: Distribution build

- **WHEN** a build made for distribution runs with a typed id left in storage
- **THEN** the field is not offered and every athlete is resolved through the lookup request

#### Scenario: No TrainingPeaks athlete in a local development build

- **WHEN** a local development build on PlanMyPeak staging or local opens the panel on a
  tab that names no TrainingPeaks athlete, and the developer types a PlanMyPeak athlete id
- **THEN** the panel shows that athlete's data, marked as an override, the id is kept in
  memory only, and it is dropped as soon as the tab names a TrainingPeaks athlete

#### Scenario: Panel availability in a distribution build

- **WHEN** a build made for distribution runs on a tab that is not a TrainingPeaks tab
- **THEN** the panel is not offered there and no athlete id can be typed

#### Scenario: Invalid typed id

- **WHEN** the developer types an id that is empty or contains characters other than letters,
  digits and hyphens
- **THEN** nothing is saved and resolution is unchanged

#### Scenario: Browser restart

- **WHEN** the browser is restarted
- **THEN** no typed id remains

### Requirement: An unresolved athlete is never guessed

The extension SHALL treat every lookup outcome other than a successful resolution as
unresolved. It SHALL NOT fall back to a previously resolved athlete, a name match, or any
other inference.

#### Scenario: Lookup fails

- **WHEN** the lookup fails with a network error or an unexpected response
- **THEN** the athlete is unresolved with the reason "unavailable" and a retry is offered

#### Scenario: Malformed lookup answer

- **WHEN** the lookup answers successfully but without a PlanMyPeak athlete id
- **THEN** the athlete is unresolved with the reason "unavailable"

### Requirement: Sandbox TrainingPeaks ids are not resolved against production PlanMyPeak

The extension SHALL NOT send a lookup when the tab is on a TrainingPeaks sandbox origin and
the selected PlanMyPeak environment is production, because athlete ids of the two
TrainingPeaks deployments are unrelated.

#### Scenario: Sandbox tab with production PlanMyPeak

- **WHEN** a TrainingPeaks sandbox tab shows athlete `4100001` and the PlanMyPeak
  environment is production
- **THEN** no lookup is sent and the athlete is unresolved with the reason "not supported
  for this TrainingPeaks environment"

### Requirement: Resolution is not reachable from web pages

Athlete resolution and the athlete data requests SHALL be served only to the extension's own
pages. They SHALL NOT be site-control request types and SHALL NOT be answered for a request
that comes from a web page.

#### Scenario: Request from a content script

- **WHEN** a lookup request reaches the background from a tab's content script
- **THEN** the background refuses it without calling PlanMyPeak

#### Scenario: Handshake does not advertise it

- **WHEN** the PlanMyPeak page sends the site-control handshake
- **THEN** the advertised request list is unchanged by this capability

### Requirement: Resolved athletes are not persisted

The extension SHALL keep resolved athletes and their PlanMyPeak data in memory only. It
SHALL NOT write an athlete's name, PlanMyPeak id or data to extension storage. The only
exception is the id a developer types into the lookup override of a local development build,
which is held in session storage until the browser restarts.

#### Scenario: Browser restart

- **WHEN** the browser is restarted after athletes were resolved
- **THEN** extension storage holds no athlete name, PlanMyPeak athlete id or athlete data
