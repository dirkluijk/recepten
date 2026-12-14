---
id: TASK-62
title: Trial AI links from ingredients to steps
status: Done
assignee: []
created_date: '2026-12-14T20:53:33Z'
updated_date: '2026-12-14T20:53:41Z'
labels:
  - app
dependencies: []
ordinal: 62000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Measure whether Workers AI links ingredients to steps better than the matcher in src/cook/match.ts, without changing the app. An offline script outside the repo reads the recipes read-only from production, calls @cf/zai-org/glm-4.7-flash and @cf/meta/llama-3.3-70b-instruct-fp8-fast once per recipe with a tool call that returns ingredient ids per step, validates the ids and compares with the matcher. Set: the recipes with unlinked rows, two with 'behalve', and ten that link fine. Stay well under 5,000 of the 10,000 daily neurons that the recipe photos share.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An offline script outside the repo, recipes read-only from production, Workers AI on the app's account only
- [x] #2 Per model: coverage, false links checked by hand, latency per call and neurons
- [x] #3 A report with examples where AI wins or loses and an advice
- [x] #4 Stays under 5,000 neurons
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Run on 2026-12-14 on 40 recipes (all 28 with unlinked rows, two with 'behalve', ten that link fine), one tool call per recipe with validated ids; report and script in the mission home, nothing in the app changed. About 3,000 neurons in total. GLM-4.7-flash without thinking: 7 neurons and 1.7 s median per recipe, fills 65 of the 79 unlinked rows. Llama 3.3 70B fills as many for 42 neurons and 4.0 s. GLM with thinking costs 4.5 times as much, is about 5 times slower and adds nothing. Letting AI link everything adds 71 to 141 links to later steps that only bake, fill or serve a mixture (noise in cook mode) and 6 to 10 real errors; a stricter prompt did not help. As a gap filler (matcher first, AI only for unlinked rows, only the first step it names) GLM gives 64 right of 65 and none wrong. Advice: if built, add it to TASK-60 as a 'suggest links' button in the editor that an editor approves.
<!-- SECTION:NOTES:END -->
