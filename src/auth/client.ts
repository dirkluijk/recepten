import { passkeyClient } from "@better-auth/passkey/client";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [passkeyClient()],
});

export async function redeemInvite(code: string): Promise<boolean> {
  const response = await fetch("/api/auth/invite/redeem", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (response.ok) {
    authClient.$store.notify("$sessionSignal");
  }
  return response.ok;
}

/** Deletes a passkey through the server-side guard that always keeps one. */
export async function deletePasskey(id: string): Promise<"deleted" | "last" | "failed"> {
  const response = await fetch("/api/auth/editor/delete-passkey", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id }),
  });
  if (response.ok) {
    authClient.$store.notify("$listPasskeys");
    return "deleted";
  }
  const body = (await response.json().catch(() => null)) as { code?: string } | null;
  return body?.code === "LAST_PASSKEY" ? "last" : "failed";
}

/** A readable default name for a new passkey, so two passkeys can be told apart. */
export function deviceName(userAgent: string = navigator.userAgent): string {
  if (/iPhone/.test(userAgent)) return "iPhone";
  if (/iPad/.test(userAgent)) return "iPad";
  if (/Android/.test(userAgent)) return "Android";
  if (/Macintosh/.test(userAgent)) return "Mac";
  if (/Windows/.test(userAgent)) return "Windows";
  return "Passkey";
}
