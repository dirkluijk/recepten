import { expect, test } from "@playwright/test";

test("health endpoint answers", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("unknown routes fall back to the app", async ({ page }) => {
  await page.goto("/some/client/route");
  await expect(page.getByRole("heading", { level: 1, name: "Recept niet gevonden" })).toBeVisible();
});

test("a missing hashed file is a 404, not the app", async ({ request }) => {
  const response = await request.get("/assets/index-gone.js");
  expect(response.status()).toBe(404);
  expect(response.headers()["content-type"] ?? "").not.toContain("text/html");
});

test("the app page is never reused without asking the server", async ({ request }) => {
  for (const path of ["/", "/some/client/route"]) {
    const response = await request.get(path);
    expect(response.headers()["content-type"]).toContain("text/html");
    expect(response.headers()["cache-control"]).toBe("no-cache");
  }
});

test("the app reloads once when its script fails to load", async ({ page }) => {
  let failed = false;
  await page.route(/\/assets\/index-[^/]+\.js$/, (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html>" });
  });

  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Wat eten we vandaag?" })).toBeVisible();
  expect(failed).toBe(true);
});
