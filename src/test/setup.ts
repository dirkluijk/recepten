import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

// Most tests render "/" as the recipe book; the start-page tests clear this to test the default.
beforeEach(() => {
  localStorage.setItem("recepten.start", "book");
});

afterEach(() => {
  cleanup();
});
