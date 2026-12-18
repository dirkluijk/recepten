---
id: TASK-89
title: Import a recipe from a web link
status: Done
assignee:
  - '@dave'
created_date: '2026-12-18T09:15:38Z'
updated_date: '2026-12-18T09:44:23Z'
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
- [x] #1 Only editors can import: POST /api/edit/import/link sits behind the editor session and the origin check
- [x] #2 Fetching: only GET over https to a public host on the default port, no credentials in the URL, no cookies or auth sent; redirects are followed by hand with every hop checked again, at most 3; a timeout; at most 2 MB, read as a stream; only text/html. A 403, 429, challenge, login or paywall gives a clear message and is never worked around
- [x] #3 The JSON-LD Recipe is found also inside @graph, arrays and a @type list; HowToSection steps are flattened in order; ingredients go through the existing ingredient parser and the units list; servings only when clear, otherwise empty and marked for the editor
- [x] #4 GLM-4.7-flash rewrites the steps briefly in Dutch in the style of the book (also when they are Dutch already) and puts the title and ingredient names in Dutch; amounts and units never go through the model; function calling, checked with Zod; counted in the shared AI budget
- [x] #5 A new source link per recipe (migration 0026), in the editor, the import file and the versions, shown on the recipe page as 'Bron: <host>' with a link. No images are fetched or stored
- [x] #6 The result is always an unsaved draft in the editor, opened from 'Van een link' on Nieuw recept; the editor saves it and can then use 'Stel koppelingen voor'
- [x] #7 A page without recipe data says 'Op deze pagina vond ik geen recept.' and gives no draft; the code has one place where an AI fallback can go later
- [x] #8 Tests with synthetic HTML fixtures and a mocked model; changelog line
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built (Dave). Server: POST /api/edit/import/link {url} (editor session and origin check of /api/edit). worker/page-fetch.ts fetches by Dirk's rules: https only, no credentials or own port, IP literals, localhost, single-label and .local/.internal/.lan/.home/.arpa names refused; plain GET with only accept headers (no cookies, nothing of the editor's request); redirect 'manual', every Location checked again, at most 3 hops; 10 s timeout; 2 MB read from the stream (content-length checked first); text/html only; 401/403/429/451 or a cf-mitigated header give 'Deze site laat zich niet uitlezen', never worked around. worker/recipe-jsonld.ts reads JSON-LD only (Recipe as object, array, @graph, mainEntity, @type list; HowToStep/HowToSection/ItemList flattened in order; instructions as one text split on lines), strips tags and entities, never reads images; servings only for clear yields (count, range, servings/personen/porties/serves), otherwise null and servingsUnclear. worker/import-link.ts parses each line with the existing parseIngredientLine (imported from src/editor/parse.ts) and the units table, after mapping English unit words (tbsp, tsp, grams, cloves...) to the book's units without converting amounts; GLM-4.7-flash (same model and budget accounting as the step links, reserve 150 neurons) gets only title, ingredient names and notes by id, and the steps, and answers through the dutch_recipe function; Zod checks it and every id must come back once, otherwise 502 and no draft; amounts and units come from the parser, never from the model. The one place for a later AI fallback is marked in importFromLink, where a page without JSON-LD now stops with 'Op deze pagina vond ik geen recept.'. Source link: migration 0026 recipes.source_url, sourceUrl in Recipe, the editor body (optional: an older app or version keeps the stored link; null clears it), the versions and the import file (optional, docs/data-model.md); the recipe page shows 'Bron: <host>' with a link (http(s) only). Client: on /nieuw 'Van een link' with 'Haal op' fills the form as an unsaved draft in one group, keeps the chosen chapter, says where it came from and marks unclear servings; a 'Bron' field in the editor; 'Stel koppelingen voor' works on the draft as on any other. Tests: page-fetch (url rules, redirects, hops, blocked, size, timeout, html only), recipe-jsonld (shapes, sections, yields), import-link (proposal, nothing of amounts or units in the prompt, amounts kept when the model answers others, unclear servings, budget, bad answers, no recipe, blocked, 401/403), edit and import of sourceUrl, draft, editor and recipe page. Not tested against live sites: the e2e and tests never leave the machine. Jules polishes the entry and the source line.

Idea for later (Dirk decided: not in this slice): an AI fallback for pages without JSON-LD Recipe data, reading the page text with the model to propose a recipe. It would go where importFromLink now stops with 'Op deze pagina vond ik geen recept.' (worker/import-link.ts). Points to settle first: which part of the page goes to the model, the extra neurons per import, and how to keep amounts out of the model's hands when there is no structured ingredient list.

Full review (Nora) on 8de2ea6..ca15d02: not ready, one belangrijk: units the book does not know (cups, oz, lb, can...) and the rest of an amount ('1 ½ tbsp') stayed in the name, went to the model and disappeared. Fixed: '1 ½' and '1⁄2' are joined before the parser reads the line; a known foreign unit word after the amount is kept as written in the unit field (never converted) and taken out of the model's text; a name with numbers left in it, or a line the parser cannot read, keeps the page's line; such rows carry check (the page's line), the editor shows 'Controleer de eenheid/hoeveelheid. Op de pagina: …' under the row, and an unknown unit still blocks saving until the editor picks one. The model never sees these numbers or unit words. Tests: '2 cups flour', '1 ½ tbsp oil', '1 can tomatoes', '8 oz cheese', '1 1/2 lb beef', '2 x 400 g beans', '4-2 eggs'. Suggestion taken along (Vera): a link only replaces a form that holds something after asking ('Formulier vervangen?', also for what was typed while waiting).

Follow-up review (Nora) on ef099c5: not ready, one belangrijk: a unit word in no list ('1 litre stock', '8 fl oz milk') still went to the model unmarked. Fixed: more spellings (litre, liter, millilitre, milliliter, kilogram) map to the book's units; 'fl oz' is kept as one unit; stalk, sheet, knob, envelope, bag, box and bottle are kept as written; and the safety net: every row with an amount but no unit of the book is marked to check with the page's line, so a missed unit is never silent ('3 eggs' gets a check too, chosen over a list of piece words). The model's text of a marked row also drops words the units list knows ('2 x 400 g beans' sends 'beans'), with a prompt assert (Nora's suggestion). The editor says 'Controleer de eenheid' for a row with an amount and no unit of the list, otherwise 'Controleer de hoeveelheid'.

Nora: ready on 46595d7. Her nit (an editor test for 'Controleer de eenheid' on a row with an amount and no unit, '3 eggs') is added.

Polish (Jules): 'Van een link' is a quiet card on top of the new recipe with a line icon and one hint line. While fetching, the field is read-only, the card is aria-busy and a status line says it is reading and putting it in Dutch. A short input that is not a link is caught before any request. Errors show in the card instead of the top banner, with a next step for 'geen recept' and 'laat zich niet uitlezen'. After an import the card says how many points to check; rows to check get a soft yellow note with an icon and an accent border on amount and unit, and unclear servings use the same note. The source line on the recipe page has an outside link icon and the full URL as title. No server code. Unit tests for the states and messages, e2e at 390 light and 1280 dark with stand-in answers.
<!-- SECTION:NOTES:END -->
