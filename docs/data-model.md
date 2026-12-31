# Data model

The recipe book lives in Cloudflare D1. The schema is defined in `migrations/0002_recipes.sql`; the
TypeScript shapes are in `shared/types.ts`.

## Import format

Imports and the dev seed write recipes with `insertRecipe(db, recipe)` from `worker/db/recipes.ts`.
An import file is a JSON array of these objects; `npm run db:import -- <file>` validates it
(`worker/db/import.ts`) and loads it (see [development notes](development.md#importing-recipes)).
It takes a `RecipeInput`, which is the JSON shape an import should produce, one object per recipe:

```json
{
  "slug": "appeltaartje",
  "title": "Appeltaartje",
  "chapter": "desserts",
  "number": 1,
  "countryCode": "NL",
  "servings": { "min": 6, "max": 8 },
  "labels": [{ "slug": "vegan", "possible": true }],
  "ingredientGroups": [
    {
      "name": "Voor het deeg",
      "ingredients": [
        { "amount": { "min": 200, "max": null }, "unit": "g", "name": "bloem", "note": null },
        { "amount": { "min": 2, "max": 4 }, "unit": "el", "name": "water", "note": "ijskoud" },
        { "amount": null, "unit": null, "name": "zout", "note": "naar smaak" }
      ]
    }
  ],
  "steps": ["Kneed het deeg.", "Bak 45 minuten."],
  "note": "Kan een dag van tevoren gemaakt worden.",
  "photoKey": null
}
```

| Field | Rules |
| --- | --- |
| `slug` | Unique, lowercase, words joined with `-`. Used in the URL `/recept/<slug>`. |
| `title` | As shown in the book. |
| `chapter` | Slug of an existing chapter: `hoofdgerechten`, `soepen`, `sauzen`, `desserts`, `dranken`. |
| `number` | Position in the chapter (the `7` in page code `1-7`), or `null`. |
| `countryCode` | ISO 3166 alpha-2 code in capitals (`GR`, `SR`, `ID`), or `null`. The app derives the Dutch name and the flag. |
| `sourceUrl` | Optional. The `http(s)` page the recipe came from, shown as "Bron: <host>", or `null`. Leave it out in files from before the field. |
| `servings` | `{ "min": 2, "max": 3 }` for "2-3 personen", `{ "min": 4, "max": null }` for "4 personen", or `null` when the book gives none. Whole numbers, `max >= min`. |
| `labels` | Label slugs, in the book's order: `groenten`, `vlees`, `vegan`, `mager`, `tijdrovend`, `alcoholvrij`. `possible: true` for "mogelijk" (only used for vegan and alcoholvrij). `tijdrovend` is the book's own label, copied as is; the app filters it out with "Niet tijdrovend". |
| `ingredientGroups` | At least one group. `name` is `null` for the ungrouped list, or the heading without the colon ("Voor de kofta"). |
| `ingredientGroups[].ingredients[].recipe` | Optional. The slug of another recipe this row is (a sauce with its own recipe); never the recipe's own slug. A link to a recipe that is not (yet) there is kept and works once that recipe is imported. |
| `ingredientGroups[].ingredients[].recipeMode` | Optional, only with `recipe`. `"buy"` when that recipe is bought ready-made; absent (or `"make"`) means it is made, and the shopping list then lists its ingredients instead of the row. |
| `amount` | Number or range (`min`, `max`), decimals as numbers (`0.25`, not "¼"). `null` for free text such as "sambal of chilipepers". |
| `unit` | The singular name of a unit in the `units` table (`g`, `ml`, `el`, `tl`, `bol`, `teen`), or `null` for counts ("4 uien"). The editor refuses other units; `insertRecipe` does not check them. |
| `name` | The ingredient itself ("knoflook", "Griekse yoghurt"). |
| `note` | Extra words after the name ("in blik", "fijngehakt", "naar smaak"), or `null`. |
| `steps` | Plain text, one string per bullet, without the bullet. |
| `note` (recipe) | Free text below the ingredients (serving tip, variation), or `null`. |
| `photoKey` | `null` until photos exist (slice 6). |

`insertRecipe` writes a recipe in one batch: an unknown chapter or label slug, a negative amount or
`max < min` fails the whole recipe.

## Tables

| Table | Holds |
| --- | --- |
| `chapters` | `slug`, `name`, `color` (design token: terracotta, saffron, herb, plum, teal), `position`. Seeded with the five chapters. |
| `labels` | `slug`, `name`, `icon` (a Lucide icon name such as `timer`), `position`. Seeded with the six labels. |
| `recipes` | `slug`, `title`, `chapter_id`, `number`, `country_code`, `servings_min`, `servings_max`, `note`, `photo_key` (R2 key in `recepten-photos`), `photo_source` (`upload` or the Workers AI model id), timestamps. |
| `recipe_labels` | `recipe_id`, `label_id`, `possible` (0 or 1). |
| `ingredient_groups` | `recipe_id`, `position`, `name` (nullable). |
| `ingredients` | `group_id`, `position`, `amount_min`, `amount_max`, `unit`, `name`, `note`. No `amount_min` means free text. |
| `units` | `name` (singular, unique), `plural`, `kind` (`gewicht`, `volume`, `stuk` or null, for later conversion), `position`. Seeded in migration 0007. Renaming a unit also renames it in `ingredients`; only an unused unit can be deleted. The app shows the plural when the shown amount is above 1. |
| `steps` | `recipe_id`, `position`, `text`. |

Deleting a recipe cascades to its labels, groups, ingredients and steps.

`ai_usage` keeps the estimated Workers AI neurons per UTC day (`day`, `neurons`).

## Auth tables

`user`, `session`, `account`, `verification` and `passkey` belong to Better Auth (migration
`0004_auth.sql`, generated for v1.7.30 with the passkey plugin). `invites` holds one-time invite
codes: `code_hash` (SHA-256 of the code), `email`, `created_at`, `expires_at` and `used_at`.
