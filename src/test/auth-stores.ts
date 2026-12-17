import { cleanStores } from "nanostores";
import { authClient } from "../auth/client.ts";

/**
 * Unmounts better-auth's stores now. Nanostores waits a second after the last listener before it
 * runs a store's cleanup; for the session that removes a "storage" listener from the jsdom window,
 * which may already be gone after the last test of a file.
 */
export function releaseAuthStores(): void {
  // The client is a proxy: its atoms can be read by name, not listed.
  const { atoms } = authClient.$store;
  cleanStores(atoms.session, atoms.$sessionSignal);
}
