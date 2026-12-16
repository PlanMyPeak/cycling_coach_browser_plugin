# Proposal

## Why

A coach planning on an athlete's TrainingPeaks calendar has to switch to PlanMyPeak to see
that athlete's training load and how the week is going. The extension already sits on both
sides: it knows which athlete the coach is looking at (the id is in the TrainingPeaks URL)
and it can already call PlanMyPeak as the signed-in coach. Showing the PlanMyPeak view of
that athlete beside the calendar removes the tab switch.

## What Changes

- A new **browser side panel** (the native `chrome.sidePanel`, an extension page) that is
  available on TrainingPeaks tabs and shows read-only PlanMyPeak data for the athlete named
  in the tab's URL (`#calendar/athletes/{athleteId}`).
- First-version panel content, all read-only:
  - the athlete's name as PlanMyPeak knows it;
  - current training load: CTL, ATL and TSB for the athlete's most recent completed day;
  - the current week: planned and completed TSS, duration and activity count;
  - an **Open in PlanMyPeak** link to that athlete's page.
- The extension resolves the TrainingPeaks athlete id to a PlanMyPeak athlete through a
  **new PlanMyPeak lookup endpoint**. An athlete that PlanMyPeak does not resolve for the
  signed-in coach shows "not linked" and no data. The extension never guesses a match.
- Two ways to open the panel, both on a user gesture (Chrome requires one):
  - a small **chip** on the TrainingPeaks page that carries no PlanMyPeak data;
  - an **Open athlete panel** entry in the popup, plus a keyboard command.
- Once open, the panel **follows the tab**: it updates as the coach moves between athletes
  and never shows one athlete's data under another athlete's name.
- New manifest permission `sidePanel`, a `side_panel`-capable extension page, and a
  `commands` entry.

Nothing existing changes behaviour: the popup, the import overlay, the site-control
channel, workout capture, the New Workouts tab and the action badge stay as they are. The
toolbar icon keeps opening the popup.

## Capabilities

### New Capabilities

- `tp-athlete-context`: recognising which TrainingPeaks athlete a tab is showing from its
  URL, and resolving that athlete to a PlanMyPeak athlete for the signed-in coach.
- `athlete-side-panel`: the side panel itself: where it is available, how it is opened,
  what it shows, how it follows navigation, and the states in which it shows no data.

### Modified Capabilities

None. This repository has no archived specs yet, and no in-flight capability changes
requirements because of this change.

## Impact

- **Depends on a PlanMyPeak lookup endpoint that is built last**
  (`GET /api/backend/athletes/lookup/training-peaks/{trainingPeaksAthleteId}`, returning
  the PlanMyPeak athlete id and display name, or 404; the path is not final). The
  extension is built first, against a **dev-only lookup mock**: one fixed pair of a
  TrainingPeaks athlete id and the PlanMyPeak athlete id it stands for, kept out of the
  repository and injected at build time; every other athlete is "not found". It exists
  in local-target builds only, on the staging and local
  PlanMyPeak environments, and never in a distribution build. The change is
  released only once the real endpoint is in production; before that a released panel
  could only show "not linked".
- **Reads two endpoints the portal already calls**: the athlete's training-load series and
  weekly summary under `/api/backend/athletes/{athleteId}/…`. No change to either.
- **Manifest**: adds `sidePanel` to `permissions`, a `commands` entry and a
  `minimum_chrome_version`. Whether the new permission triggers a re-approval prompt on
  update is to be confirmed before release.
- **New code**: a side-panel page (`src/sidepanel/`), a pure URL helper, three
  `RuntimeMessage` types served by the background, a small content script for the chip on
  TrainingPeaks origins, and a popup entry. Shared hooks (`usePlanMyPeakAccountMatch`,
  PlanMyPeak auth, environment) are reused, not copied.
- **Not exposed to web pages**: none of the new messages is a site-control request type, so
  the PlanMyPeak page cannot call them and `PING.supports` does not grow.
- **Health telemetry**: one new anonymous event for failed panel reads (operation enum,
  failure code, HTTP status; no athlete data) and the crash event's surface widened to
  include the side panel. `PRIVACY.md` and `docs/PRIVACY_AND_PERMISSIONS.md` are updated
  in the same commit. No usage or success events.
- **No new host permission**: the reads go to PlanMyPeak origins already granted.
- **Non-goals**: writing anything to PlanMyPeak or TrainingPeaks from the panel; notes,
  weekly review, power profile or wellness; an in-page panel inside TrainingPeaks; athlete
  names in the New Workouts tab; opening the panel automatically without a user gesture;
  changing the action badge.
