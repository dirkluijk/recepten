---
id: TASK-43
title: /boek overflows the screen on phones
status: Done
assignee: []
created_date: '2026-12-13T19:55:24Z'
updated_date: '2026-12-14T11:06:37Z'
labels: []
dependencies: []
ordinal: 41000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On a phone, /boek is wider than the screen: the preparation steps run outside the paper. It has no tab bar, so the overflow-x safety net of TASK-36 leaves it alone. Seen in Pixel 7 and iPhone emulation while checking f407f9f.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Below 720px on screen the book pages stack: one column for ingredients and steps, smaller padding and titles, a single-column table of contents and no A4 min-height. Print keeps the A4 layout. e2e/book.spec.ts checks /boek at 390px in light and dark: no sideways scroll and no text outside or spilling from a paper. Seen while checking: in the dark theme the country and labels on the white paper use the dark theme's muted text colour and look pale; not part of this task.
<!-- SECTION:NOTES:END -->
