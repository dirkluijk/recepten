# Recepten

A recipe book for two home cooks, replacing a PowerPoint cookbook and a shared note. The app is in Dutch, works offline and can be installed on your home screen.

**[Open the recipe book](https://recepten.dirkluijk.nl)**

| Browse | Recipes | Week menu | Cooking mode |
| --- | --- | --- | --- |
| ![Recipe book overview](docs/screenshots/overview.png) | ![A recipe](docs/screenshots/recipe.png) | ![The week menu](docs/screenshots/weekmenu.png) | ![Cooking mode](docs/screenshots/cooking.png) |

## What it does

- Browse recipes by chapter, search and filter, and scale ingredients to the number of servings.
- Cook one step at a time, tick off ingredients and keep the screen on.
- Plan this week and next week with a theme for each day, then look back in "Wat aten we?".
- Keep dishes to try in Inspiratie, including easy dishes without a recipe. Track what's in the Vriezer and how many portions are left. A push notification can remind you about the freezer the evening before or the morning of.
- Edit recipes with passkeys for the two editors. Add a photo by uploading one or approving an AI image.
- Share a recipe link, print, or make a PDF of a recipe or the whole book. Switch to dark mode and check "Wat is er nieuw" for changes to the app.

## Built with

React and Vite, served by one Cloudflare Worker. D1 stores the data; R2 stores photos. Every push to `main` deploys the app.

## For developers

```sh
npm ci
npm run db:seed
npm run dev
npm test
```

See [development notes](docs/development.md) for setup, tests, editing, imports and deployment.
