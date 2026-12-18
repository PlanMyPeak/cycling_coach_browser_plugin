## MODIFIED Requirements

### Requirement: Panel shows no data when the account state does not allow it

The panel SHALL show an explanatory state and no athlete data when there is no PlanMyPeak
session that is a coach's or a recognised athlete's, when the PlanMyPeak connection is
turned off, or when the TrainingPeaks and PlanMyPeak accounts are a confirmed mismatch. The
mismatch rule SHALL be the same one that blocks imports. Accepting an athlete session SHALL
apply to the panel only; imports stay coach-only.

#### Scenario: Not signed in to PlanMyPeak

- **WHEN** the panel is open without a PlanMyPeak session
- **THEN** it asks the coach to sign in and sends no athlete request

#### Scenario: Athlete session

- **WHEN** the panel is open with a PlanMyPeak athlete session and the tab shows the
  athlete's own confirmed calendar
- **THEN** the panel shows that athlete's data, and the popup's import surfaces stay
  unavailable to the session

#### Scenario: Confirmed account mismatch

- **WHEN** the signed-in TrainingPeaks account differs from the one linked to the PlanMyPeak
  coach on the production environment
- **THEN** the panel explains the mismatch and sends no athlete request

#### Scenario: Non-production environment

- **WHEN** the selected PlanMyPeak environment is not production
- **THEN** the account comparison does not block the panel and the environment is indicated

## ADDED Requirements

### Requirement: A person's own data is read from PlanMyPeak's athlete routes

The extension SHALL read a resolved athlete's data from PlanMyPeak's athlete routes
(`/api/backend/athlete/me/…`) exactly when the resolved PlanMyPeak athlete equals the
PlanMyPeak session's own athlete profile, and from the coach routes otherwise. The choice
SHALL be made in the background, for every read, by that equality; the panel SHALL NOT be
able to choose it. When the session's own athlete cannot be determined, the read SHALL
fail and SHALL NOT fall back to a coach route.

#### Scenario: Athlete on their own calendar

- **WHEN** athlete `pmp-athlete-a` views their own confirmed calendar
- **THEN** every panel read for `pmp-athlete-a` goes to an athlete route and none to a coach
  route

#### Scenario: Coach who is also an athlete, on their own data

- **WHEN** a coach whose own athlete profile is `pmp-athlete-a` views their own calendar
- **THEN** the panel reads `pmp-athlete-a` from the athlete routes, so the coach's
  unapproved drafts are not shown

#### Scenario: Coach viewing a coached athlete

- **WHEN** a coach with athlete profile `pmp-athlete-a` views coached athlete
  `pmp-athlete-b`
- **THEN** the panel reads `pmp-athlete-b` from the coach routes, as before

#### Scenario: Session athlete unknown

- **WHEN** the session's own athlete cannot be read from PlanMyPeak
- **THEN** the read fails and no coach route is asked

### Requirement: A person's own ride never shows the coach's compliance assessment

The extension SHALL drop the compliance assessment (score and summary) from every review
read through an athlete route, whatever that route returns, because it is the coach's
assessment and PlanMyPeak's athlete report does not show it. Reviews read through a coach
route SHALL keep it.

#### Scenario: Athlete route returns a compliance score

- **WHEN** an own review answer carries `feedback.overallCompliance` and
  `complianceSummary`
- **THEN** the panel receives no compliance assessment and shows no compliance card

#### Scenario: Coach reviewing a coached athlete's ride

- **WHEN** a coach reads a coached athlete's review
- **THEN** the compliance card is shown as before

### Requirement: Own sections PlanMyPeak does not serve yet say so

A section whose own-data route PlanMyPeak does not serve SHALL show a fixed "not available
yet" notice instead of an error, SHALL offer no retry, and SHALL NOT be reported as a read
failure. The other sections SHALL be unaffected.

#### Scenario: Training load for one's own calendar

- **WHEN** an athlete views their own calendar and PlanMyPeak serves no athlete
  training-load route
- **THEN** the training-load section shows the notice, the week section shows data, and no
  health event is sent for training load

#### Scenario: Coach route not found keeps its meaning

- **WHEN** a coach route answers `404` for a coached athlete
- **THEN** the section behaves as it does today

### Requirement: The session's athlete is held in memory only

The extension SHALL keep the PlanMyPeak session's own athlete id only in background memory,
keyed by the session's token subject and PlanMyPeak environment, for no longer than the
panel's read freshness. It SHALL NOT write it to storage.

#### Scenario: Token changes

- **WHEN** the stored PlanMyPeak token is replaced by one with another subject
- **THEN** the next read re-reads the session's athlete before choosing a route

#### Scenario: Browser restart

- **WHEN** the browser restarts after the panel was used
- **THEN** extension storage holds no session athlete id
