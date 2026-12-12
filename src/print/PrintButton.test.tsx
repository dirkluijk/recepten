import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrintButton } from "./PrintButton.tsx";

function standalone(value: boolean | undefined) {
  Object.defineProperty(navigator, "standalone", { value, configurable: true });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  standalone(undefined);
});

describe("PrintButton", () => {
  it("prints without a fallback when the browser starts printing", async () => {
    vi.stubGlobal("print", () => window.dispatchEvent(new Event("beforeprint")));
    standalone(true);
    render(<PrintButton onPrint={() => window.print()}>Afdrukken</PrintButton>);

    await userEvent.click(screen.getByRole("button", { name: "Afdrukken" }));
    await act(() => vi.advanceTimersByTimeAsync(3000));

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers Safari when an iOS home screen app does not print", async () => {
    vi.stubGlobal("print", () => {});
    standalone(true);
    render(<PrintButton onPrint={() => window.print()}>Afdrukken</PrintButton>);

    await userEvent.click(screen.getByRole("button", { name: "Afdrukken" }));
    await act(() => vi.advanceTimersByTimeAsync(2000));

    const dialog = screen.getByRole("dialog", { name: "Afdrukken lukt hier niet" });
    expect(dialog.querySelector("a")?.getAttribute("href")).toBe(
      `x-safari-${window.location.href}`,
    );
    await userEvent.click(screen.getByRole("button", { name: "Sluiten" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stays quiet outside an iOS home screen app", async () => {
    vi.stubGlobal("print", () => {});
    standalone(undefined);
    render(<PrintButton onPrint={() => window.print()}>Afdrukken</PrintButton>);

    await userEvent.click(screen.getByRole("button", { name: "Afdrukken" }));
    await act(() => vi.advanceTimersByTimeAsync(3000));

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
