import { expect, test } from "@playwright/test";

test("every recipe stays readable without a network", async ({ page, context, isMobile }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-offline", "ready", {
    timeout: 15_000,
  });
  await expect(page.getByRole("status").filter({ hasText: "Offline" })).toHaveCount(0);

  await context.setOffline(true);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Wat eten we vandaag?" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /^Offline$/ })).toBeVisible();

  const titles = await page.locator(".card-title").allTextContents();
  expect(titles).toHaveLength(8);

  for (const title of titles) {
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.locator(".ingredients li").first()).toBeVisible();
    await page.goBack();
  }

  await page.goto("/recept/appeltaartje?p=4");
  await expect(page.getByRole("heading", { level: 1, name: "Appeltaartje" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Voor 4 personen" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.getByRole("link", { name: "Desserts", exact: true }).click();
  await expect(page).toHaveURL(/\/\?hoofdstuk=desserts$/);
  await expect(page.getByRole("heading", { level: 2, name: "Desserts" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Appeltaartje" })).toBeVisible();
  if (isMobile) {
    // The round back button on the photo; on desktop the top bar takes over.
    await page.getByRole("link", { name: "Terug" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Wat eten we vandaag?" }),
    ).toBeVisible();
  }
});

test("the app has a web manifest with icons", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = (await response.json()) as { display: string; icons: { src: string }[] };
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons) {
    const file = await request.get(icon.src);
    expect(file.ok(), icon.src).toBe(true);
    expect(file.headers()["content-type"], icon.src).toBe("image/png");
  }
  // The open book icon, under new names so no cache keeps the old ones (TASK-92).
  expect(manifest.icons.map((icon) => icon.src)).toEqual([
    "/icons/book-64.png",
    "/icons/book-192.png",
    "/icons/book-512.png",
    "/icons/book-maskable-192.png",
    "/icons/book-maskable-512.png",
  ]);
});

test("the page links a favicon, an svg favicon and an apple touch icon", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const links = {
    '<link rel="icon" href="/icons/book.ico"': /^image\/(x-icon|vnd\.microsoft\.icon)/,
    '<link rel="icon" href="/icons/book-theme.svg" type="image/svg+xml"': /^image\/svg\+xml/,
    // iOS takes one picture when the app is added and has no dark variant for web apps (TASK-92).
    '<link rel="apple-touch-icon" href="/icons/book-dark-180.png"': /^image\/png/,
  };
  for (const [link, type] of Object.entries(links)) {
    expect(html, link).toContain(link);
    const href = /href="([^"]+)"/.exec(link)?.[1] ?? "";
    const file = await request.get(href);
    expect(file.ok(), href).toBe(true);
    expect(file.headers()["content-type"], href).toMatch(type);
  }
  expect(html).not.toContain("pwa-512x512");
});

test("the svg favicon follows the colour scheme", async ({ page }) => {
  for (const [colorScheme, tile] of [
    ["light", [0xb4, 0x48, 0x32]],
    ["dark", [0x19, 0x19, 0x1b]],
  ] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/robots.txt");
    // A string, as the e2e code has no DOM types.
    const corner = await page.evaluate<number[]>(`(async () => {
      const image = new Image(64, 64);
      image.src = "/icons/book-theme.svg";
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0, 64, 64);
      return Array.from(context.getImageData(1, 1, 1, 1).data).slice(0, 3);
    })()`);
    expect(corner, colorScheme).toEqual(tile);
  }
});
