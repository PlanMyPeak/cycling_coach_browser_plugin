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

The extension SHALL show a chip on a TrainingPeaks tab while the tab shows an athlete. The
chip SHALL open the panel when it is closed and close it when it is open. The chip SHALL
contain no PlanMyPeak data, no athlete name and no athlete id.

#### Scenario: Chip closes an open panel

- **WHEN** the coach clicks the chip while the panel is open for that tab
- **THEN** the panel closes and the chip offers to open it again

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

For a resolved athlete the panel SHALL show the athlete's display name, the training state
cards, the current week's card and an "Open in PlanMyPeak" link to that athlete's page in
the selected PlanMyPeak environment.

#### Scenario: Linked athlete

- **WHEN** the panel is open on a tab whose athlete is resolved
- **THEN** it shows the display name, the training state cards, the current week and the link

#### Scenario: Link target

- **WHEN** the coach uses "Open in PlanMyPeak"
- **THEN** a new tab opens on that athlete's page of the selected PlanMyPeak environment

### Requirement: Training state is shown as on the PlanMyPeak athlete dashboard

The panel SHALL show one card each for fitness (CTL), fatigue (ATL) and form (TSB), with the
value of the athlete's most recent day that is not a projection and is not after the
athlete's local today, rounded for display only, and a trend line of the last 28 such days.
Fitness and fatigue SHALL also show the change since the day 7 days earlier. Form SHALL name
its zone. The values, the rounding and the wording SHALL match the PlanMyPeak athlete
dashboard for the same athlete.

#### Scenario: Series contains projected days

- **WHEN** the training-load series contains days after the athlete's local today
- **THEN** the cards show the values of the last day that is not projected

#### Scenario: Change over a week

- **WHEN** the series has the day 7 days before the day shown
- **THEN** fitness and fatigue show the signed whole change, never "-0", and form shows none

#### Scenario: No day a week earlier

- **WHEN** the series has no day 7 days before the day shown
- **THEN** no change is shown

#### Scenario: Form zone

- **WHEN** form is -3
- **THEN** the form card reads "Grey zone — maintaining"

#### Scenario: Series still settling

- **WHEN** the day shown is marked as still settling after its starting point
- **THEN** each card's caption says the value is still calibrating

#### Scenario: Training load unavailable

- **WHEN** PlanMyPeak reports that the athlete has no training-load series
- **THEN** the cards say fitness is unavailable and show no numbers

### Requirement: Resting heart rate is shown only when recorded

The panel SHALL show the athlete's mean resting heart rate over the last 7 days that
recorded one, a 28-day trend line, and today's reading and sleep when recorded. The card
SHALL be left out when no resting heart rate was recorded in the last 28 days, and when the
read fails.

#### Scenario: Readings exist

- **WHEN** the athlete recorded a resting heart rate in the last 7 days
- **THEN** the card shows the average in bpm with today's reading and sleep

#### Scenario: Nothing recorded

- **WHEN** no resting heart rate was recorded in the last 28 days
- **THEN** the card is not shown and the other cards are unaffected

### Requirement: Current week shows planned against completed

The panel SHALL show the athlete's current week as PlanMyPeak defines it, with its date
range: completed against planned TSS, duration and sessions, each with a bar and the
percentage of plan, followed by distance, work, compliance over the four completed weeks
before it and their average TSS. A figure PlanMyPeak did not send SHALL be shown as a dash.

#### Scenario: Week with activity

- **WHEN** the weekly summary returns the current week with a plan
- **THEN** the panel shows completed and planned TSS, duration and sessions with their
  percentages, and the week's distance and work

#### Scenario: More done than planned

- **WHEN** completed TSS is more than twice the planned TSS
- **THEN** the percentage is shown in full and the bar is drawn full, not beyond

#### Scenario: Recent weeks

- **WHEN** the summary contains completed weeks before the current one
- **THEN** compliance and the 4-week average are computed from the last four of them

#### Scenario: Empty week

- **WHEN** the current week has no completed or planned work
- **THEN** the panel shows zeros and dashes, not an error

### Requirement: Next week's load check is shown with the current week

The This week card SHALL show PlanMyPeak's check of next week's planned load against recent
training: a score out of 100 with PlanMyPeak's one-line explanation, or the reason no score
exists. It SHALL be requested for the week PlanMyPeak reports as current.

#### Scenario: Score available

- **WHEN** the check has a score of 82
- **THEN** the card shows 82 out of 100 with the explanation, toned green

#### Scenario: Nothing planned next week

- **WHEN** the check has no score because nothing is planned next week
- **THEN** the card says so and suggests scheduling next week's plan

#### Scenario: Check fails

- **WHEN** the check cannot be read
- **THEN** the rest of the This week card stays and a retry is offered

### Requirement: A mocked athlete is named from their own record

The panel SHALL show the name the lookup returns for a linked athlete. For an athlete
resolved by the developer lookup mock, which has no name, the panel SHALL show the name from
the athlete's own PlanMyPeak record and SHALL keep marking the mock as in use.

#### Scenario: Mock with a readable record

