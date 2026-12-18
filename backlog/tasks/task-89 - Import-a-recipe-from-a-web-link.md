---
id: TASK-89
title: Import a recipe from a web link
status: In Progress
assignee:
  - '@dave'
created_date: '2026-12-18T09:15:38Z'
updated_date: '2026-12-18T09:27:17Z'
labels:
  - app
dependencies: []
ordinal: 89000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
AI-assisted import of a recipe from a URL into the book, for editors only: the recipe text comes over translated to Dutch and fitted to the book's structure (ingredients with units, steps), for the editor to check before saving. Images are never copied (copyright). Refinement is running: research by Sjoerd (import-link.md in the mission home) and a concept by Jules.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Only editors can import: POST /api/edit/import/link sits behind the editor session and the origin check
- [ ] #2 Fetching: only GET over https to a public host on the default port, no credentials in the URL, no cookies or auth sent; redirects are followed by hand with every hop checked again, at most 3; a timeout; at most 2 MB, read as a stream; only text/html. A 403, 429, challenge, login or paywall gives a clear message and is never worked around
- [ ] #3 The JSON-LD Recipe is found also inside @graph, arrays and a @type list; HowToSection steps are flattened in order; ingredients go through the existing ingredient parser and the units list; servings only when clear, otherwise empty and marked for the editor
- [ ] #4 GLM-4.7-flash rewrites the steps briefly in Dutch in the style of the book (also when they are Dutch already) and puts the title and ingredient names in Dutch; amounts and units never go through the model; function calling, checked with Zod; counted in the shared AI budget
- [ ] #5 A new source link per recipe (migration 0026), in the editor, the import file and the versions, shown on the recipe page as 'Bron: <host>' with a link. No images are fetched or stored
- [ ] #6 The result is always an unsaved draft in the editor, opened from 'Van een link' on Nieuw recept; the editor saves it and can then use 'Stel koppelingen voor'
- [ ] #7 A page without recipe data says 'Op deze pagina vond ik geen recept.' and gives no draft; the code has one place where an AI fallback can go later
- [ ] #8 Tests with synthetic HTML fixtures and a mocked model; changelog line
<!-- AC:END -->
