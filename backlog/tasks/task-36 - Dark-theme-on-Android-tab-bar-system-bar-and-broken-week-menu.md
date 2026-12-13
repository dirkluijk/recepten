---
id: TASK-36
title: 'Dark theme on Android: tab bar, system bar and broken week menu'
status: Done
assignee: []
created_date: '2026-12-13T08:30:00Z'
updated_date: '2026-12-13T19:55:24Z'
labels:
  - bug
dependencies: []
ordinal: 36000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Reported by Mira on a Samsung Android phone with the dark theme (2026-12-13, 09:20). On the overview the bottom tab bar sits tight on the Android navigation bar, its icons low as if cut off, and the system navigation bar stays light while the app is dark. In the week menu the render broke: the Week, Inspiratie and Vriezer tabs half gone, the primary button an empty white block without text, a blurred block at the bottom and no tab bar.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The tab bar keeps clear of the Android navigation bar and the area behind it follows the app background (viewport-fit=cover, safe-area insets)
- [x] #2 The page tells the browser it handles dark itself (color-scheme meta, also for a manual choice), so Samsung Internet and Chrome do not apply their own forced dark mode on top of it
- [x] #3 The browser chrome colour (theme-color) follows the chosen theme, also before the first paint
- [x] #4 The tab bar, sticky bars and round buttons use a solid background without backdrop blur
- [x] #5 Checked with Playwright Android emulation in dark, with reduced motion on and off
- [x] #6 While the session or the week loads, the week menu keeps its heading, tabs and tab bar and shows list rows instead of a recipe photo placeholder
- [x] #7 In a Chrome tab the tab bar labels stay above the navigation bar while the address bar and the chin slide away on scroll; iOS Safari and standalone keep their layout
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- The viewport had no `viewport-fit=cover`, so `env(safe-area-inset-bottom)` stayed 0 and Android drew its own light bar below the page. With cover the page reaches under the navigation bar, the tab bar gets the inset as padding (88px with a 24px inset in emulation) and its dark background fills that area.
- `<meta name="color-scheme" content="light dark">` now tells the browser before any CSS loads that the page handles dark itself. Samsung Internet and Chrome on Android otherwise apply their own forced dark mode on top of ours; that matches the white button without text and the half faded tabs. `applyTheme` and the inline script in `index.html` set it to `light` or `dark` for a manual choice, and the inline script also sets `theme-color` before the first paint.
- The tab bar, the sticky top bar and the round buttons are solid now, without `backdrop-filter` and `color-mix()`. A blurred backdrop on the tab bar, which has its own view transition name, is the likely source of the blurred block where the tab bar should be.
- Not reproduced exactly: Chromium emulation (Galaxy S9+, dark, reduced motion on and off, system light with a manual dark choice, and with `WebContentsForceDark`) rendered the week menu correctly before and after. Ask Mira which browser she uses (Samsung Internet or Chrome) and whether its own dark mode is on, and check again on her phone after the deploy.
- The manifest keeps the light `background_color` and `theme_color`: a manifest has one value, and the metas take over once the page runs.
- Review nit (not changed): the theme colours live both in `themeColors` in `src/lib/theme.ts` and in the inline script in `index.html`; the test only checks the dark case.
- Follow-up after Dirk's info (installed PWA, standalone, slow cold start): the likely cause of the broken week menu is its loading state. While the session was still checked, `/weekmenu` rendered only the recipe skeleton: no heading, no tab bar, a large photo shaped block and blurred shimmer lines. That matches Mira's screenshot. Now the page keeps its heading, the Week, Inspiratie and Vriezer tabs and the tab bar, with list rows as placeholder (`ListSkeleton`); the same for the week and the Inspiratie list while they load. FreezerPage still uses the recipe skeleton (Dave is working in that file).
- Standalone could not be emulated in Playwright (`display-mode` stays browser). Tested with a 3 s delayed session and 6x CPU throttling instead.
- While the session is unknown the tab bar shows Zoeken instead of Weekmenu, because menu access is not known yet. Small, left as is.
- Review nits (not changed): the page frame (top bar, heading, tabs, tab bar) now lives in both `MenuPage` and `MenuWeekView`, a shared wrapper would keep them in step; the loading state has no Deze week / Volgende week switch, so the page shifts a little once the session is known.
- Screenshots: mission home, design/android and design/android/standalone.
- Follow-up from Dirk (Chrome tab, newest version): with edge to edge the chin slides away on scroll and the labels fell under the viewport. The tab bar used `padding-bottom: env(safe-area-inset-bottom)`, a pattern Chrome advises against (it relayouts on every scroll and Chrome then handles the chin differently). Now it follows Chrome's recommendation: sized once for `--safe-bottom-max` (`env(safe-area-max-inset-bottom)`, falling back to `env(safe-area-inset-bottom)`), with only `bottom: calc(env(safe-area-inset-bottom) - max)` following the chin. Where the max inset is unknown (iOS Safari, standalone) the fallback gives bottom 0 and the same height as before; checked in WebKit (iPhone 15 emulation).
- New e2e test `e2e/tabbar.spec.ts` (mobile project) emulates the insets with the chin and without it, and checks the labels stay above the navigation bar and the bar keeps its height.
- Review nit, fixed: `e2e/tabbar.spec.ts` now checks that it found tab bar items, so the label checks cannot pass on an empty list.
- Follow-up: the Deze week / Volgende week switch moved down when the week finished loading, because the "Week 50 · 7 t/m 13 december" label only appeared then. The label now comes from the requested week itself (`weekDates`), so it is there while loading. Checked in Chromium emulation: the switch sits at the same y while loading and after (169.5px). A unit test checks the label is rendered before the switch while the week loads.
- Follow-up (overview tab bar under the navigation bar on Android, an Android phone): not reproducible in Playwright, where the inset emulation is static and the tab bar sits the same on every page. Added a temporary debug panel: ?debug=insets shows live safe-area-inset-bottom, safe-area-max-inset-bottom, --safe-bottom-max, innerHeight, visualViewport, scroll, display-mode, Chrome version and the tab bar's rect, kept in sessionStorage for the session; ?debug=off turns it off. It reads env() through the width of a hidden absolute probe, not a padding, so it does not change how Chrome handles its chin. Remove it once the cause is found (src/debug/InsetsDebug.tsx and the block at the end of styles.css).

- Cause of the overview tab bar on an Android phone (debug panel: innerHeight 676 vs visualViewport 646, the same ratio after scrolling): the overview was wider than the screen there, so Chrome enlarged the layout viewport and the fixed tab bar sat below what you see. The recipe grid used 1fr 1fr, whose minimum is the longest word, so a long Dutch recipe name or a larger system font widened a column beyond a narrow phone. Now repeat(2, minmax(0, 1fr)) with overflow-wrap: anywhere on the card title, and as a safety net overflow-x: clip on pages with the tab bar (clip keeps sticky bars working). New e2e test at 360px with a long title and wide letter spacing fails without the fix. Full-page screenshots of /, a recipe, the week menu and /boek in Chromium, Pixel 7 and iPhone are byte for byte the same as before. Not changed: /boek on a phone was already wider than the screen (the steps run past the paper); it has no tab bar, so the safety net leaves it alone. The debug panel now also shows the widths, the visual viewport scale and the elements that stick out.

Root cause: recipe grid columns 1fr 1fr grew to the longest word, page wider than the screen, Chrome enlarged the layout viewport. Fixed in f407f9f, verified by Dirk on an Android phone 13 Dec. The temporary ?debug=insets panel is removed again.
<!-- SECTION:NOTES:END -->
