---
id: TASK-60
title: Link ingredients to steps by hand in the recipe editor
status: Done
assignee: []
created_date: '2026-12-14T12:25:20Z'
updated_date: '2026-12-15T14:04:27Z'
labels:
  - app
dependencies: []
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
After TASK-55 cook mode links about 90% of ingredient rows to a step automatically. The rest needs a person: steps that use a collective word ('de kruiden', 'de groente', 'de likeuren') for specific ingredients, steps that name only the first part of a compound ('bouillon' for a bouillon cube), recipes with more than one 'the other ingredients' step, dry or wet ingredients that are not on the fixed lists, 'the ingredients for the ...' without a matching group, synonyms, rows that hold several ingredients, and ingredients that no step names. In the recipe editor an editor can pick, per step, which ingredients it uses; those choices win over the automatic links. Optional extension: AI suggestions per recipe for the unlinked rows that an editor approves, as in TASK-22.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 In the recipe editor each step can be given ingredients by hand
- [x] #2 Links set by hand are stored with the recipe and win over the automatic ones in cook mode
- [x] #3 The editor shows which ingredients no step uses yet
- [x] #4 Optional: AI suggestions for the unlinked rows, approved by an editor
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1 (data and cook mode): migration 0020 adds step_ingredients (step_id, ingredient_id, source manual|ai), both cascading with the rows that a save recreates. RecipeBody and Recipe get stepLinks [{ step, ingredient, source }], with ingredient as the row number across all groups in order; the schema checks that each link points at an existing step and row and that a pair occurs once (400 otherwise); older snapshots and import files default to no links. The save writes all links in one statement through json_each, so a recipe with many links stays within the D1 query limit. Reads return them sorted. Versions keep them in the snapshot and a restore brings them back; the history names links that came and went ('Koppeling erbij: stap 2 gebruikt boter (AI)'). The editor keeps links on its row and step keys, so they move with reordered rows and go with removed or empty ones; there is no UI for them yet (slice 2). Cook mode: an ingredient with any explicit link is in exactly those steps, before the dry, wet and 'other ingredients' steps; the matcher does the rest.

Review slice 1 (Nora): important point fixed: the history matches links across inserted, removed and changed steps through the same LCS as the step lines, and rows by name and group, so a moved link is not reported as gone and new. Suggestion, to decide before slice 2 or the backfill: a PUT without stepLinks (an older app version that has not reloaded yet) saves no links and so drops them; make stepLinks required in recipeBody and keep the default only for restoring older versions. Nit fixed: one doc comment per function.

A re-import (db:import) recreates the recipes it imports, and with them their steps and ingredients, so their links go too; cook mode then falls back to the matcher. Plan (agreed with Vera): slice 2 editor UI (AI links marked 'AI', ticking by hand makes 'manual', turning an AI link off and on may become 'manual'); slice 3 'Stel koppelingen voor' button, suggestions with source 'ai'; slice 4 backfill of the recipes with unlinked rows through a protected endpoint that shares the suggest code and saves at once as 'ai', with a version per recipe (reason 'AI-koppelingen toegevoegd'), reviewed by Nora before it runs on production.

Slice 2 (2026-12-15): stepLinks is required in the POST and PUT body; an app from before the links gets a 400 'Ververs de app en bewaar opnieuw' and the editor keeps the form. Restore fills in [] for a snapshot without links; the import keeps the default. In the recipe editor every step with text shows the ingredients cook mode will show for it, as a link button that opens toggles per ingredient (a fieldset named 'Ingrediënten bij stap N'). An AI link carries an 'AI' mark, an automatic one (found in the step text) has a dashed edge in its off state. Changing a row that only had automatic links first turns those into links by hand, so nothing else moves; turning a link on is always 'manual', also when it came from AI. Above the steps the editor lists the named rows no step uses ('Nog bij geen stap'). Limitation: a row whose last link is turned off goes back to the matcher, so it can show up again where the step text names it.

Review slice 2 (Nora): important point fixed: toggleLink ignores links to a removed or emptied step, as cook mode does, so turning a chip off there no longer adds a link. Suggestion kept as the known limitation above: turning off the last link of a row that the step text names leaves it on (back to the matcher); a real fix needs a 'no step' state in the data.

Slice 3 (2026-12-15): POST /api/edit/links/suggest (editors only, under /edit) takes the named ingredients, the steps and the indexes of the loose rows, calls @cf/zai-org/glm-4.7-flash through the AI binding once, without thinking (chat_template_kwargs.enable_thinking false), with a forced link_steps tool call, temperature 0 and the trial's v2 prompt. It keeps only valid ids of loose rows and steps that exist, and for each row only the first step named. The reported neurons are added to the shared daily AI budget of worker/ai.ts; a call is refused (429) below 20 neurons left. It times out after 20 s (504 'Het voorstel duurt te lang'), a failing model gives 502 and counts nothing, nothing loose asks nothing. In the editor 'Stel koppelingen voor' shows next to 'Nog bij geen stap'; suggestions land in the draft as AI links (marked 'AI', aria-label 'naam (AI)') and are only stored on Bewaar. One real call through the binding in local dev: 200 in 1.5 s, about 6 neurons, roomboter to the step with 'boter' and two herbs to the step with 'de kruiden'.

