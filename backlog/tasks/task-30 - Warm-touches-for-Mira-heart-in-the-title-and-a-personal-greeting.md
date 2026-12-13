---
id: TASK-30
title: 'Warm touches for Mira: heart in the title and a personal greeting'
status: Done
assignee: []
created_date: '2026-12-12T23:59:18Z'
updated_date: '2026-12-13T00:00:57Z'
labels:
  - ui
dependencies: []
ordinal: 29000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Title becomes 'Ons receptenboek ♡' in the top bar, the overview and the web app manifest. Signed-in editors see a personal greeting on the overview with their first name from the existing user name (no names in code, the repo is public). Signed out there is no greeting.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The wordmark and the overview title read 'Ons receptenboek ♡'; the heart is hidden from screen readers
- [x] #2 The manifest name is 'Ons receptenboek ♡' and short_name stays short
- [x] #3 Signed in, the overview greets with the first name from the session, for example 'Hoi <name> 💛 wat eten we vandaag?'
- [x] #4 Signed out, or without a name, the overview shows 'Wat eten we vandaag?' as before
- [x] #5 No new endpoint; tests cover both states
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Heart in the wordmark (TopBar, overview) and the manifest (name 'Ons receptenboek ♡', short_name 'Recepten ♡'), aria-hidden. The editor context now carries firstName, the first word of the session user name; the overview h1 reads 'Hoi <name> 💛 wat eten we vandaag?' for signed-in editors, with the greeting on its own line. No new endpoint. On desktop the overview h1 stays visually hidden as before, so the greeting shows on phones and tablets.
<!-- SECTION:NOTES:END -->
