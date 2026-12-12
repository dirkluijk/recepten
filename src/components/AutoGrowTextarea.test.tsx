import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AutoGrowTextarea } from "./AutoGrowTextarea.tsx";

function Field() {
  const [value, setValue] = useState("");
  return (
    <AutoGrowTextarea aria-label="Stap" value={value} onChange={(e) => setValue(e.target.value)} />
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AutoGrowTextarea", () => {
  it("leaves the height to CSS where field-sizing is supported", async () => {
    vi.stubGlobal("CSS", { supports: () => true });
    render(<Field />);

    await userEvent.type(screen.getByLabelText("Stap"), "Fruit de ui.");

    const field = screen.getByLabelText("Stap") as HTMLTextAreaElement;
    expect(field.className).toContain("auto-grow");
    expect(field.style.height).toBe("");
  });

  it("grows with its content without field-sizing (iOS Safari)", async () => {
    vi.stubGlobal("CSS", { supports: () => false });
    let content = 48;
    vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockImplementation(
      () => content,
    );
    render(<Field />);
    const field = screen.getByLabelText("Stap") as HTMLTextAreaElement;
    expect(field.style.height).toBe("48px");

    content = 120;
    await userEvent.type(field, "Een lange stap{enter}met meer regels");

    expect(field.style.height).toBe("120px");
  });
});
