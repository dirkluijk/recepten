import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { isAllowedHost } from "../host.ts";
import { isEditor } from "./editors.ts";
import { invites } from "./invites.ts";
import { passkeyGuard } from "./passkeys.ts";

const day = 60 * 60 * 24;
const minimumSecretLength = 32;

const localKeyPrefixes = ["no-trusted-ip|", "127.", "::1|", "0:0:0:0:0:0:0:1"];

export function isLocalKey(key: string): boolean {
  return localKeyPrefixes.some((prefix) => key.startsWith(prefix));
}

/** Refuses to run auth with a missing or weak secret instead of falling back to a known default. */
export function authSecret(env: Pick<Env, "BETTER_AUTH_SECRET">): string {
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? "";
  if (secret.length < minimumSecretLength) {
    throw new Error(
      `BETTER_AUTH_SECRET is missing or shorter than ${minimumSecretLength} characters`,
    );
  }
  return secret;
}

/**
 * The origin auth runs on: https://APP_HOST in production, or the local dev or test server. Any
 * other host is refused, so passkeys and sessions belong to one login host.
 */
export function authOrigin(env: Pick<Env, "APP_HOST">, request: Request): URL {
  const url = new URL(request.url);
  if (!isAllowedHost(url.hostname, env)) {
    throw new Error(`Auth is not available on ${url.hostname}`);
  }
  return url.hostname === env.APP_HOST ? new URL(`https://${env.APP_HOST}`) : new URL(url.origin);
}

/** One instance per request, because the Worker's env only exists inside a request. */
export function createAuth(env: Env, request: Request) {
  const url = authOrigin(env, request);
  return betterAuth({
    appName: "Ons receptenboek",
    baseURL: url.origin,
    trustedOrigins: [url.origin],
    basePath: "/api/auth",
    secret: authSecret(env),
    database: env.DB,
    emailAndPassword: { enabled: false },
    session: {
      expiresIn: 365 * day,
      updateAge: day,
      // Registering a passkey needs a session younger than this. An older session first signs
      // in again with an existing passkey (see the account page); invites stay usable until the
      // editor has a passkey, so a first registration can be retried later.
      freshAge: day,
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    rateLimit: {
      enabled: true,
      // The Workers rate limiting binding keeps counts outside D1, so abuse cannot use up the
      // D1 write quota. Its limit is fixed in wrangler.jsonc, so Better Auth's rule is ignored.
      customStorage: {
        consume: async (key) => {
          // Requests through Cloudflare always carry a public client IP. Local dev and e2e runs
          // come from loopback (or have no IP at all) and would otherwise share one bucket.
          if (isLocalKey(key)) {
            return { allowed: true, retryAfter: null };
          }
          const { success } = await env.AUTH_RATE_LIMIT.limit({ key });
          return { allowed: success, retryAfter: success ? null : 60 };
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (!isEditor(env, user.email)) {
              throw new APIError("FORBIDDEN", { message: "Not an editor" });
            }
          },
        },
      },
    },
    plugins: [
      passkey({ rpID: url.hostname, rpName: "Ons receptenboek", origin: url.origin }),
      invites(env),
      passkeyGuard(env),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