Review slice 3 (Nora): both important points fixed. Suggestions are added to the draft as it is when the answer comes, so toggles made while waiting stay; the button only shows when there is a step with text. Also done: a row whose only link points at a removed or empty step counts as free for a suggestion. Suggestions not done, kept here: mark the day's budget as spent when the model reports its daily limit (the photo path does); a call that finishes after the 20 s timeout uses neurons that are not counted; the request limits (80 rows, 40 steps, 2,000 characters a step) are not in the recipe schema, so a very long recipe would get an English error.

Nit from the follow-up review (not done): addSuggestions does not check that the suggested step and row still exist in the draft or that the pair is new; a step removed while waiting gives an invisible dead link that counts in 'N voorstellen' and is dropped on save, and a very unlikely order can give a duplicate pair that the server refuses.

Slice 4 (2026-12-15), the backfill: POST /api/edit/recipes/:slug/links/ai { loose } (editors only) loads the stored recipe, asks the same suggestLinks as the editor button and saves the suggestions at once as source 'ai', only for rows without a link of their own, in one batch with a baseline (when the recipe has none) and an 'edit' version with reason 'AI-koppelingen toegevoegd (N)'; nothing to add changes nothing. DELETE /api/edit/links/ai removes every AI link and gives each recipe that had one a version 'AI-koppelingen verwijderd'; links by hand stay. Mijn has a row 'Koppelingen' in Receptenboek (/beheer/koppelingen): 'AI-koppelingen voor N recepten' asks first (with the estimated AI points), then calls the endpoint recipe by recipe with the loose rows the cook mode matcher leaves, shows progress, stops at the first error and says how many it added; 'Alle AI-koppelingen verwijderen' asks first. The report per recipe for the mission home is made from D1 after Dirk runs it.

Review slice 4 (Nora): ready. Suggestions not done: after an error the page does not reload the book, so it shows old counts and a new run asks AI again for rows that are already linked (the server filters them, but it costs AI points); the success message counts recipes, not the links added, also for recipes where AI found nothing; a save of the recipe during the AI call (about 1.5 s) can shift the row positions, so a link may land on another ingredient or hit the primary key.

Follow-up of Nora's slice 2 suggestion (Vera): a chip whose last link cannot be turned off, because the step text names the row and the matcher would find it again, is disabled with the title 'Deze stap noemt dit ingrediënt' instead of doing nothing silently. No 'in no step' state was added. The removed-step fix itself was already in 6216a47 (links to a removed or emptied step do not count in toggleLink, cook mode and the save).

Review of the chip hint (Nora, light): ready. Suggestion not done: a locked chip has no style of its own and a title does not show on touch, so on a phone a tap still visibly does nothing; a muted style or a visible hint would help.

Slice 4 polish (Nora's suggestions 1 and 2, Vera): after an error the backfill reloads the book, so the page shows what did get saved and a new run only asks for the rows still loose; the success message counts the links added and the recipes that got one ('12 AI-koppelingen toegevoegd in 9 recepten'), or says 'AI vond geen koppelingen.'

Slice 3 follow-up (Vera): when the model reports the account's daily limit, the suggest path marks the day's budget as spent, as the photo path does, so the app stops asking today; the request limits answer in Dutch ('Dit recept is te lang om koppelingen voor te laten voorstellen.', 'Er zijn nog geen stappen.'). Still only noted: neurons of a call that finishes after the 20 s timeout are not counted.

The locked chip now has a muted style (opacity 0.6), so on a phone a tap that does nothing is expected (Nora's suggestion on the chip hint).

Nora's slice 3 nit, done (client only, Vera: no new review): addSuggestions skips suggestions for steps that are gone or empty and rows that are gone or unnamed in the draft as it is when the answer comes, and pairs that exist already, so the count in the editor only counts links that were really added.

Backfill stop (Vera): at an error, also the model's daily limit (which marks the day's budget as spent since 3993fab), the backfill stops and says how many recipes are done and how many links were added; it reloads the book, so starting again goes on with the recipes that are still loose.

Chip hint on touch (Nora's suggestion, Vera): when an open step has a locked chip, a line under the chips says 'Gedimd: de stap noemt dit ingrediënt, dus het hoort er altijd bij.', linked to those chips with aria-describedby, so the explanation also shows on a phone. The muted .chip:disabled style was already live (fdded70).

Backfill run by Dirk on 2026-12-15 at 12:26 (11:26 UTC): 63 AI links in 26 recipes, one version per recipe (Ramen got a second round). Unlinked rows went from 79 in 28 recipes to 16 in 8. Checked by hand: all right except one doubtful link (vanille-extract on the dry ingredients step of the hot chocolate). Report in the mission home.
<!-- SECTION:NOTES:END -->
