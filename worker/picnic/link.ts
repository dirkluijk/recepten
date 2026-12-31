import type { PicnicStatus } from "../../shared/types.ts";
import { InputError } from "../db/editing.ts";
import { household } from "../db/menu.ts";
import { login, logout, PicnicError, readUser, sendCode, verifyCode } from "./client.ts";
import { open, seal } from "./secret.ts";

// The household's one link to its Picnic account (TASK-95): shared by all editors, never the
// password, only Picnic's auth key, encrypted at rest. Reached through /api/menu/picnic.

interface LinkRow {
  state: "code" | "linked" | "expired";
  auth_key: string | null;
  auth_iv: string | null;
  device_id: string;
  email: string | null;
  linked_by: string | null;
  linked_at: string | null;
  pending_until: string | null;
}

const codeMinutes = 10;

export function picnicEnabled(env: Pick<Env, "PICNIC_ENABLED" | "PICNIC_KEY_SECRET">): boolean {
  return env.PICNIC_ENABLED?.trim() === "true" && Boolean(env.PICNIC_KEY_SECRET?.trim());
}

const now = () => new Date().toISOString();

async function readRow(env: Env): Promise<LinkRow | null> {
  return env.DB.prepare(
    `SELECT state, auth_key, auth_iv, device_id, email, linked_by, linked_at, pending_until
     FROM picnic_link WHERE id = 1`,
  ).first<LinkRow>();
}

async function keyOf(env: Env, row: LinkRow): Promise<string | null> {
  if (!row.auth_key || !row.auth_iv) return null;
  return open(env.PICNIC_KEY_SECRET, row.auth_key, row.auth_iv);
}

/** A waiting code that ran out counts as no link at all. */
const isStale = (row: LinkRow) =>
  row.state === "code" && (!row.pending_until || row.pending_until < now());

export async function picnicStatus(env: Env): Promise<PicnicStatus> {
  const enabled = picnicEnabled(env);
  const row = enabled ? await readRow(env) : null;
  if (!row || isStale(row)) {
    return { enabled, state: "unlinked", email: null, linkedBy: null, linkedAt: null };
  }
  const names = new Map((await household(env)).map((member) => [member.id, member.name]));
  return {
    enabled,
    state: row.state,
    email: row.state === "code" ? null : row.email,
    linkedBy: row.linked_by ? (names.get(row.linked_by.toLowerCase()) ?? row.linked_by) : null,
    linkedAt: row.linked_at,
  };
}

function newDeviceId(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

async function storeLinked(
  env: Env,
  key: string,
  deviceId: string,
  editor: string,
  typed: string | null,
) {
  const email = (await readUser(key, deviceId)).email ?? typed;
  const { cipher, iv } = await seal(env.PICNIC_KEY_SECRET, key);
  await env.DB.prepare(
    `INSERT INTO picnic_link (id, state, auth_key, auth_iv, device_id, email, linked_by, linked_at)
     VALUES (1, 'linked', ?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (id) DO UPDATE SET state = 'linked', auth_key = ?1, auth_iv = ?2, device_id = ?3,
       email = ?4, linked_by = ?5, linked_at = ?6, pending_until = NULL,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  )
    .bind(cipher, iv, deviceId, email, editor, now())
    .run();
}

export async function linkPicnic(
  env: Env,
  email: string,
  password: string,
  editor: string,
): Promise<PicnicStatus> {
  const row = await readRow(env);
  if (row && row.state === "linked") {
    throw new InputError("Er is al een Picnic-account gekoppeld. Ontkoppel dat eerst.", 409);
  }
  const deviceId = newDeviceId();
  const { key, needsCode } = await login(email, password, deviceId);
  if (!needsCode) {
    await storeLinked(env, key, deviceId, editor, email);
    return picnicStatus(env);
  }
  await sendCode(key, deviceId);
  const { cipher, iv } = await seal(env.PICNIC_KEY_SECRET, key);
  await env.DB.prepare(
    `INSERT INTO picnic_link (id, state, auth_key, auth_iv, device_id, email, linked_by, pending_until)
     VALUES (1, 'code', ?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (id) DO UPDATE SET state = 'code', auth_key = ?1, auth_iv = ?2, device_id = ?3,
       email = ?4, linked_by = ?5, linked_at = NULL, pending_until = ?6,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  )
    .bind(
      cipher,
      iv,
      deviceId,
      email,
      editor,
      new Date(Date.now() + codeMinutes * 60_000).toISOString(),
    )
    .run();
  return picnicStatus(env);
}

export async function confirmPicnicCode(
  env: Env,
  code: string,
  editor: string,
): Promise<PicnicStatus> {
  const row = await readRow(env);
  if (!row || row.state !== "code") {
    throw new InputError("Er wacht geen code. Log eerst in bij Picnic.", 409);
  }
  const key = isStale(row) ? null : await keyOf(env, row);
  if (!key) return dropWaiting(env, row);
  let next: string;
  try {
    next = await verifyCode(key, code, row.device_id);
  } catch (error) {
    // Picnic no longer takes the key of this login: start over instead of asking for the code.
    if (error instanceof PicnicError && error.failure === "expired") await dropWaiting(env, row);
    throw error;
  }
  await storeLinked(env, next, row.device_id, editor, row.email);
  return picnicStatus(env);
}

/** Forgets the waiting login that was read, unless another one has taken its place since. */
async function dropWaiting(env: Env, row: LinkRow): Promise<never> {
  await env.DB.prepare("DELETE FROM picnic_link WHERE id = 1 AND state = 'code' AND auth_key IS ?")
    .bind(row.auth_key)
    .run();
  throw new InputError("De code is verlopen. Log opnieuw in bij Picnic.", 409);
}

/** Marks the key that was read as expired, unless another editor linked again since. */
export async function expireKey(env: Env, readKey: string | null) {
  await env.DB.prepare(
    `UPDATE picnic_link SET state = 'expired', auth_key = NULL, auth_iv = NULL,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = 1 AND state = 'linked' AND auth_key IS ?`,
  )
    .bind(readKey)
    .run();
}

/** The key and device of a working link, for calls that need one; 409 without. */
export async function linkedKey(
  env: Env,
): Promise<{ key: string; deviceId: string; stored: string | null }> {
  const row = await readRow(env);
  const key = row?.state === "linked" ? await keyOf(env, row) : null;
  if (!row || !key) {
    throw new InputError("Koppel eerst Picnic in Mijn › Boodschappen.", 409);
  }
  return { key, deviceId: row.device_id, stored: row.auth_key };
}

/** Reads the user with the stored key; a key Picnic no longer takes is dropped. */
export async function checkPicnic(env: Env): Promise<PicnicStatus> {
  const row = await readRow(env);
  if (!row || row.state !== "linked") return picnicStatus(env);
  const key = await keyOf(env, row);
  try {
    if (!key) throw new PicnicError("expired");
    await readUser(key, row.device_id);
  } catch (error) {
    if (!(error instanceof PicnicError) || error.failure !== "expired") throw error;
    // Only the key that was checked: another editor may have linked again in the meantime.
    await expireKey(env, row.auth_key);
  }
  return picnicStatus(env);
}

/** Logs out at Picnic when it can, and always forgets the key. */
export async function unlinkPicnic(env: Env): Promise<PicnicStatus> {
  const row = await readRow(env);
  const key = row ? await keyOf(env, row) : null;
  if (row && key) {
    await logout(key, row.device_id).catch(() => {});
  }
  await env.DB.exec("DELETE FROM picnic_link");
  return picnicStatus(env);
}
