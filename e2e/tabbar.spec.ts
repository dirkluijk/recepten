import { expect, type Locator, type Page, test } from "@playwright/test";

// Chrome on Android draws edge to edge: its bottom "chin" slides away on scroll and the
// navigation bar then covers the bottom of the viewport. The safe-area insets are emulated here.
async function setInsets(page: Page, bottom: number, bottomMax: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom, bottomMax } });
}

async function measure(page: Page) {
  // The bar can be re-rendered right after a change of insets; wait until it has a box again.
  let bar: Awaited<ReturnType<Locator["boundingBox"]>> = null;
  await expect
    .poll(async () => {
      bar = await page.locator(".tabbar").boundingBox();
      return bar !== null;
    })
    .toBe(true);
  const items = await page.locator(".tabbar a, .tabbar button").all();
  expect(items.length).toBeGreaterThan(0);
  const bottoms = await Promise.all(
    items.map(async (item) => {
      const box = await item.boundingBox();
      return box ? box.y + box.height : 0;
    }),
  );
  const box = bar as Awaited<ReturnType<Locator["boundingBox"]>>;
  return {
    bar: box && { bottom: box.y + box.height, height: box.height },
    lowestLabel: Math.max(...bottoms),
    viewport: page.viewportSize()?.height ?? 0,
  };
}

test("the tab bar stays above the navigation bar while the chin slides away", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The tab bar is for small screens");
  await page.goto("/");
  await setInsets(page, 0, 24);
  await expect(page.getByRole("navigation", { name: "Menu" })).toBeVisible();

  const withChin = await measure(page);
  expect(withChin.bar?.bottom).toBeGreaterThanOrEqual(withChin.viewport);
  expect(withChin.lowestLabel).toBeLessThanOrEqual(withChin.viewport);

  await page.mouse.wheel(0, 800);
  await setInsets(page, 24, 24);
  const withoutChin = await measure(page);
  expect(withoutChin.lowestLabel).toBeLessThanOrEqual(withoutChin.viewport - 24);
  expect(withoutChin.bar?.bottom).toBe(withoutChin.viewport);

  // Only its position moves with the chin; a changing height would relayout on every scroll.
  expect(withoutChin.bar?.height).toBe(withChin.bar?.height);
});

// A page wider than the screen makes Chrome on Android enlarge the layout viewport, and the fixed
// tab bar then sits below what you see. Long Dutch recipe names and larger system fonts on narrow
// phones did that on the overview.
test("the overview never gets wider than a narrow phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The overview grid is for small screens");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await expect(page.locator(".card").first()).toBeVisible();
  await page
    .locator(".card-title")
    .first()
    .evaluate((title) => {
      title.textContent = "Hutspotmetklapstukenjusvangrootmoeder";
    });
  await page.addStyleTag({ content: "body * { letter-spacing: 0.2em !important; }" });

  const widths = await page.evaluate<{ clientWidth: number; scrollWidth: number }>(
    "({ clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth })",
  );
  const cards = await page.locator(".card").all();
  const rights = await Promise.all(
    cards.map(async (card) => {
      const box = await card.boundingBox();
      return box ? box.x + box.width : 0;
    }),
  );
  expect(cards.length).toBeGreaterThan(0);
  expect(Math.max(...rights)).toBeLessThanOrEqual(widths.clientWidth);
  expect(widths.scrollWidth).toBeLessThanOrEqual(widths.clientWidth);
});
