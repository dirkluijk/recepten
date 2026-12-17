import { isEditor } from "./auth/editors.ts";
import { household } from "./db/menu.ts";
import type { PushDevice } from "./db/push.ts";
import { type PushNotice, pushConfigured, sendPush } from "./push.ts";

/**
 * The devices of every editor but the writer whose switch for comments is on. Someone taken off
 * EDITOR_EMAILS keeps a stored device until it is removed, but no longer hears of comments.
 */
export async function commentRecipients(
  env: Pick<Env, "DB" | "EDITOR_EMAILS">,
  authorId: string,
): Promise<PushDevice[]> {
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.endpoint, s.p256dh, s.auth, s.mode, s.hour, u.email
     FROM push_subscriptions s JOIN "user" u ON u.id = s.user_id
     WHERE s.user_id != ? AND s.comments_on = 1`,
  )
    .bind(authorId)
    .all<PushDevice & { email: string }>();
  return results
    .filter((device) => isEditor(env, device.email))
    .map(({ email: _, ...device }) => device);
}

const bodyLength = 80;

/** "Sam schreef bij Linzencurry", with the reaction and the first 80 characters of the text. */
export function commentNotice(comment: {
  author: string;
  title: string;
  slug: string;
  reaction: string | null;
  text: string;
}): PushNotice {
  const text = comment.text.replace(/\s+/g, " ").trim();
  const short = text.length > bodyLength ? `${text.slice(0, bodyLength - 1).trimEnd()}…` : text;
  return {
    title: `${comment.author} schreef bij ${comment.title}`,
    body: comment.reaction ? `${comment.reaction} ${short}` : short,
    url: `/recept/${encodeURIComponent(comment.slug)}#opmerkingen`,
    tag: `comment-${comment.slug}`,
  };
}

/**
 * Pushes a new comment to the other editors. Runs after the response (waitUntil): a push service
 * that fails or a missing VAPID key never touches the saved comment. Devices the push service no
 * longer knows are removed, as for the reminders.
 */
export async function pushComment(env: Env, authorId: string, notice: PushNotice): Promise<void> {
  if (!pushConfigured(env)) return;
  try {
    const devices = await commentRecipients(env, authorId);
    const results = await Promise.all(
      devices.map((device) => sendPush(env, device, notice).catch(() => "failed" as const)),
    );
    const gone = devices.filter((_, index) => results[index] === "gone").map((device) => device.id);
    if (gone.length > 0) {
      await env.DB.prepare(
        `DELETE FROM push_subscriptions WHERE id IN (${gone.map(() => "?").join(", ")})`,
      )
        .bind(...gone)
        .run();
    }
  } catch (error) {
    console.error("comment push failed", error);
  }
}

/** Builds the notice for a comment just saved and pushes it; errors stay in the log. */
export async function notifyNewComment(
  env: Env,
  slug: string,
  authorId: string,
  comment: { reaction: string | null; text: string },
): Promise<void> {
  try {
    const row = await env.DB.prepare(
      `SELECT r.title, lower(u.email) AS email FROM recipes r, "user" u
       WHERE r.slug = ? AND u.id = ?`,
    )
      .bind(slug, authorId)
      .first<{ title: string; email: string }>();
    if (!row) return;
    const names = new Map((await household(env)).map((member) => [member.id, member.name]));
    const author = names.get(row.email) ?? row.email.split("@")[0] ?? "";
    await pushComment(env, authorId, commentNotice({ author, title: row.title, slug, ...comment }));
  } catch (error) {
    console.error("comment push failed", error);
  }
}
