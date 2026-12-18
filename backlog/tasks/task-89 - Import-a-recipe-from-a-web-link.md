---
id: TASK-89
title: Import a recipe from a web link
status: To Do
assignee: []
created_date: '2026-12-18T09:15:38Z'
labels:
  - shaping
dependencies: []
ordinal: 89000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
AI-assisted import of a recipe from a URL into the book, for editors only: the recipe text comes over translated to Dutch and fitted to the book's structure (ingredients with units, steps), for the editor to check before saving. Images are never copied (copyright). Refinement is running: research by Sjoerd (import-link.md in the mission home) and a concept by Jules.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Only editors can import; the endpoint is behind the editor session and origin check
- [ ] #2 Given a URL, the app proposes a recipe in Dutch (title, servings, ingredients with amounts and units from the units list, steps, a note with the source link) that the editor reviews and edits before saving
- [ ] #3 No images are copied from the source; the recipe can get a photo the usual way
- [ ] #4 A page that cannot be read or holds no recipe gives a clear message, without a half recipe
- [ ] #5 Scope, AI model and limits are settled in the refinement (research and concept) before building
<!-- AC:END -->
