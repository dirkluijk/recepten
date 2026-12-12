import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { Recipe } from "../shared/types.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";
import { imageType } from "./photos.ts";

const base = "http://localhost:5173";
let cookie = "";
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

function call(method: string, path: string, body?: BodyInit, withCookie = true) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, ...(withCookie ? { cookie } : {}), "content-type": "image/jpeg" },
    ...(body === undefined ? {} : { body }),
  });
}

const recipe = async (slug: string) =>
  (await (await exports.default.fetch(`${base}/api/recipes/${slug}`)).json()) as Recipe;

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("photo-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "photo-tests-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM recipes");
  for (const fixture of fixtureRecipes) {
    await insertRecipe(env.DB, fixture);
  }
});

describe("photos", () => {
  it("are uploaded by editors, stored in R2 and served with a long cache", async () => {
    const response = await call("PUT", "/api/edit/recipes/linzencurry/photo", jpeg);
    expect(response.status).toBe(200);
    const { photoKey } = (await response.json()) as { photoKey: string };
    expect(photoKey).toMatch(/^linzencurry-[a-z0-9]{8}\.jpg$/);

    expect(await recipe("linzencurry")).toMatchObject({ photoKey, photoSource: "upload" });
    const photo = await exports.default.fetch(`${base}/api/photos/${photoKey}`);
    expect(photo.status).toBe(200);
    expect(photo.headers.get("content-type")).toBe("image/jpeg");
    expect(photo.headers.get("cache-control")).toContain("immutable");
    expect(new Uint8Array(await photo.arrayBuffer())).toEqual(jpeg);
  });

  it("replace the old photo, which is removed from R2", async () => {
    const first = (await (
      await call("PUT", "/api/edit/recipes/linzencurry/photo", jpeg)
    ).json()) as {
      photoKey: string;
    };
    await call("PUT", "/api/edit/recipes/linzencurry/photo", jpeg);

    expect(await env.PHOTOS.get(first.photoKey)).toBeNull();
  });

  it("are removed together with the recipe or on their own", async () => {
    const { photoKey } = (await (
      await call("PUT", "/api/edit/recipes/linzencurry/photo", jpeg)
    ).json()) as {
      photoKey: string;
    };
    expect((await call("DELETE", "/api/edit/recipes/linzencurry/photo")).status).toBe(204);
    expect(await recipe("linzencurry")).toMatchObject({ photoKey: null, photoSource: null });
    expect(await env.PHOTOS.get(photoKey)).toBeNull();

    const again = (await (
      await call("PUT", "/api/edit/recipes/linzencurry/photo", jpeg)
    ).json()) as {
      photoKey: string;
    };
    await call("DELETE", "/api/edit/recipes/linzencurry");
    expect(await env.PHOTOS.get(again.photoKey)).toBeNull();
  });

  it("refuse anything that is not an image, too large, or from someone without a session", async () => {
    expect((await call("PUT", "/api/edit/recipes/linzencurry/photo", "hallo")).status).toBe(400);
    expect(
      (await call("PUT", "/api/edit/recipes/linzencurry/photo", new Uint8Array(5 * 1024 * 1024)))
        .status,
    ).toBe(400);
    expect((await call("PUT", "/api/edit/recipes/linzencurry/photo", jpeg, false)).status).toBe(
      401,
    );
    expect((await call("PUT", "/api/edit/recipes/bestaat-niet/photo", jpeg)).status).toBe(404);
  });

  it("answer 404 for unknown or odd keys", async () => {
    expect((await exports.default.fetch(`${base}/api/photos/nope.jpg`)).status).toBe(404);
    expect((await exports.default.fetch(`${base}/api/photos/..%2Fsecret`)).status).toBe(404);
  });
});

describe("imageType", () => {
  it("knows JPEG, PNG and WebP by their first bytes", () => {
    expect(imageType(jpeg)).toBe("jpg");
    expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("png");
    expect(imageType(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("webp");
    expect(imageType(new TextEncoder().encode("<svg>"))).toBeNull();
  });
});
