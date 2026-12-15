# Spec Delta

## Purpose

Shows a coach read-only PlanMyPeak data about the athlete whose TrainingPeaks calendar they
are viewing, in the browser's side panel beside the TrainingPeaks page, without placing
PlanMyPeak data inside the TrainingPeaks page itself.

## ADDED Requirements

### Requirement: Panel is available on TrainingPeaks tabs only

The side panel SHALL be available on tabs whose origin is a TrainingPeaks app origin and
unavailable on every other tab.

#### Scenario: TrainingPeaks tab

- **WHEN** a tab is on a TrainingPeaks app origin
- **THEN** the side panel can be opened for that tab

#### Scenario: Other tab

- **WHEN** the coach switches to a tab on any other site
- **THEN** the side panel is not shown for that tab

#### Scenario: Tab navigates away

- **WHEN** a TrainingPeaks tab with the panel open navigates to another site
- **THEN** the panel closes for that tab

### Requirement: Panel opens only on a user gesture

The extension SHALL open the side panel only in response to a user gesture: the chip on the
TrainingPeaks page, the popup entry, or the keyboard command. It SHALL NOT open the panel on
its own.

#### Scenario: Chip click

- **WHEN** the coach clicks the chip on a TrainingPeaks tab
- **THEN** the side panel opens for that tab

#### Scenario: Popup entry

- **WHEN** the coach opens the popup while the active tab is a TrainingPeaks tab and chooses
  "Open athlete panel"
- **THEN** the side panel opens for that tab

#### Scenario: Navigation alone

- **WHEN** the coach navigates to an athlete's calendar without using any of the gestures
- **THEN** the panel stays closed

### Requirement: Chip proposes the panel without carrying data

The extension SHALL show a chip on a TrainingPeaks tab while the tab shows an athlete and the
panel is not open for it. The chip SHALL contain no PlanMyPeak data, no athlete name and no
athlete id.

#### Scenario: Athlete view

- **WHEN** a TrainingPeaks tab shows an athlete and the panel is closed
- **THEN** the chip is shown with a fixed label

#### Scenario: No athlete

- **WHEN** a TrainingPeaks tab shows no athlete
- **THEN** the chip is not shown

#### Scenario: Chip dismissed

- **WHEN** the coach dismisses the chip
- **THEN** the chip stays hidden on TrainingPeaks tabs until the coach turns it back on in
  Settings

### Requirement: Existing entry points are unchanged

Adding the side panel SHALL NOT change what the toolbar icon, the popup, the import overlay
or the action badge do.

#### Scenario: Toolbar icon

- **WHEN** the coach clicks the extension's toolbar icon
- **THEN** the popup opens, as before

#### Scenario: Badge

- **WHEN** a TrainingPeaks tab shows an athlete
- **THEN** the action badge shows exactly what it would show without this capability

### Requirement: Panel shows the resolved athlete's summary

For a resolved athlete the panel SHALL show the athlete's display name, the current training
load, the current week's summary and an "Open in PlanMyPeak" link to that athlete's page in
the selected PlanMyPeak environment.

#### Scenario: Linked athlete

- **WHEN** the panel is open on a tab whose athlete is resolved
- **THEN** it shows the display name, training load, current week and the link

#### Scenario: Link target

- **WHEN** the coach uses "Open in PlanMyPeak"
- **THEN** a new tab opens on that athlete's page of the selected PlanMyPeak environment

### Requirement: Current training load is the latest completed day

The panel SHALL show CTL, ATL and TSB from the athlete's most recent day that is not a
projection, rounded for display only, with that day's date.

#### Scenario: Series contains projected days

- **WHEN** the training-load series contains days after the athlete's local today
- **THEN** the panel shows the values of the last day that is not projected

#### Scenario: Series still settling

- **WHEN** the day shown is marked as still settling after its starting point
- **THEN** the values are shown with a note that they are not yet stable

#### Scenario: Training load unavailable

- **WHEN** PlanMyPeak reports that the athlete has no training-load series
- **THEN** the panel says training load is not available yet and shows no numbers

### Requirement: Current week shows planned against completed

The panel SHALL show the athlete's current week as PlanMyPeak defines it: completed TSS,
planned TSS, completed duration and completed activity count.

#### Scenario: Week with activity

- **WHEN** the weekly summary returns the current week
- **THEN** the panel shows its completed and planned TSS, duration and activity count

#### Scenario: Empty week

- **WHEN** the current week has no completed or planned work
- **THEN** the panel shows zeros, not an error

### Requirement: Sections fail independently

