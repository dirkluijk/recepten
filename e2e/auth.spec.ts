import { execFileSync } from "node:child_process";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

function sql(command: string) {
  execFileSync(
    "npx",
    [
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      ".wrangler/e2e",
      "--command",
      command,
    ],
    { stdio: "ignore", env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } },
  );
}

// Both tests use the two allowlisted test editors, so they run once, in order, on a clean slate.
test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  sql('DELETE FROM invites; DELETE FROM "user";');
});

function createInvite(email: string, origin: string): string {
  return execFileSync(
    "node",
    ["scripts/invite.ts", email, "--state", ".wrangler/e2e", "--origin", origin],
    { encoding: "utf8" },
  ).trim();
}

/** A platform authenticator such as Face ID, emulated by Chromium. */
async function addAuthenticator(context: BrowserContext, page: Page): Promise<string> {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return authenticatorId;
}

async function removeAuthenticator(context: BrowserContext, page: Page, id: string) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId: id });
}

test("an editor joins with an invite, adds a backup passkey and logs in again", async ({
  page,
  context,
  baseURL,
}) => {
  const email = `editor@example.test`;
  const firstDevice = await addAuthenticator(context, page);

  await page.goto(createInvite(email, baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText(`Ingelogd als ${email}.`)).toBeVisible();
  await expect(page.locator(".passkeys li")).toHaveCount(1);

  // An unknown or used code does not sign anyone in.
  await page.goto("/welkom?code=onbekend-123");
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page.getByRole("alert")).toContainText("werkt niet");

  // Recovery: lose the first device, add a passkey on another one while still signed in.
  await page.goto("/account");
  await removeAuthenticator(context, page, firstDevice);
  await addAuthenticator(context, page);
  await page.getByRole("button", { name: "Passkey toevoegen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Passkey toegevoegd." })).toBeVisible();
  await expect(page.locator(".passkeys li")).toHaveCount(2);

  await page.getByRole("button", { name: "Log uit" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/inloggen$/);

  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText(`Ingelogd als ${email}.`)).toBeVisible();
});

test("the session survives a reload of the offline-ready app", async ({
  page,
  context,
  baseURL,
}) => {
  await addAuthenticator(context, page);
  await page.goto(createInvite("partner@example.test", baseURL ?? ""));
  await page.getByRole("button", { name: "Maak passkey" }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "Offline klaar" })).toBeVisible({
    timeout: 15_000,
  });
  expect(await page.evaluate("Boolean(navigator.serviceWorker.controller)")).toBe(true);

  const newPage = await context.newPage();
  await newPage.goto("/account");
  await expect(newPage.getByText("Ingelogd als partner@example.test.")).toBeVisible();

  const cookies = await context.cookies();
  const session = cookies.find((cookie) => cookie.name.endsWith("session_token"));
  expect(session?.httpOnly).toBe(true);
  expect((session?.expires ?? 0) * 1000 - Date.now()).toBeGreaterThan(360 * 24 * 60 * 60 * 1000);

  const edit = await newPage.request.post("/api/edit/recipes", { data: {} });
  expect(edit.status()).toBe(404);
  const anonymous = await newPage.request.fetch("/api/edit/recipes", {
    method: "POST",
    headers: { cookie: "" },
  });
  expect(anonymous.status()).toBe(401);
});
