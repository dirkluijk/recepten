import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { isEditor } from "./editors.ts";
import { invites } from "./invites.ts";

const day = 60 * 60 * 24;

/**
 * One instance per request: the relying party (passkeys) and the base URL follow the host the app
 * runs on, so the same build works on localhost, workers.dev and a custom domain.
 */
export function createAuth(env: Env, request: Request) {
  const url = new URL(request.url);
  return betterAuth({
    appName: "Ons receptenboek",
    baseURL: url.origin,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    emailAndPassword: { enabled: false },
    session: {
      expiresIn: 365 * day,
      updateAge: day,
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
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
