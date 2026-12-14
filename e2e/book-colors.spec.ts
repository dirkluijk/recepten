import { expect, type Page, test } from "@playwright/test";

// The book pages are white paper in both themes, so the dark theme must not tint anything on them.
async function paperColors(page: Page, theme: "light" | "dark"): Promise<string[]> {
  await page.evaluate((choice) => localStorage.setItem("recepten.theme", choice), theme);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator(".paper-grid ol li").first()).toBeVisible();
  return page.evaluate<
    string[]
  >(`[...document.querySelectorAll(".paper, .paper *")].map((element) => {
    const style = getComputedStyle(element);
    return element.tagName + "." + element.getAttribute("class") + " " + style.color + " " + style.backgroundColor + " " + style.borderBottomColor;
  })`);
}

test("the book pages look the same in the light and the dark theme", async ({ page }) => {
  await page.goto("/boek");
  const light = await paperColors(page, "light");
  const dark = await paperColors(page, "dark");
  expect(light.length).toBeGreaterThan(0);
  expect(dark).toEqual(light);
});
