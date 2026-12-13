import { expect, type Page, test } from "@playwright/test";

// Chrome on Android draws edge to edge: its bottom "chin" slides away on scroll and the
// navigation bar then covers the bottom of the viewport. The safe-area insets are emulated here.
async function setInsets(page: Page, bottom: number, bottomMax: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom, bottomMax } });
}

async function measure(page: Page) {
  const bar = await page.locator(".tabbar").boundingBox();
  const items = await page.locator(".tabbar a, .tabbar button").all();
  expect(items.length).toBeGreaterThan(0);
  const bottoms = await Promise.all(
    items.map(async (item) => {
      const box = await item.boundingBox();
      return box ? box.y + box.height : 0;
    }),
  );
  return {
    bar: bar && { bottom: bar.y + bar.height, height: bar.height },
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
