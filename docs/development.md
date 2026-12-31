# Development

Technical setup and operations for the recipe book.

A recipe book PWA for two home cooks. React + Vite single-page app with an API Worker, served as one
Cloudflare Worker with Static Assets and backed by D1.

## Requirements

- Node.js 26 (see `.nvmrc`) with npm 12. npm 12 only runs the dependency install scripts listed
  in `allowScripts` in `package.json`; CI installs npm 12 for the same reason.
- No Cloudflare account needed for local development

## Run locally

```sh
npm ci
npx playwright install chromium   # once, for the e2e tests
npm run db:seed                   # optional: made-up recipes in the local database
npm run dev
```

`npm run dev` applies the D1 migrations to a local database in `.wrangler/` and starts Vite with the
Worker on <http://127.0.0.1:5173>. The API lives under `/api`, for example
<http://127.0.0.1:5173/api/health>.

Public read endpoints: `GET /api/chapters`, `/api/labels`, `/api/recipes` (all recipes with
ingredients and steps, in one call for offline caching) and `/api/recipes/:slug`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Local dev server with HMR and the Worker in the Workers runtime |
| `npm run build` | Production build of the app and the Worker into `dist/` |
| `npm run preview` | Build, apply local D1 migrations, then serve the build in the Workers runtime |
| `npm test` | Vitest: app tests in jsdom, Worker tests in the Workers runtime |
| `npm run e2e` | Playwright tests against `npm run preview`, with seeded fixtures in a separate local state (`.wrangler/e2e`); set `E2E_PORT` when port 4173 is taken |
| `npm run lint` | Biome lint and format check (`npm run format` fixes) |
| `npm run typecheck` | Checks generated Worker types are current, then `tsc -b` |
| `npm run cf-typegen` | Regenerates `worker-configuration.d.ts` after a `wrangler.jsonc` change |
| `npm run db:migrate` | Applies D1 migrations to the local database |
| `npm run db:seed` | Replaces the local recipes with the made-up fixtures in `fixtures/` |
| `npm run db:import -- <file>` | Loads a recipe import file into the local database (see Importing recipes; `db:import:remote` for production) |
| `npm run deploy` | Build and deploy the Worker with your local Wrangler login (see below) |
| `npm run invite` | Creates a one-time invite link for an editor (see Editors and login) |
| `npm run icons` | Regenerates the app icons in `public/icons/` from `logo.svg` |

## Editors and login

Reading is public. Editing needs a passkey (Better Auth on D1). Only the addresses in
`EDITOR_EMAILS` can become editors; there is no e-mail or password login.

- Local: `cp .dev.vars.example .dev.vars`. The example lists two test addresses.
- Production: `npx wrangler secret put BETTER_AUTH_SECRET` (a long random string) and
  `npx wrangler secret put EDITOR_EMAILS` (comma-separated). Neither goes into the repo.
- An editor joins with a one-time invite link: `npm run invite -- <email>` locally, or
  `npm run invite -- <email> --remote --origin https://<app-host>`. The link is valid for 7 days
  and stops working once that editor has a passkey. It signs the editor in and asks for a passkey.
- Recovery is a second passkey: on `/account` a signed-in editor adds one for another device. A
  session older than a day first confirms with an existing passkey. The last passkey cannot be
  removed. Deletes go through `/api/auth/editor/delete-passkey`, which counts and deletes in one
  statement.
- Editors edit in the app: the pencil on a recipe, "Nieuw" in the tab bar or "Nieuw recept" on a
  laptop, and `/beheer` for chapters and labels. Visitors who are not signed in get a login sheet.
- Write routes live under `/api/edit/*` (recipes, chapters, labels): 403 when the `Origin` is not the app itself, 401 without
  an editor session. Sessions last a year and slide forward on use.
- `/api/auth/*` is rate limited per IP with the Workers rate limiting binding `AUTH_RATE_LIMIT`.
- Auth answers 500 when `BETTER_AUTH_SECRET` is missing or shorter than 32 characters.

## Picnic

The household links one Picnic account in Mijn > Boodschappen; it is shared by all editors. The
Worker talks to Picnic's unofficial app API (`worker/picnic/`): it logs in, asks for the SMS code
and keeps only Picnic's auth key, encrypted with AES-GCM. The password is never stored.

- `PICNIC_KEY_SECRET` encrypts the key. Production:
  `openssl rand -base64 32 | npx wrangler secret put PICNIC_KEY_SECRET`. A new value makes the
  stored key unreadable, so the household links again.
- `PICNIC_ENABLED` is the kill switch, a secret so it changes without a deploy:
  `echo true | npx wrangler secret put PICNIC_ENABLED` turns Picnic on, `false` (or no value)
  turns every Picnic endpoint off.
- Locally both come from `.dev.vars` (see `.dev.vars.example`). Tests fake Picnic and never call it.

### Lost every device

When an editor has no working passkey left, create a reset invite:

```sh
npm run invite -- <email> --reset-passkeys --remote --origin https://<app-host>
```

This removes that editor's passkeys and sessions and voids their older invites, in one batch with
the new invite. The editor opens the new link and makes a passkey on the new device.

## Production

