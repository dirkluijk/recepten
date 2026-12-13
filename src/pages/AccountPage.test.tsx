import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { authClient } from "../auth/client.ts";
import * as device from "../push/device.ts";
import { renderApp } from "../test/render.tsx";

const order: string[] = [];

vi.mock("../auth/client.ts", async (original) => {
  const actual = await original<typeof import("../auth/client.ts")>();
  return {
    ...actual,
    authClient: {
      useSession: () => ({
        isPending: false,
        data: { user: { email: "editor@example.test", name: "Editor" } },
      }),
      useListPasskeys: () => ({ data: [] }),
      getSession: async () => ({ data: null }),
      signOut: vi.fn(async () => {
        order.push("signOut");
      }),
      $store: { notify: () => {} },
    },
  };
});

vi.mock("../push/device.ts", async (original) => ({
  ...(await original<typeof device>()),
  forgetReminder: vi.fn(async () => {
    order.push("forgetReminder");
  }),
}));

describe("AccountPage", () => {
  it("removes this device's freezer reminder before the session ends", async () => {
    renderApp("/account", undefined, { editor: "editor" });

    await userEvent.click(screen.getByRole("button", { name: "Log uit" }));

    await waitFor(() => expect(authClient.signOut).toHaveBeenCalled());
    expect(device.forgetReminder).toHaveBeenCalled();
    expect(order).toEqual(["forgetReminder", "signOut"]);
  });
});