- **WHEN** the developer lookup mock resolves the athlete and the athlete's record is read
- **THEN** the panel shows the athlete's name and still shows that the mock is in use

#### Scenario: Record cannot be read

- **WHEN** the athlete's record cannot be read
- **THEN** the placeholder name stays and the rest of the panel is unaffected

### Requirement: Sections fail independently

A failure to load one section SHALL NOT hide the athlete's name or the other section.

#### Scenario: Weekly summary fails

- **WHEN** the weekly summary request fails and training load succeeds
- **THEN** training load is shown and the week section shows an error with a retry

### Requirement: Cycling power is shown as in PlanMyPeak's power analysis

The panel SHALL show, for the 90 days ending on the athlete's own today, the athlete's
peaks against the best ever, daily peaks by energy system with a trend per duration, the
power levels of the power-duration model, the power-duration curve with the fitted model,
and fatigue resistance with PlanMyPeak's rating. Each SHALL be a section the coach can
hide. A failure of one SHALL NOT hide the others or sign the coach out.

#### Scenario: Peak against the best ever

- **WHEN** the range's best 5 s power is 900 W and the best ever is 1,000 W
- **THEN** the 5 s peak shows 900 W, "90% of best ever · 1,000 W" and the day it was set

#### Scenario: Daily peaks by energy system

- **WHEN** the coach picks an energy system
- **THEN** each of its durations shows its day bests and its trend in watts per week, with a dash where fewer than two days have a value

#### Scenario: No model

- **WHEN** the range's riding cannot support a power-duration model
- **THEN** the levels section says why, and the curve shows the measured power without a model

#### Scenario: Nothing to compare

- **WHEN** no ride in the range went past a work threshold
- **THEN** that threshold shows a dash and "No ride past" it, not 0 W or a rating

#### Scenario: The power analysis rejects the session

- **WHEN** a power read is answered 401
- **THEN** that section shows an error with a retry and the stored PlanMyPeak session is kept

#### Scenario: Shared read

- **WHEN** Peaks is hidden and Daily peaks is shown
- **THEN** the peak power read is still sent once, and it is not sent when both are hidden

### Requirement: The coach chooses which sections the panel shows

The extension's Settings SHALL let the coach hide and show each panel section (Fitness,
Fatigue, Form, Resting HR, This week, Next week load check, Peaks, Daily peaks, Power
levels, Power-duration curve, Fatigue resistance). Every section SHALL be shown
by default. The choice SHALL apply to every athlete and SHALL be stored as section names
only. The panel SHALL NOT request the data of a hidden section.

#### Scenario: Section hidden

- **WHEN** the coach hides Resting HR in Settings
- **THEN** the panel shows no Resting HR card and sends no wellness read

#### Scenario: Open panel follows the setting

- **WHEN** the coach changes a section in Settings while the panel is open
- **THEN** the panel shows or hides that section without being reopened

#### Scenario: Load check belongs to the week

- **WHEN** This week is hidden
- **THEN** the load check is not shown or requested, and its checkbox is disabled

#### Scenario: Everything hidden

- **WHEN** every section is hidden
- **THEN** the panel still shows the athlete's name and the PlanMyPeak link, and says the sections are hidden in Settings

#### Scenario: Choice not yet read

- **WHEN** the panel opens and the stored choice has not been read yet
- **THEN** no section is shown and no section data is requested

### Requirement: Layout follows the panel's width

The panel SHALL lay its sections out for the width the coach gives it, with no horizontal
scrolling from 320px upwards.

#### Scenario: Narrow panel

- **WHEN** the panel is at its narrowest
- **THEN** metric cards stack one per row and each week row shows its bar under its values

#### Scenario: Wide panel

- **WHEN** the coach widens the panel
- **THEN** metric cards share rows and each week row shows label, values, bar and percent on one line

### Requirement: Panel follows the workout open on the calendar

While the coach has a workout of the tab's athlete open on the TrainingPeaks calendar, the
panel SHALL show an activity view in place of the athlete's sections, and SHALL return to the
athlete view when the workout is closed. Only TrainingPeaks ids SHALL leave the page for
this, and nothing SHALL be stored.

#### Scenario: Workout opened

- **WHEN** the coach opens workout `9000001` of the athlete the panel is showing
- **THEN** the panel shows the activity view naming TrainingPeaks workout `9000001`

#### Scenario: Workout closed

- **WHEN** the coach closes the workout in TrainingPeaks
- **THEN** the panel shows the athlete's sections again

#### Scenario: Back to athlete

- **WHEN** the coach chooses "Back to athlete" while the workout is still open
- **THEN** the panel shows the athlete's sections until another workout is opened or this
  one is closed and opened again

#### Scenario: Next workout from the dialog

- **WHEN** the coach moves to workout `9000002` with the dialog's own arrows
- **THEN** the panel shows the activity view for `9000002`

#### Scenario: Workout cannot be identified

- **WHEN** a workout dialog is on screen but the page asked for no workout just before or
  since, or the page read a workout with no dialog on screen
- **THEN** the panel stays on the athlete view

#### Scenario: Another athlete's workout

- **WHEN** the reported workout belongs to an athlete other than the one in the tab URL, or
  the athlete is not resolved
