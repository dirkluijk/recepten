import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { openLayers, useBackClose } from "./backClose.ts";

function Sheet({
  name,
  onClose,
  children,
}: {
  name: string;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  useBackClose(onClose);
  return (
    <div role="dialog" aria-label={name}>
      <button type="button" onClick={onClose}>
        Sluit {name}
      </button>
      {children}
    </div>
  );
}

function Page() {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOuter(true)}>
        Open
      </button>
      {outer && (
        <Sheet name="regelblad" onClose={() => setOuter(false)}>
          <button type="button" onClick={() => setInner(true)}>
            Kies
          </button>
          {inner && <Sheet name="kiesblad" onClose={() => setInner(false)} />}
        </Sheet>
      )}
    </>
  );
}

const depth = () => (history.state as { sheet?: number } | null)?.sheet ?? 0;
const back = () => act(async () => history.back());

describe("Vorige closes the open sheet (TASK-119)", () => {
  it("closes an open sheet and stays on the page", async () => {
    const start = history.length;
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(depth()).toBe(1));
    expect(history.length).toBe(start + 1);

    await back();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(depth()).toBe(0);
    expect(openLayers()).toBe(0);
  });

  it("closes nested sheets one at a time", async () => {
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await userEvent.click(screen.getByRole("button", { name: "Kies" }));
    await waitFor(() => expect(depth()).toBe(2));

    await back();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "kiesblad" })).toBeNull());
    expect(screen.getByRole("dialog", { name: "regelblad" })).toBeDefined();
    await back();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(depth()).toBe(0);
  });

  it("takes its entry back when closed with the cross, without leaving the page", async () => {
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(depth()).toBe(1));

    await userEvent.click(screen.getByRole("button", { name: "Sluit regelblad" }));
    await waitFor(() => expect(depth()).toBe(0));
    expect(screen.getByRole("button", { name: "Open" })).toBeDefined();
    expect(openLayers()).toBe(0);
  });

  it("steps past an entry left behind by a sheet that closed by leaving the page", async () => {
    const page = location.pathname;
    history.replaceState({ idx: 5 }, "");
    const { unmount } = render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(depth()).toBe(1));

    // A link in the sheet opens another page; the sheet goes with the old page.
    history.pushState({ idx: 6 }, "", "/ergens-anders");
    unmount();
    await act(async () => undefined);
    expect(openLayers()).toBe(0);

    await back();
    await waitFor(() => expect(location.pathname).toBe(page));
    await waitFor(() => expect(depth()).toBe(0));
  });
});
