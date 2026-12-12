import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { hashInviteCode } from "../worker/auth/invite-code.ts";

// Creates a one-time invite for an editor and prints the link. Only the hash goes into D1.
// The e-mail address must also be in EDITOR_EMAILS, or the invite is refused when redeemed.
//
//   npm run invite -- editor@example.test                 local database
//   npm run invite -- editor@example.test --remote --origin https://recepten.example.workers.dev
//
// --reset-passkeys is the recovery when an editor lost every device: it removes their passkeys
// and sessions and voids their older invites, in the same statement batch as the new invite.

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    remote: { type: "boolean", default: false },
    "reset-passkeys": { type: "boolean", default: false },
    state: { type: "string" },
    days: { type: "string", default: "7" },
    origin: { type: "string", default: "http://localhost:5173" },
  },
});

const email = positionals[0]?.trim().toLowerCase();
if (!email?.includes("@")) {
  console.error(
    "Usage: npm run invite -- <email> [--remote] [--origin <url>] [--days <n>] [--reset-passkeys]",
  );
  process.exit(1);
}

const code = randomBytes(18).toString("base64url");
const expiresAt = new Date(Date.now() + Number(values.days) * 24 * 60 * 60 * 1000).toISOString();
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const editor = `(SELECT id FROM "user" WHERE lower(email) = ${quote(email)})`;
const now = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
const reset = values["reset-passkeys"]
  ? [
      `DELETE FROM passkey WHERE "userId" IN ${editor};`,
      `DELETE FROM "session" WHERE "userId" IN ${editor};`,
      `UPDATE invites SET expires_at = ${now} WHERE lower(email) = ${quote(email)} AND expires_at > ${now};`,
    ]
  : [];
const sql = [
  ...reset,
  `INSERT INTO invites (code_hash, email, expires_at) VALUES (${quote(
    await hashInviteCode(code),
  )}, ${quote(email)}, ${quote(expiresAt)});`,
].join(" ");

const target = values.remote
  ? ["--remote"]
  : ["--local", ...(values.state ? ["--persist-to", values.state] : [])];
execFileSync("npx", ["wrangler", "d1", "execute", "DB", ...target, "--command", sql], {
  stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
});

console.log(`${values.origin}/welkom?code=${code}`);