- **THEN** no activity view is shown

### Requirement: Activity view shows PlanMyPeak's read of the open workout

For an open workout that PlanMyPeak has named an activity for, the activity view SHALL show
the coach feedback, the activity profile chart, aerobic decoupling, the repeats of the same
effort within the ride, the comparison with earlier rides and PlanMyPeak's compliance
assessment, read-only. It
SHALL lay out each of them as PlanMyPeak's own activity review does, without its actions. It SHALL show activity data only when PlanMyPeak says the activity belongs to
the resolved athlete.

#### Scenario: Activity named by PlanMyPeak's lookup

- **WHEN** PlanMyPeak's lookup by TrainingPeaks workout id, asked for the resolved athlete,
  answers with an activity id
- **THEN** that activity's review is read, and the activity is shown only if the review
  says it belongs to the resolved athlete

#### Scenario: Activity lookup fails

- **WHEN** the activity lookup fails with anything other than "not found", or answers
  without a valid activity id
- **THEN** the view says the activity could not be read, offers a retry, and no activity
  read is sent

#### Scenario: Sandbox workout against production PlanMyPeak

- **WHEN** the open workout is on TrainingPeaks' sandbox and production PlanMyPeak is
  selected
- **THEN** no activity lookup is sent and no activity is named

#### Scenario: No activity is named

- **WHEN** nothing names a PlanMyPeak activity for the open workout, including a lookup
  that answers "not found"
- **THEN** the view says PlanMyPeak has no activity for the workout and shows no PlanMyPeak data, and no
  activity read is sent

#### Scenario: Activity of the resolved athlete

- **WHEN** an activity is named and its review says it belongs to the resolved athlete
- **THEN** the view opens with the header of PlanMyPeak's activity review (title, sport and
  ride kind, then date, FTP, duration and TSS on one line that wraps when narrow), then its sections

#### Scenario: No TrainingPeaks ids on the page

- **WHEN** the panel shows an athlete or an activity
- **THEN** neither the TrainingPeaks athlete id nor the workout id is shown; a sandbox athlete
  is marked "TrainingPeaks sandbox"

#### Scenario: Activity of another athlete

- **WHEN** the review says the activity belongs to a different athlete
- **THEN** no activity data is shown, and the efforts and comparison are not requested

#### Scenario: Review fails

- **WHEN** the review cannot be read
- **THEN** the view says the activity could not be read, offers a retry, and requests
  nothing else

#### Scenario: One block is unreadable

- **WHEN** the feedback in the review is in an unexpected shape
- **THEN** the feedback card says there is none and aerobic decoupling is still shown

#### Scenario: Nothing to compare

- **WHEN** PlanMyPeak says the ride has no comparable earlier session
- **THEN** the comparison is not requested and the card says so

#### Scenario: Hidden activity section

- **WHEN** the coach has hidden "Activity: similar efforts" in Settings
- **THEN** that card is not drawn and the efforts are not requested

#### Scenario: Repeats drawn as on PlanMyPeak

- **WHEN** the ride has repeats of the same effort
- **THEN** the card shows one row per chosen metric with its range, a line scaled to its own
  range, the first and last values and the toned change, starting from normalised power (or
  average power), average heart rate and efficiency, and the coach can choose other metrics
  the repeats recorded and show the table of repeats

#### Scenario: Compliance assessment

- **WHEN** the review carries a compliance score or summary
- **THEN** the view shows the time of the analysis, the score out of 10, a coach-only note,
  the ride's indoor or outdoor classification when its kind says so, and the summary

#### Scenario: Activity profile

- **WHEN** the review carries the ride's samples
- **THEN** a chart under the coach feedback shows power, heart rate and cadence over time
  over the planned workout's zone bars, with the FTP, toggles for elevation and temperature
  when recorded, and a smoothing control, and the panel receives the samples only as
  averaged time buckets

#### Scenario: Detected segments

- **WHEN** PlanMyPeak offers detected segments for the ride and the coach turns them on
- **THEN** the chart marks their boundaries and stops, lanes above it show the planned steps
  and the detected parts matched to them, and a table under it lists each segment's step,
  start, duration, average power and confidence

#### Scenario: Planned bars matched to the ride

- **WHEN** the detected segments are on, the plan is known and the coach chooses "Matched to
  ride"
- **THEN** each planned step's bar is drawn where the ride matched it, instead of on the
  plan's own clock

#### Scenario: No compliance assessment

- **WHEN** the review carries neither a valid score nor a summary
- **THEN** no compliance card is drawn

#### Scenario: Coach-edited feedback

- **WHEN** the coach has edited the feedback in PlanMyPeak
- **THEN** their text is shown as plain text in place of the generated feedback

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

#### Scenario: The tab's TrainingPeaks athlete is named

- **WHEN** the tab shows athlete `4100001` on either TrainingPeaks environment
- **THEN** the panel shows that TrainingPeaks athlete id in every state, linked or not, and
  marks the sandbox environment
- **AND** the id is read from the tab's URL only and is not stored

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
- **THEN** the panel says the athlete was not found in PlanMyPeak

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