A failure to load one section SHALL NOT hide the athlete's name or the other section.

#### Scenario: Weekly summary fails

- **WHEN** the weekly summary request fails and training load succeeds
- **THEN** training load is shown and the week section shows an error with a retry

### Requirement: Panel follows the tab's athlete

While open, the panel SHALL update when its tab's athlete changes, and SHALL never show data
loaded for one athlete under another athlete.

#### Scenario: Switch athlete

- **WHEN** the tab moves from athlete `4100001` to athlete `4100002`
- **THEN** the panel clears the first athlete's data and loads the second athlete's

#### Scenario: Late answer for the previous athlete

- **WHEN** an answer for athlete `4100001` arrives after the tab moved to `4100002`
- **THEN** the panel does not display it

#### Scenario: No athlete

- **WHEN** the tab shows no athlete
- **THEN** the panel shows a prompt to open an athlete's calendar and no athlete data

### Requirement: Panel shows no data when the account state does not allow it

The panel SHALL show an explanatory state and no athlete data when the coach is not signed in
to PlanMyPeak, when the PlanMyPeak connection is turned off, or when the TrainingPeaks and
PlanMyPeak accounts are a confirmed mismatch. The mismatch rule SHALL be the same one that
blocks imports.

#### Scenario: Not signed in to PlanMyPeak

- **WHEN** the panel is open without a PlanMyPeak session
- **THEN** it asks the coach to sign in and sends no athlete request

#### Scenario: Confirmed account mismatch

- **WHEN** the signed-in TrainingPeaks account differs from the one linked to the PlanMyPeak
  coach on the production environment
- **THEN** the panel explains the mismatch and sends no athlete request

#### Scenario: Non-production environment

- **WHEN** the selected PlanMyPeak environment is not production
- **THEN** the account comparison does not block the panel and the environment is indicated

### Requirement: Unlinked athlete is explained

When the tab's athlete is unresolved, the panel SHALL say why and SHALL show no athlete data.

#### Scenario: Not linked

- **WHEN** the athlete is unresolved because PlanMyPeak does not know it for this coach
- **THEN** the panel says the athlete is not linked in PlanMyPeak

#### Scenario: Lookup unavailable

- **WHEN** the athlete is unresolved because the lookup failed
- **THEN** the panel says PlanMyPeak could not be reached and offers a retry

### Requirement: Panel is read-only

The panel SHALL NOT create, change or delete anything in PlanMyPeak or TrainingPeaks.

#### Scenario: Panel in use

- **WHEN** the coach uses every control in the panel
- **THEN** the extension sends only read requests, and no request that creates, changes or
  deletes anything in either service

### Requirement: Missing browser support degrades quietly

On a browser without side-panel support the extension SHALL hide the chip, the popup entry
and the command, and everything else SHALL work as before.

#### Scenario: Unsupported browser

- **WHEN** the browser does not provide the side-panel feature
- **THEN** no entry point to the panel is shown and the popup works as before

### Requirement: Panel health reports carry no athlete information

The extension SHALL report a failed panel read as an anonymous health event that names only
which read failed, an allowlisted failure code and the HTTP status. The event SHALL NOT
contain an athlete id, a TrainingPeaks id, a name, a URL or an error message.

#### Scenario: Read fails

- **WHEN** a panel read fails with a server error
- **THEN** one health event is reported with the read's kind, a failure code and the status

#### Scenario: Unexpected response shape

- **WHEN** a panel read succeeds but the response does not have the expected shape
- **THEN** a health event is reported with the failure code for a validation failure

#### Scenario: Athlete not linked

- **WHEN** the lookup answers "not found"
- **THEN** no health event is reported

#### Scenario: Not signed in

- **WHEN** a panel read is not sent because there is no PlanMyPeak session
- **THEN** no health event is reported

#### Scenario: Health reports turned off

- **WHEN** the coach has turned off anonymous health reports in Settings
- **THEN** no health event is reported for the panel

### Requirement: Panel use is not reported

The extension SHALL NOT report opening the panel, switching athletes or a successful read.

#### Scenario: Normal use

- **WHEN** the coach opens the panel and views several linked athletes without any failure
- **THEN** no health event is reported because of the panel

### Requirement: A panel crash is reported without detail

When the panel fails to render, the extension SHALL show a recoverable error state and report
that a crash happened on the side-panel surface, with no detail about what was on screen.

#### Scenario: Render crash

- **WHEN** the panel throws while rendering
- **THEN** an error state is shown and one health event names the side-panel surface only
