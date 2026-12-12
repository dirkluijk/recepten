# recepten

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

| Script               | What it does                                                            |
| -------------------- | ----------------------------------------------------------------------- |
| `npm run dev`        | Local dev server with HMR and the Worker in the Workers runtime         |
| `npm run build`      | Production build of the app and the Worker into `dist/`                 |
| `npm run preview`    | Build, then serve the build locally in the Workers runtime              |
| `npm test`           | Vitest: app tests in jsdom, Worker tests in the Workers runtime         |
| `npm run e2e`        | Playwright smoke tests against `npm run preview`                        |
| `npm run lint`       | Biome lint and format check (`npm run format` fixes)                    |
| `npm run typecheck`  | Checks generated Worker types are current, then `tsc -b`                |
| `npm run cf-typegen` | Regenerates `worker-configuration.d.ts` after a `wrangler.jsonc` change |
| `npm run db:migrate` | Applies D1 migrations to the local database                             |

## Layout

- `src/`: the React app
- `worker/`: the API Worker
- `shared/`: types shared by the app and the Worker
- `fixtures/`: made-up recipes for development and tests
- `scripts/`: local maintenance scripts
- `migrations/`: D1 migrations (`npx wrangler d1 migrations create DB <name>`)
- `e2e/`: Playwright tests
- `backlog/`: tasks, managed with [Backlog.md](https://github.com/MrLesk/Backlog.md)

## Private data

This repository is public. Recipe data, the source PDF and photos never go into Git; see
`.gitignore`.
