import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as device from "../push/device.ts";
import { ManageReminders } from "./ManageReminders.tsx";

vi.mock("../push/device.ts", async (original) => ({
  ...(await original<typeof device>()),
  pushSupport: vi.fn(() => "ok"),
  loadReminder: vi.fn(async () => null),
  fetchPublicKey: vi.fn(async () => "public-key"),
  enableReminder: vi.fn(async () => {}),
  updateReminder: vi.fn(async () => {}),
  disableReminder: vi.fn(async () => {}),
  sendTestReminder: vi.fn(async () => {}),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(device.pushSupport).mockReturnValue("ok");
  vi.mocked(device.loadReminder).mockResolvedValue(null);
});

const toggle = () => screen.findByRole("switch", { name: "Herinnering op dit apparaat" });

describe("ManageReminders", () => {
  it("explains that an iPhone needs the app on the Home Screen", async () => {
    vi.mocked(device.pushSupport).mockReturnValue("ios-browser");
    render(<ManageReminders online />);
    expect(await screen.findByText(/alleen vanuit de app op je beginscherm/)).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("says so when notifications are blocked", async () => {
    vi.mocked(device.pushSupport).mockReturnValue("denied");
    render(<ManageReminders online />);
    expect(await screen.findByText(/Meldingen staan uit voor deze app/)).toBeTruthy();
  });

  it("turns on for the evening before at 20:00 straight from the tap", async () => {
    render(<ManageReminders online />);
    const on = await toggle();
    expect(on.getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByLabelText("Hoe laat")).toBeNull();

    await userEvent.click(on);

    expect(device.enableReminder).toHaveBeenCalledWith("public-key", {
      mode: "evening",
      hour: 20,
    });
    await waitFor(() => expect(on.getAttribute("aria-checked")).toBe("true"));
    expect(
      screen.getByRole("button", { name: "De avond ervoor" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect((screen.getByLabelText("Hoe laat") as HTMLSelectElement).value).toBe("20");
    expect(screen.getByRole("status").textContent).toBe("Herinnering staat aan.");
  });

  it("shows a refused permission and stays off", async () => {
    vi.mocked(device.enableReminder).mockRejectedValueOnce(new Error("Geen toestemming."));
    render(<ManageReminders online />);
    const on = await toggle();
    await userEvent.click(on);
    expect((await screen.findByRole("alert")).textContent).toBe("Geen toestemming.");
    expect(on.getAttribute("aria-checked")).toBe("false");
  });

  it("changes the moment and the hour of a device that is on", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue({ mode: "evening", hour: 20 });
    render(<ManageReminders online />);
    await waitFor(async () => expect((await toggle()).getAttribute("aria-checked")).toBe("true"));

    await userEvent.click(screen.getByRole("button", { name: "De ochtend zelf" }));
    expect(device.updateReminder).toHaveBeenLastCalledWith({ mode: "morning", hour: 7 });
    await waitFor(() =>
      expect((screen.getByLabelText("Hoe laat") as HTMLSelectElement).value).toBe("7"),
    );

    await userEvent.selectOptions(screen.getByLabelText("Hoe laat"), "8");
    expect(device.updateReminder).toHaveBeenLastCalledWith({ mode: "morning", hour: 8 });
    expect((await screen.findByRole("status")).textContent).toBe("Bewaard.");
  });

  it("keeps a chosen hour when switching the moment", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue({ mode: "evening", hour: 19 });
    render(<ManageReminders online />);
    await userEvent.click(await screen.findByRole("button", { name: "De ochtend zelf" }));
    expect(device.updateReminder).toHaveBeenLastCalledWith({ mode: "morning", hour: 19 });
  });

  it("sends a test notification and turns off", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue({ mode: "morning", hour: 7 });
    render(<ManageReminders online />);

    await userEvent.click(await screen.findByRole("button", { name: "Stuur testmelding" }));
    expect(device.sendTestReminder).toHaveBeenCalled();
    expect((await screen.findByRole("status")).textContent).toBe("Testmelding verstuurd.");

    await userEvent.click(await toggle());
    expect(device.disableReminder).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText("Hoe laat")).toBeNull());
  });

  it("says why it cannot be turned on when the server has no push set up", async () => {
    vi.mocked(device.fetchPublicKey).mockRejectedValueOnce(
      new Error("Herinneringen zijn nog niet ingesteld."),
    );
    render(<ManageReminders online />);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Herinneringen zijn nog niet ingesteld.",
    );
    expect((await toggle()).hasAttribute("disabled")).toBe(true);
  });

  it("is read-only offline", async () => {
    render(<ManageReminders online={false} />);
    expect((await toggle()).hasAttribute("disabled")).toBe(true);
  });
});
