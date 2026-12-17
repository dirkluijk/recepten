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

const both: device.ReminderSettings = {
  mode: "evening",
  hour: 20,
  freezerOn: true,
  planOn: true,
  planWeekday: 3,
  planHour: 9,
  commentsOn: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(device.pushSupport).mockReturnValue("ok");
  vi.mocked(device.loadReminder).mockResolvedValue(null);
});

const freezer = () => screen.findByRole("switch", { name: "Vriezerherinnering" });
const plan = () => screen.findByRole("switch", { name: "Plan volgende week" });
const comments = () => screen.findByRole("switch", { name: "Nieuwe opmerkingen" });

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

  it("turns the freezer reminder on alone, for the evening before at 20:00", async () => {
    render(<ManageReminders online />);
    const on = await freezer();
    expect(on.getAttribute("aria-checked")).toBe("false");
    expect((await plan()).getAttribute("aria-checked")).toBe("false");

    await userEvent.click(on);

    expect(device.enableReminder).toHaveBeenCalledWith("public-key", {
      ...both,
      planOn: false,
    });
    await waitFor(() => expect(on.getAttribute("aria-checked")).toBe("true"));
    expect(
      screen.getByRole("button", { name: "De avond ervoor" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect((screen.getByLabelText("Hoe laat") as HTMLSelectElement).value).toBe("20");
    expect(screen.queryByLabelText("Dag")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Vriezerherinnering staat aan.");
  });

  it("turns the plan reminder on alone, on Wednesday at 09:00", async () => {
    render(<ManageReminders online />);
    await userEvent.click(await plan());

    expect(device.enableReminder).toHaveBeenCalledWith("public-key", {
      ...both,
      freezerOn: false,
    });
    await waitFor(() =>
      expect((screen.getByLabelText("Dag") as HTMLSelectElement).value).toBe("3"),
    );
    expect((screen.getByLabelText("Om") as HTMLSelectElement).value).toBe("9");
    expect(screen.queryByLabelText("Hoe laat")).toBeNull();
  });

  it("shows a refused permission and stays off", async () => {
    vi.mocked(device.enableReminder).mockRejectedValueOnce(new Error("Geen toestemming."));
    render(<ManageReminders online />);
    const on = await freezer();
    await userEvent.click(on);
    expect((await screen.findByRole("alert")).textContent).toBe("Geen toestemming.");
    expect(on.getAttribute("aria-checked")).toBe("false");
  });

  it("changes the plan reminder's day and hour", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue(both);
    render(<ManageReminders online />);

    await userEvent.selectOptions(await screen.findByLabelText("Dag"), "7");
    expect(device.updateReminder).toHaveBeenLastCalledWith({ ...both, planWeekday: 7 });
    await userEvent.selectOptions(screen.getByLabelText("Om"), "19");
    expect(device.updateReminder).toHaveBeenLastCalledWith({
      ...both,
      planWeekday: 7,
      planHour: 19,
    });
    expect((await screen.findByRole("status")).textContent).toBe("Bewaard.");
  });

  it("changes the moment and the hour of the freezer reminder", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue(both);
    render(<ManageReminders online />);

    await userEvent.click(await screen.findByRole("button", { name: "De ochtend zelf" }));
    expect(device.updateReminder).toHaveBeenLastCalledWith({ ...both, mode: "morning", hour: 7 });
    await userEvent.selectOptions(screen.getByLabelText("Hoe laat"), "8");
    expect(device.updateReminder).toHaveBeenLastCalledWith({ ...both, mode: "morning", hour: 8 });
  });

  it("keeps a chosen hour when switching the moment", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue({ ...both, hour: 19 });
    render(<ManageReminders online />);
    await userEvent.click(await screen.findByRole("button", { name: "De ochtend zelf" }));
    expect(device.updateReminder).toHaveBeenLastCalledWith({
      ...both,
      mode: "morning",
      hour: 19,
    });
  });

  it("turns one reminder off and keeps the device for the other", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue(both);
    render(<ManageReminders online />);

    await userEvent.click(await freezer());
    expect(device.updateReminder).toHaveBeenLastCalledWith({ ...both, freezerOn: false });
    expect(device.disableReminder).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText("Hoe laat")).toBeNull());
    expect(screen.getByLabelText("Dag")).toBeTruthy();
  });

  it("removes the device when the last reminder goes off", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue({
      ...both,
      freezerOn: false,
      commentsOn: false,
    });
    render(<ManageReminders online />);

    await userEvent.click(await plan());
    expect(device.disableReminder).toHaveBeenCalled();
    expect(device.updateReminder).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText("Dag")).toBeNull());
    expect((await freezer()).getAttribute("aria-checked")).toBe("false");
  });

  it("has new comments on by default and turns them off on this device only", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue(both);
    render(<ManageReminders online />);

    const on = await comments();
    expect(on.getAttribute("aria-checked")).toBe("true");
    await userEvent.click(on);
    expect(device.updateReminder).toHaveBeenLastCalledWith({ ...both, commentsOn: false });
    expect(device.disableReminder).not.toHaveBeenCalled();
    expect((await screen.findByRole("status")).textContent).toBe(
      "Meldingen bij nieuwe opmerkingen staan uit.",
    );
  });

  it("counts a device saved before the comment switch as on", async () => {
    const { commentsOn: _, ...older } = both;
    vi.mocked(device.loadReminder).mockResolvedValue(older as device.ReminderSettings);
    render(<ManageReminders online />);
    expect((await comments()).getAttribute("aria-checked")).toBe("true");
  });

  it("turns comments on alone on a device without reminders", async () => {
    render(<ManageReminders online />);
    await userEvent.click(await comments());

    expect(device.enableReminder).toHaveBeenCalledWith("public-key", {
      ...both,
      freezerOn: false,
      planOn: false,
    });
  });

  it("turns the second reminder on without asking for permission again", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue({ ...both, planOn: false });
    render(<ManageReminders online />);
    await userEvent.click(await plan());
    expect(device.enableReminder).not.toHaveBeenCalled();
    expect(device.updateReminder).toHaveBeenLastCalledWith(both);
  });

  it("sends a test notification while a reminder is on", async () => {
    vi.mocked(device.loadReminder).mockResolvedValue({ ...both, freezerOn: false });
    render(<ManageReminders online />);

    await userEvent.click(await screen.findByRole("button", { name: "Stuur testmelding" }));
    expect(device.sendTestReminder).toHaveBeenCalled();
    expect((await screen.findByRole("status")).textContent).toBe("Testmelding verstuurd.");
  });

  it("says why it cannot be turned on when the server has no push set up", async () => {
    vi.mocked(device.fetchPublicKey).mockRejectedValueOnce(
      new Error("Herinneringen zijn nog niet ingesteld."),
    );
    render(<ManageReminders online />);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Herinneringen zijn nog niet ingesteld.",
    );
    expect((await freezer()).hasAttribute("disabled")).toBe(true);
    expect((await plan()).hasAttribute("disabled")).toBe(true);
  });

  it("is read-only offline", async () => {
    render(<ManageReminders online={false} />);
    expect((await freezer()).hasAttribute("disabled")).toBe(true);
    expect((await plan()).hasAttribute("disabled")).toBe(true);
  });
});
