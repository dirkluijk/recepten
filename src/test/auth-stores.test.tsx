import { describe, expect, it } from "vitest";
import { authClient } from "../auth/client.ts";
import { releaseAuthStores } from "./auth-stores.ts";

describe("releaseAuthStores", () => {
  it("unmounts the session store at once, before the test environment goes away", () => {
    const session = authClient.$store.atoms.session as unknown as {
      listen: (listener: () => void) => () => void;
      active?: boolean;
    };
    const stop = session.listen(() => {});
    stop();
    // Without the release the store stays active for another second, and its cleanup then runs
    // on a torn-down jsdom window (TASK-66).
    expect(session.active).toBe(true);

    releaseAuthStores();

    expect(session.active).toBe(false);
  });
});
