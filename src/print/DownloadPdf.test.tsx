import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Offline, OfflineContext } from "../offline/context.ts";
import { DownloadPdf } from "./DownloadPdf.tsx";

function renderButton(online = true) {
  const value: Offline = {
    state: "ready",
    online,
    progress: { done: 1, total: 1 },
    update: { available: false, apply: () => {} },
  };
  render(
    <OfflineContext value={value}>
      <DownloadPdf url="/api/pdf/boek" name="Ons receptenboek" />
    </OfflineContext>,
  );
}

function servePdf(
  response = new Response("%PDF-1.7", { headers: { "content-type": "application/pdf" } }),
) {
  const fetch = vi.fn(async () => response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function withNavigator(extra: Record<string, unknown>) {
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), extra));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("DownloadPdf", () => {
  it("shares the PDF as a file where the share sheet takes files (iOS)", async () => {
    const fetch = servePdf();
    const share = vi.fn(async () => {});
    withNavigator({ canShare: () => true, share });
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));

    expect(fetch).toHaveBeenCalledWith("/api/pdf/boek");
    const [data] = share.mock.calls[0] as unknown as [{ files: File[]; title: string }];
    expect(data.title).toBe("Ons receptenboek");
    expect(data.files[0]?.name).toBe("Ons receptenboek.pdf");
    expect(data.files[0]?.type).toBe("application/pdf");
  });

  it("downloads the file elsewhere", async () => {
    servePdf();
    withNavigator({ canShare: undefined });
    const createObjectURL = vi.fn(() => "blob:pdf");
    vi.stubGlobal(
      "URL",
      Object.assign(Object.create(URL), { createObjectURL, revokeObjectURL: vi.fn() }),
    );
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));

    expect(clicked[0]?.href).toBe("blob:pdf");
    expect(clicked[0]?.download).toBe("Ons receptenboek.pdf");
  });

  it("offers a second tap when iOS refuses to share after the wait", async () => {
    servePdf();
    const share = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("No gesture", "NotAllowedError"))
      .mockResolvedValueOnce(undefined);
    withNavigator({ canShare: () => true, share });
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    await userEvent.click(await screen.findByRole("button", { name: "Bewaar of deel de PDF" }));

    expect(share).toHaveBeenCalledTimes(2);
  });

  it("shows the server's message when the PDF cannot be made", async () => {
    servePdf(Response.json({ error: "Probeer het over een minuut opnieuw." }, { status: 429 }));
    withNavigator({ canShare: undefined });
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));

    expect((await screen.findByRole("alert")).textContent).toContain("over een minuut");
  });

  it("explains that a PDF needs a connection", () => {
    renderButton(false);

    expect(screen.getByRole("button", { name: "Download PDF" })).toHaveProperty("disabled", true);
    expect(screen.getByText("PDF maken kan alleen online.")).toBeDefined();
  });
});