The app runs on https://recepten.dirkluijk.nl, a Workers Custom Domain (`routes` in
`wrangler.jsonc`, `APP_HOST`). Requests go through the Worker, except hashed assets and icons:
plain http goes to https, the old https://recepten.dirkluijk.workers.dev address answers with a
301 (308 for writes) to the same path on the new domain, and its `/sw.js` is a small service worker that clears the old
caches, unregisters itself and opens the page on the new domain, so installed apps move along.
Login and editing only work on `APP_HOST` and on localhost; passkeys belong to that host.

## Deploy

Every push to `main` deploys itself. The `deploy` job in `.github/workflows/ci.yml` runs after
`check` and `e2e` pass: it applies the remote D1 migrations, runs `npm run deploy` and checks that
https://recepten.dirkluijk.nl answers and serves a bundle with the commit's short sha (the version
line on the Mijn page). A CI run on `main` is never cancelled once it started, so a deploy never
stops halfway; a newer push waits and replaces any run still waiting. Do not re-run an older run
on `main`: it would deploy older code over newer.

The job uses the GitHub environment `production`, limited to `main`, with two secrets:
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Without them the job skips the deploy. The
token is an account-owned API token with Workers Editor and D1 Write on the account and Zone
Workers Routes Write on `dirkluijk.nl`.

A migration therefore runs on production as soon as its commit lands on `main`: get the review
first. By hand, with a local `wrangler login`:

```sh
npm run db:migrate:remote                  # apply migrations to the remote D1 database
SEED_FIXTURES=yes npm run db:seed:remote   # preview only: replaces all remote recipes with fixtures
npm run deploy                             # build and deploy the Worker
```

## Importing recipes

The real recipes live outside this repository, in an import file: a JSON array of `RecipeInput`
(see `docs/data-model.md`). Load it with:

```sh
npm run db:import -- /path/to/recipes.json          # local database (applies migrations first)
npm run db:migrate:remote                           # remote: migrations first
npm run db:import:remote -- /path/to/recipes.json   # remote database
```

> [!WARNING]
> The book was imported into production once, on 2026-12-12. Since then the app is the source of
> truth for the recipes. Do not run `db:import:remote` again without agreement: it overwrites edits
> made in the app to the imported recipes. Their version history is kept: the import deletes and
> inserts the recipe, the versions keep their slug (`recipe_id` is null for a moment) and the same
> import links them to the new recipe again. A recipe with a history then gets the imported state as
> a version, shown as "Bijgewerkt buiten de app". A deleted recipe keeps its versions too, unlinked.
> Imported recipes without a history get no versions until their first edit.

The file is validated before anything is written. Recipes with the same slug and the made-up
fixtures are replaced; recipes created in the app with other slugs stay. Running it again gives the
same result, but it overwrites edits made in the app to the imported recipes. The generated SQL
goes to a temporary file outside the repository and is removed afterwards.

## Photos

Recipe photos live in the R2 bucket `recepten-photos` (binding `PHOTOS`) and are served from
`/api/photos/:key` with a long cache; a new photo always gets a new key. Editors upload from the
editor: the browser scales the photo to at most 1600 px and sends a JPEG. The service worker keeps
the photos of recipes you looked at (at most 150, for half a year), not all of them.

### AI images

Editors can let Workers AI make a photo (binding `AI`): FLUX.2 Klein 4B at 1024x1024, or 9B on a
retry. The result is a candidate in R2 under `candidates/` (expires after a day) until an editor
approves it; then it becomes the recipe photo with the model id as its source, and the app labels
it "AI-beeld". The free allocation is 10,000 neurons per UTC day (4B about 105, 9B about 1,364);
`ai_usage` keeps an estimate per day and the API refuses with a clear message when it runs out.
`/beheer` lists recipes without a photo one at a time; there is no bulk run on purpose.
An optional hint ("Aanwijzing", at most 200 characters, not stored) is added to the prompt as
extra wishes that go before the style, in the language it was typed in.

Workers AI only runs remotely. Tests and e2e run without it; use `RECEPTEN_REMOTE_AI=1 npm run dev`
with a Wrangler login to try it locally (it uses the real daily budget).

## Offline

The app is a PWA. The service worker (vite-plugin-pwa, Workbox) precaches the app shell and fonts,
answers `/api/*` network first with a cache fallback, and keeps photos cache first. After the book
has loaded, the app checks that the book data and every photo are in the cache and shows when
everything is ready for offline use. The service worker only runs in builds, so use
`npm run preview` to try it locally.

After a deploy the new service worker waits. The app checks for it every hour and when it comes
back to the foreground, then shows "Nieuwe versie beschikbaar" with a Vernieuwen button. It never
reloads by itself, and it holds the message back while a recipe, chapter or label is being edited.

## Layout

- `src/`: the React app
- `worker/`: the API Worker
- `shared/`: types shared by the app and the Worker
- `fixtures/`: made-up recipes for development and tests
- `scripts/`: local maintenance scripts
- `migrations/`: D1 migrations (`npx wrangler d1 migrations create DB <name>`)
- `e2e/`: Playwright tests
- `docs/`: data model and import format
- `backlog/`: tasks, managed with [Backlog.md](https://github.com/MrLesk/Backlog.md)

## Private data

This repository is public. Recipe data, the source PDF and photos never go into Git; see
`.gitignore`.
