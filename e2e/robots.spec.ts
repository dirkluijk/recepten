import { expect, test } from "@playwright/test";

test("robots.txt asks every crawler to stay out, as plain text", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/plain");
  expect(await response.text()).toBe("User-agent: *\nDisallow: /\n");
});

test("pages, the API and built files say noindex", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  const script = await page.locator('script[type="module"][src^="/assets/"]').getAttribute("src");
  expect(script).toBeTruthy();

  for (const path of [
    "/",
    "/weekmenu",
    "/api/health",
    "/robots.txt",
    script ?? "",
    "/icons/favicon.ico",
  ]) {
    const response = await request.get(path);
    expect(response.ok(), path).toBe(true);
    expect(response.headers()["x-robots-tag"], path).toBe("noindex, nofollow");
  }
});
