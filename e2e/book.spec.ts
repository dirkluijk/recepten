import { expect, test } from "@playwright/test";

// /boek has no tab bar, so the overflow-x safety net of the tab bar pages does not cover it.
for (const theme of ["light", "dark"] as const) {
  test(`the book fits a 390px phone in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((choice) => localStorage.setItem("recepten.theme", choice), theme);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/boek");
    await expect(page.locator(".paper-grid ol li").first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

    const problems = await page.evaluate<string[]>(`(() => {
      const width = document.documentElement.clientWidth;
      const found = [];
      if (document.documentElement.scrollWidth > width) {
        found.push("page scrolls sideways: " + document.documentElement.scrollWidth + " > " + width);
      }
      for (const paper of document.querySelectorAll(".paper")) {
        const box = paper.getBoundingClientRect();
        if (box.left < 0 || box.right > width) found.push("paper outside the screen: " + box.right);
        for (const part of paper.querySelectorAll("h1, h2, h3, li, p")) {
          const inner = part.getBoundingClientRect();
          const spills = part.scrollWidth > part.clientWidth + 1;
          if (spills || inner.right > box.right + 0.5 || inner.left < box.left - 0.5) {
            found.push("outside the paper: " + part.textContent.slice(0, 40));
          }
        }
      }
      return found;
    })()`);
    expect(problems).toEqual([]);
  });
}
