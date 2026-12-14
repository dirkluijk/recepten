---
id: TASK-55
title: Link compound ingredients to their steps in cook mode
status: Done
assignee: []
created_date: '2026-12-14T11:06:34Z'
updated_date: '2026-12-14T12:25:20Z'
labels:
  - app
dependencies: []
ordinal: 55000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Cook mode links an ingredient to a step when the step names it (src/cook/match.ts). Many are missed: a compound in the list with its head word in the step (roomboter and boter), steps that say 'the other ingredients', irregular plurals and synonyms. Step 1 measures it on the live recipes (report outside the repo), step 2 handles compounds, step 3 (suggestions per recipe that an editor approves) comes later.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A measurement of unlinked ingredients per cause, outside the repo
- [x] #2 A compound in the list links to a step that names its head word, and an ingredient links to a step compound that ends in it
- [x] #3 No false links when two ingredients share a head word or the head is generic
- [x] #4 Unit tests on made-up examples
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Step 1 (measured 2026-12-14 on the live recipes, read-only through GET /api/recipes): 393 of 813 ingredient rows (48%) were linked to no step. By cause, estimated with a heuristic and checked by hand in samples: about 267 sit in recipes whose steps say 'the other/all/dry ingredients', 35 are spelling or inflection (irregular plurals, an apostrophe plural, a trailing 'in blik' or text in brackets), 28 are compounds named by their head word, 16 by their first part, 22 by a collective word such as 'kruiden', 14 are one row with several ingredients, 6 are synonyms and 5 are not named at all. The full report and the script stay outside the repo, in the mission home. Step 2: match.ts now links a compound in the list to a step that names its head word (at least four letters with three in front, or vis, kip, ham) and an ingredient to a step compound that ends in it; not when another ingredient has the same head or is named exactly like it, and not for generic heads (pasta, saus, sap, mix, poeder, water, appel) or ordinary words a name ends in (ander, even, over, onder, rest, deel, door). On the live recipes that adds 26 links and drops none (checked one by one); unlinked rows go from 393 to 370. Step 3, suggestions per recipe that an editor approves, is not built; the proposal is to first link 'the other ingredients' steps and the irregular forms in code.

Step 1 and 2 of the proposal (2026-12-14): ingredientsForSteps links a step that adds 'all/other/remaining ingredients', 'the rest of the ingredients' or plain 'the ingredients' (not 'the ingredients for the ...') to every ingredient no step names, only when exactly one step of the recipe says so; with two or more it adds nothing. 'Dry/wet ingredients' does not count. Cook mode uses it. The matcher also reads irregular plurals (tomaat/tomaten, noot/noten, peer/peren without turning peren into 'per', ei/eieren), an apostrophe plural, text in brackets and a trailing 'in blik', 'uit pot', 'zonder pit' or 'uitgelekt'. On the live recipes unlinked rows go from 370 to 126 (16%), in 34 recipes instead of 75; 244 links added, none dropped, checked by hand. Step 3 waits for Dirk.

Third code step (2026-12-14): 'alles' and 'de rest' (not 'de rest van de ...') count as 'the other ingredients' under the same once-per-recipe rule. A step about 'the dry ingredients' gets the unnamed ones on a fixed dry list (bloem, meel, suiker, bakpoeder, zout, cacao, maizena, havermout, kaneel, nootmuskaat, gist, baksoda, kokosrasp) and one about 'the wet ingredients' those on a wet list (melk, ei, eieren, boter, olie, water, yoghurt, room, kwark, honing, extract), by the last word or a compound's end; anything else stays unlinked. Then 'the other ingredients' gets what is left. 'The ingredients for the ...' already works through the group word and is left alone without a group. Live recipes: 126 to 79 unlinked rows (9.7%), 47 links added, none dropped.

Closed (2026-12-14, Dirk's choice): end result on the live recipes 393 to 79 unlinked ingredient rows (48% to 9.7%), in 28 instead of 77 recipes. The rest is left for linking by hand in the editor (TASK-60): collective words such as 'kruiden' or 'groente' (22), only the first part of a compound named (11), recipes with several collective steps, dry or wet ingredients off the lists, or 'for the ...' without a group (16), and about 30 for spelling, synonyms, rows with several ingredients or ingredients named nowhere. Suggestions per recipe were not built.
<!-- SECTION:NOTES:END -->
