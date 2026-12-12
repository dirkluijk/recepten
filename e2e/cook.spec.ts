import { expect, test } from "@playwright/test";

test("cook a recipe offline, one step at a time", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-offline", "ready", {
    timeout: 15_000,
  });
  await context.setOffline(true);
  await page.goto("/recept/tomatenpasta-met-basilicum?p=4");

  await page.getByRole("link", { name: "Start koken" }).click();
  await expect(page).toHaveURL(/\/recept\/tomatenpasta-met-basilicum\/koken\?p=4$/);
  await expect(page.getByRole("heading", { name: "Zet klaar" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^Offline$/ })).toBeVisible();
  await page.getByRole("button", { name: /spaghetti/ }).click();
  await expect(page.getByRole("button", { name: /spaghetti/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: /spaghetti/ })).toContainText("400 g");

  await page.getByRole("button", { name: "Begin bij stap 1" }).click();
  await expect(page.getByText("Kook de spaghetti volgens de verpakking.")).toBeVisible();

  // Swipe left for the next step.
  const box = await page.locator(".cook-body").boundingBox();
  if (!box) throw new Error("no cook body");
  await page.mouse.move(box.x + box.width * 0.8, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + 40, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText("Bak de knoflook kort in de olijfolie")).toBeVisible();

  // A reload, even offline, keeps the step.
  await page.reload();
  await expect(page.getByText("Bak de knoflook kort in de olijfolie")).toBeVisible();

  await page.getByRole("button", { name: /Volgende/ }).click();
  await page.getByRole("button", { name: /Volgende/ }).click();
  await page.getByRole("button", { name: /Klaar/ }).click();
  await expect(page).toHaveURL(/\/recept\/tomatenpasta-met-basilicum\?p=4$/);
});
