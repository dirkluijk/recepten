---
id: TASK-44
title: Navigation bar colour of the installed Android app
status: To Do
assignee: []
created_date: '2026-12-13T19:55:24Z'
updated_date: '2026-12-13T19:55:34Z'
labels: []
dependencies: []
ordinal: 42000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
In the installed Android app (standalone WebAPK) the system navigation bar stays light with the dark theme. The manifest has one light theme_color and background_color (#FBF7F0); the page's theme-color meta tags switch with the theme, but Chrome's default standalone path does not reliably follow them for its native bar. A static dark manifest theme_color would be a trade-off for light mode. Research with sources: android-navbar-color.md in the mission home (not in the repo). Low priority.
<!-- SECTION:DESCRIPTION:END -->
