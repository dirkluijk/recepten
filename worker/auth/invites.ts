import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import * as z from "zod";
import { isEditor } from "./editors.ts";
import { hashInviteCode } from "./invite-code.ts";

interface InviteRow {
  email: string;
}

/**
 * Bootstrap without e-mail: an editor redeems a one-time invite code, gets a session and then
 * registers a passkey. Codes are created with scripts/invite.ts.
 */
export function invites(env: Env) {
  return {
    id: "invites",
    endpoints: {
      redeemInvite: createAuthEndpoint(
        "/invite/redeem",
        { method: "POST", body: z.object({ code: z.string().min(8).max(200) }) },
        async (ctx) => {
          const codeHash = await hashInviteCode(ctx.body.code);
          const invite = await env.DB.prepare(
            `UPDATE invites SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE code_hash = ? AND used_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             RETURNING email`,
          )
            .bind(codeHash)
            .first<InviteRow>();

          if (!invite || !isEditor(env, invite.email)) {
            throw new APIError("BAD_REQUEST", {
              message: "Invalid invite",
              code: "INVALID_INVITE",
            });
          }

          const email = invite.email.toLowerCase();
          const existing = await ctx.context.internalAdapter.findUserByEmail(email);
          const user =
            existing?.user ??
            (await ctx.context.internalAdapter.createUser(
              { email, name: email.split("@")[0] ?? email, emailVerified: true },
              { method: "invite" },
            ));

          const session = await ctx.context.internalAdapter.createSession(user.id);
          if (!session) {
            throw new APIError("INTERNAL_SERVER_ERROR", { message: "Could not create a session" });
          }
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ user: { email: user.email, name: user.name } });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
