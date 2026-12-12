---
id: TASK-16
title: Hint for AI photos
status: Done
assignee: []
created_date: '2026-12-12T19:10:44Z'
updated_date: '2026-12-12T19:14:01Z'
labels:
  - photos
dependencies:
  - TASK-6
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Follow-up of TASK-6: editors can add an optional hint when making an AI photo, such as 'meer saus, donker bord, van bovenaf'. It goes into the prompt after the style sentence and the recipe as 'Extra wishes: ...', in whatever language the editor typed. The hint is not stored with the photo.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The AI photo block in the editor and in /beheer 'Recepten zonder foto' has an optional 'Aanwijzing' field
- [x] #2 The hint is used for 'Maak AI-beeld', 'Opnieuw' and 'Opnieuw met 9B'
- [x] #3 The server accepts at most 200 characters and refuses longer hints with a clear message
- [x] #4 The hint is not stored with the photo
- [x] #5 The prompt ends with 'Extra wishes, these go before the style above: <hint>' after the style sentence and the recipe; the hint is not translated
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The hint field sits in the shared AI photo block, so it is in the editor and in /beheer. It is sent with every try (Maak AI-beeld, Opnieuw, Opnieuw met 9B) and never stored. The server collapses whitespace, drops a trailing full stop and refuses more than 200 characters (400, 'De aanwijzing mag hooguit 200 tekens zijn.'). Two real 4B tests with the Dutch hint 'zwart bord, recht van bovenaf gefotografeerd, veel verse koriander erop' on linzencurry: with plain 'Extra wishes:' FLUX added coriander but kept the style's three-quarter view and put a black slate next to the plate; with 'Extra wishes, these go before the style above:' it shot straight from above on a dark table with coriander. So Dutch works for simple wishes, and the wording now lets a hint win over the fixed style.
<!-- SECTION:NOTES:END -->
