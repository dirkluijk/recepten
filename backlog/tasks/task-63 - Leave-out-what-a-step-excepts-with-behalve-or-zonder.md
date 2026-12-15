---
id: TASK-63
title: Leave out what a step excepts with behalve or zonder
status: Done
assignee: []
created_date: '2026-12-15T07:49:42Z'
updated_date: '2026-12-15T07:49:49Z'
labels:
  - app
dependencies: []
ordinal: 63000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Cook mode links an ingredient to a step that names it, also when the step names it as an exception: 'Meng alles behalve de bacon', 'Voeg kruiden (behalve kasuri methi) toe', 'Verhit een pan zonder olie of boter'. What follows behalve or zonder should not count for that step, and a step about all ingredients should not take the excepted ones either.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Words after behalve or zonder, up to the next punctuation or 'en', do not link to the step
- [x] #2 A step about all or the other ingredients leaves the excepted ones out
- [x] #3 Unit tests on made-up examples
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
match.ts strips 'behalve ...' and 'zonder ...' from a step before matching, up to the next punctuation mark or ' en ' ('zonder boter en bak de vis' only leaves out the butter). In ingredientsForSteps a step about all, the other or the dry/wet ingredients does not take an ingredient that its own exception names. On the live recipes this removes 7 wrong links (an excepted bacon, kasuri methi twice, butter in 'zonder olie of boter', cheese, crème fraîche, coconut milk) and adds none; unlinked rows stay at 79, because each of these ingredients has its own step elsewhere.
<!-- SECTION:NOTES:END -->
