import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, sessionMiddleware } from "better-auth/api";
import * as z from "zod";

/**
 * Replaces the passkey plugin's delete endpoint: the count and the delete are one SQL statement,
 * so two simultaneous deletes can never leave an editor without a passkey.
 */
export function passkeyGuard(env: Env) {
  return {
    id: "passkey-guard",
    endpoints: {
      deleteOwnPasskey: createAuthEndpoint(
        "/editor/delete-passkey",
        { method: "POST", body: z.object({ id: z.string().min(1) }), use: [sessionMiddleware] },
        async (ctx) => {
          const userId = ctx.context.session.user.id;
          const result = await env.DB.prepare(
            `DELETE FROM passkey WHERE id = ? AND "userId" = ?
               AND (SELECT count(*) FROM passkey WHERE "userId" = ?) > 1`,
          )
            .bind(ctx.body.id, userId, userId)
            .run();
          if (result.meta.changes === 1) {
            return ctx.json({ status: true });
          }
          const owned = await env.DB.prepare(`SELECT 1 FROM passkey WHERE id = ? AND "userId" = ?`)
            .bind(ctx.body.id, userId)
            .first();
          throw owned
            ? new APIError("FORBIDDEN", {
                message: "The last passkey cannot be removed",
                code: "LAST_PASSKEY",
              })
            : new APIError("NOT_FOUND", {
                message: "Passkey not found",
                code: "PASSKEY_NOT_FOUND",
              });
        },
      ),
    },
    hooks: {
      before: [
        {
          matcher: (context) => context.path === "/passkey/delete-passkey",
          handler: async () => {
            throw new APIError("NOT_FOUND", { message: "Use /editor/delete-passkey" });
          },
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
