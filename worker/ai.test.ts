import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { Recipe } from "../shared/types.ts";
import { photoPrompt } from "./ai.ts";
import { app } from "./app.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";

const base = "http://localhost:5173";
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const jpegBase64 = btoa(String.fromCharCode(...jpeg));
let cookie = "";

type Run = (
  model: string,
  input: { multipart: { body: ReadableStream; contentType: string } },
) => Promise<unknown>;
let runs: { model: string; prompt: string; width: string; seed: string }[] = [];
let answer: Run;

const fakeAi = {
  run: async (
    model: string,
    input: { multipart: { body: ReadableStream; contentType: string } },
  ) => {
    const form = await new Response(input.multipart.body, {
      headers: { "content-type": input.multipart.contentType },
    }).formData();
    runs.push({
      model,
      prompt: String(form.get("prompt")),
      width: String(form.get("width")),
      seed: String(form.get("seed")),
    });
    return answer(model, input);
  },
} as unknown as Ai;

function call(method: string, path: string, body?: unknown, withCookie = true) {
  return app.fetch(
    new Request(`${base}${path}`, {
      method,
      headers: {
        origin: base,
        "content-type": "application/json",
        ...(withCookie ? { cookie } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    { ...env, AI: fakeAi },
    {
      waitUntil: () => {},
      passThroughOnException: () => {},
      props: {},
    } as unknown as ExecutionContext,
  );
}

const today = () => new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("ai-tests-123"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await call("POST", "/api/auth/invite/redeem", { code: "ai-tests-123" }, false);
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  runs = [];
  answer = async () => ({ image: jpegBase64 });
  await env.DB.exec("DELETE FROM recipes");
  await env.DB.exec("DELETE FROM ai_usage");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
});

describe("AI images", () => {
  it("make a candidate with 4B that an editor approves as the photo", async () => {
    const response = await call("POST", "/api/edit/recipes/linzencurry/photo/generate", {
      model: "4b",
    });
    expect(response.status).toBe(200);
    const { candidate, model, usage } = (await response.json()) as {
      candidate: string;
      model: string;
      usage: { used: number; remaining: number };
    };
    expect(model).toBe("@cf/black-forest-labs/flux-2-klein-4b");
    expect(usage).toMatchObject({ used: 105, remaining: 9895 });
    expect(runs).toEqual([
      expect.objectContaining({ model: "@cf/black-forest-labs/flux-2-klein-4b", width: "1024" }),
    ]);
    expect(runs[0]?.prompt).toContain('"Linzencurry"');
    expect(runs[0]?.prompt).toContain("rode linzen");

    const preview = await call("GET", `/api/edit/ai/candidates/${candidate}`);
    expect(preview.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await preview.arrayBuffer())).toEqual(jpeg);

    const approved = await call("POST", "/api/edit/recipes/linzencurry/photo/approve", {
      candidate,
    });
    expect(approved.status).toBe(200);
    const recipe = (await (await call("GET", "/api/recipes/linzencurry")).json()) as Recipe;
    expect(recipe.photoSource).toBe("@cf/black-forest-labs/flux-2-klein-4b");
    expect((await call("GET", `/api/edit/ai/candidates/${candidate}`)).status).toBe(404);
  });

  it("add the editor's hint at the end of the prompt, untranslated", async () => {
    await call("POST", "/api/edit/recipes/linzencurry/photo/generate", {
      model: "4b",
      hint: "  meer saus,\n donker bord  ",
    });

    expect(runs[0]?.prompt).toMatch(
      /no people\. Extra wishes, these go before the style above: meer saus, donker bord\.$/,
    );
  });

  it("refuse a hint longer than 200 characters", async () => {
    const response = await call("POST", "/api/edit/recipes/linzencurry/photo/generate", {
      model: "4b",
      hint: "x".repeat(201),
    });

    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toContain("200 tekens");
    expect(runs).toEqual([]);
  });

  it("use a new random seed for every try and keep it with the candidate", async () => {
    const first = (await (
      await call("POST", "/api/edit/recipes/linzencurry/photo/generate", { model: "4b" })
    ).json()) as { candidate: string };
    await call("POST", "/api/edit/recipes/linzencurry/photo/generate", { model: "4b" });

    expect(runs).toHaveLength(2);
    expect(runs[0]?.prompt).toBe(runs[1]?.prompt);
    for (const run of runs) expect(run.seed).toMatch(/^\d+$/);
    expect(runs[0]?.seed).not.toBe(runs[1]?.seed);
    const stored = await env.PHOTOS.head(`candidates/${first.candidate}.jpg`);
    expect(stored?.customMetadata?.seed).toBe(runs[0]?.seed);
  });

  it("try again with 9B, which costs more", async () => {
    await call("POST", "/api/edit/recipes/linzencurry/photo/generate", { model: "9b" });

    expect(runs[0]?.model).toBe("@cf/black-forest-labs/flux-2-klein-9b");
    const usage = (await (await call("GET", "/api/edit/ai/usage")).json()) as {
      used: number;
      images: unknown;
    };
    expect(usage).toMatchObject({ used: 1364, images: { "4b": 82, "9b": 6 } });
  });

  it("stop before the daily budget runs out", async () => {
    await env.DB.prepare("INSERT INTO ai_usage (day, neurons) VALUES (?, ?)")
      .bind(today(), 9950)
      .run();

    const response = await call("POST", "/api/edit/recipes/linzencurry/photo/generate", {
      model: "4b",
    });

    expect(response.status).toBe(429);
    expect(((await response.json()) as { error: string }).error).toContain("dagbudget");
    expect(runs).toEqual([]);
  });

  it("treat Workers AI's own daily limit as an empty budget", async () => {
    answer = async () => {
      throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
    };

    expect(
      (await call("POST", "/api/edit/recipes/linzencurry/photo/generate", { model: "4b" })).status,
    ).toBe(429);
    const usage = (await (await call("GET", "/api/edit/ai/usage")).json()) as { remaining: number };
    expect(usage.remaining).toBe(0);
  });

  it("report other failures without using budget", async () => {
    answer = async () => {
      throw new Error("upstream timeout");
    };

    expect(
      (await call("POST", "/api/edit/recipes/linzencurry/photo/generate", { model: "4b" })).status,
    ).toBe(502);
    const usage = (await (await call("GET", "/api/edit/ai/usage")).json()) as { used: number };
    expect(usage.used).toBe(0);
  });

  it("are only for editors, and a candidate only fits its own recipe", async () => {
    expect(
      (await call("POST", "/api/edit/recipes/linzencurry/photo/generate", { model: "4b" }, false))
        .status,
    ).toBe(401);
    expect(
      (await call("POST", "/api/edit/recipes/linzencurry/photo/generate", { model: "pro" })).status,
    ).toBe(400);

    const { candidate } = (await (
      await call("POST", "/api/edit/recipes/linzencurry/photo/generate", { model: "4b" })
    ).json()) as { candidate: string };
    expect(
      (await call("POST", "/api/edit/recipes/pompoensoep/photo/approve", { candidate })).status,
    ).toBe(404);
  });
});

describe("photoPrompt", () => {
  it("fills the trial's style sentence with title and ingredients", () => {
    const recipe = { ...fixtureRecipes[3], id: 1, photoSource: null, updatedAt: "" } as Recipe;
    expect(photoPrompt(recipe)).toMatch(
      /^A home-cooked dish called "Pompoensoep", made with flespompoen, ui, groentebouillon\. Overhead three-quarter view food photograph/,
    );
  });

  it("puts drinks in a glass", () => {
    const recipe = { ...fixtureRecipes[6], id: 1, photoSource: null, updatedAt: "" } as Recipe;
    expect(photoPrompt(recipe)).toContain("served in a simple glass");
  });
});
