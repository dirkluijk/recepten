import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeEach } from "vitest";
import { releaseAuthStores } from "./auth-stores.ts";

// Most tests render "/" as the recipe book; the start-page tests clear this to test the default.
beforeEach(() => {
  localStorage.setItem("recepten.start", "book");
});

afterEach(() => {
  cleanup();
});

// Before jsdom goes away: better-auth's session store would otherwise clean up a second later on a
// window that no longer exists, an unhandled error that fails the run now and then (TASK-66).
afterAll(() => {
  releaseAuthStores();
});
