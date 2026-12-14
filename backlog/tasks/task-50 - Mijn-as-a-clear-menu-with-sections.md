---
id: TASK-50
title: 'Mijn as a clear menu with sections'
status: Done
assignee: []
created_date: '2026-12-14T09:30:00Z'
labels:
  - ui
dependencies: []
ordinal: 50000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The Mijn page grew into one long page: display, account, what's new, the freezer reminder, chapters, labels, units, day themes, recipes without a photo and the version, all stacked. It becomes a clear menu with sections, without losing anything, and with room for the coming plan reminder under Meldingen.

Inventory of Mijn before this task (signed in): heading with the first name; Weergave (Licht, Donker, Systeem); Account row (name in the week menu, passkeys, log out on /account); Wat is er nieuw row; Vriezerherinnering (per device: on/off, evening or morning, hour, test, offline read-only); Hoofdstukken (rename, colour, mode, add, remove); Labels (rename, icon, possible, add, remove); Eenheden (add, rename, plural, kind, reorder, remove unused); Dagthema's (emoji and name per weekday); Recepten zonder foto (AI photo one at a time, upload, skip); version line with Vernieuwen. Signed out: Inloggen and Weergave. The whole book as PDF lives on /boek, linked from the overview.

Choice: a grouped settings list in the style of iOS Settings, the same on phone and desktop (a calm column of at most 640px on desktop). Mijn shows four sections, Account, Meldingen, Receptenboek and Over de app, plus Weergave as a single inline row because it is one tap. Every heavier item opens its own subpage under `/beheer/...` with a back link to Mijn: Meldingen (the freezer reminder now, the plan reminder later), Hoofdstukken, Labels, Eenheden, Dagthema's and Foto's; Account keeps `/account`. One long page with grouped sections was the other option, but the book settings are long forms, and a list that leads to short pages scans faster on a phone, keeps the update prompt calm, and gives Meldingen a place that can grow.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Mijn is a short grouped menu with the sections Account, Meldingen, Receptenboek and Over de app, plus Weergave inline
- [x] #2 Meldingen, Hoofdstukken, Labels, Eenheden, Dagthema's and Foto's each open a subpage with a back link to Mijn, and the Mijn tab stays active there
- [x] #3 Nothing is lost: freezer reminder per device, display, account with passkeys and log out, what's new, version and refresh, all book settings, and a link to the book as PDF
- [x] #4 Meldingen is a page that can take the coming plan reminder setting
- [x] #5 Works at 375px and on desktop, signed in and signed out
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- `ManagePage` is now the menu; `ManageSectionPage` serves `/beheer/:section` (meldingen, hoofdstukken, labels, eenheden, dagthemas, fotos) and shows Niet gevonden for anything else. Both share `ManageFrame`: login when signed out, the save message, the back link (Terug naar Mijn) and the tab bar. The routes stay under `/beheer`, so old links keep working.
- Rows are a new `MenuRow` in a `MenuGroup` (`src/components/MenuRow.tsx`); Wat is er nieuw uses it too. Weergave stays one inline row. The version line with Vernieuwen sits at the bottom of Over de app.
- The Mijn tab stays active on every page under `/beheer`, and a page inside Mijn (and `/account`) slides in as one level deeper.
- Meldingen holds the freezer reminder as its own `h2` section; the coming plan reminder can be a second section on the same page and a second row under Meldingen on Mijn.
- The account page got the same back link instead of the Mijn button at the bottom. Log out and passkeys are unchanged. No server or auth flow changes.
- Checked at 375px (dark and light) and 1280px, signed in and out. Screenshots in the mission home under design/mijn-menu.
- Review notes (not changed): `AccountRow` in `src/components/AccountLink.tsx` and the `.account-row` CSS are no longer used. Going straight from one Mijn page to another (browser back or a typed URL) keeps the last save message, such as "Label bewaard." on Eenheden; a `key={section}` on `ManageFrame` would reset it. The back link does not have this.
<!-- SECTION:NOTES:END -->
