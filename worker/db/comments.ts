import { z } from "zod";
import { InputError } from "./editing.ts";
import { household } from "./menu.ts";

export const commentReactions = ["😋", "👍", "🤔"] as const;

/** What an editor sends. Only private comments for now; public ones get their own view later. */
export const commentBody = z.strictObject({
  eatenOn: z.iso.date("Kies een datum."),
  reaction: z.enum(commentReactions).nullable(),
  text: z.string().trim().min(1, "Schrijf iets op.").max(2000, "Dat is te lang."),
  visibility: z.literal("private", "Openbare opmerkingen komen later.").default("private"),
});

export type CommentBody = z.infer<typeof commentBody>;

export interface RecipeComment {
  id: number;
  eatenOn: string;
  reaction: (typeof commentReactions)[number] | null;
  text: string;
  visibility: "private" | "public";
  /** The author's first name, as on the week menu. */
  author: string;
  mine: boolean;
  createdAt: string;
  updatedAt: string;
}

async function recipeId(db: D1Database, slug: string): Promise<number> {
  // The slug in a comment is the stored recipe's own, so an import can link it back.
  const row = await db
    .prepare("SELECT id FROM recipes WHERE slug = ?")
    .bind(slug)
    .first<{ id: number }>();
  if (!row) throw new InputError("Dit recept bestaat niet (meer).", 404);
  return row.id;
}

/** A recipe's comments, the most recent meal first, for editors only. */
export async function listComments(
  env: Env,
  slug: string,
  userId: string,
): Promise<RecipeComment[]> {
  const id = await recipeId(env.DB, slug);
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.eaten_on, c.reaction, c.text, c.visibility, c.author, c.created_at, c.updated_at,
       lower(u.email) AS email
     FROM recipe_comments c JOIN "user" u ON u.id = c.author
     WHERE c.recipe_id = ? ORDER BY c.eaten_on DESC, c.id DESC`,
  )
    .bind(id)
    .all<{
      id: number;
      eaten_on: string;
      reaction: RecipeComment["reaction"];
      text: string;
      visibility: RecipeComment["visibility"];
      author: string;
      created_at: string;
      updated_at: string;
      email: string;
    }>();
  const names = new Map((await household(env)).map((member) => [member.id, member.name]));
  return results.map((row) => ({
    id: row.id,
    eatenOn: row.eaten_on,
    reaction: row.reaction,
    text: row.text,
    visibility: row.visibility,
    author: names.get(row.email) ?? row.email.split("@")[0] ?? "",
    mine: row.author === userId,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function addComment(
  db: D1Database,
  slug: string,
  userId: string,
  body: CommentBody,
): Promise<number> {
  const id = await recipeId(db, slug);
  const row = await db
    .prepare(
      `INSERT INTO recipe_comments (recipe_id, slug, author, eaten_on, reaction, text, visibility)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(id, slug, userId, body.eatenOn, body.reaction, body.text, body.visibility)
    .first<{ id: number }>();
  return row?.id ?? 0;
}

/** Throws 404 for a comment that is gone and 403 for another editor's comment. */
async function ownComment(db: D1Database, id: number, userId: string) {
  const row = await db
    .prepare("SELECT author FROM recipe_comments WHERE id = ?")
    .bind(id)
    .first<{ author: string }>();
  if (!row) throw new InputError("Deze opmerking bestaat niet (meer).", 404);
  if (row.author !== userId) throw new InputError("Dit is de opmerking van iemand anders.", 403);
}

export async function updateComment(db: D1Database, id: number, userId: string, body: CommentBody) {
  await ownComment(db, id, userId);
  await db
    .prepare(
      `UPDATE recipe_comments SET eaten_on = ?, reaction = ?, text = ?, visibility = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
    )
    .bind(body.eatenOn, body.reaction, body.text, body.visibility, id)
    .run();
}

export async function deleteComment(db: D1Database, id: number, userId: string) {
  await ownComment(db, id, userId);
  await db.prepare("DELETE FROM recipe_comments WHERE id = ?").bind(id).run();
}
