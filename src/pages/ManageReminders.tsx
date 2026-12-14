import { useEffect, useState } from "react";
import type { ReminderMode } from "../../shared/schema.ts";
import { Switch } from "../components/Switch.tsx";
import {
  defaultHour,
  disableReminder,
  enableReminder,
  fetchPublicKey,
  loadReminder,
  pushSupport,
  type ReminderSettings,
  sendTestReminder,
  updateReminder,
} from "../push/device.ts";

const modes: { value: ReminderMode; name: string; hint: string }[] = [
  {
    value: "evening",
    name: "De avond ervoor",
    hint: "Dan kan het 's nachts in de koelkast ontdooien.",
  },
  { value: "morning", name: "De ochtend zelf", hint: "Handig als het snel ontdooit." },
];

const hours = Array.from({ length: 24 }, (_, hour) => hour);

type Message = { text: string; error: boolean };

/** Vriezerherinnering in Mijn: a push on days with a freezer dish, set per device. */
export function ManageReminders({ online }: { online: boolean }) {
  const [support] = useState(pushSupport);
  const [settings, setSettings] = useState<ReminderSettings | null | undefined>(undefined);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    if (support !== "ok") return;
    let active = true;
    // The key is fetched up front, so a tap can ask for permission before awaiting anything.
    Promise.all([loadReminder(), fetchPublicKey()])
      .then(([loaded, key]) => {
        if (!active) return;
        setSettings(loaded);
        setPublicKey(key);
      })
      .catch((problem) => {
        if (!active) return;
        setSettings(null);
        setMessage({
          text: problem instanceof Error ? problem.message : String(problem),
          error: true,
        });
      });
    return () => {
      active = false;
    };
  }, [support]);

  const act = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ text: done, error: false });
    } catch (problem) {
      setMessage({
        text: problem instanceof Error ? problem.message : String(problem),
        error: true,
      });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (on: boolean) => {
    if (on) {
      if (!publicKey) return;
      const next = { mode: "evening" as const, hour: defaultHour.evening };
      void act(async () => {
        await enableReminder(publicKey, next);
        setSettings(next);
      }, "Herinnering staat aan.");
    } else {
      void act(async () => {
        await disableReminder();
        setSettings(null);
      }, "Herinnering staat uit.");
    }
  };

  const change = (next: ReminderSettings) => {
    const previous = settings;
    setSettings(next);
    void act(async () => {
      try {
        await updateReminder(next);
      } catch (problem) {
        setSettings(previous);
        throw problem;
      }
    }, "Bewaard.");
  };

  const chooseMode = (mode: ReminderMode) => {
    if (!settings || settings.mode === mode) return;
    // Follow the new moment's default unless an own hour was chosen.
    const hour = settings.hour === defaultHour[settings.mode] ? defaultHour[mode] : settings.hour;
    change({ mode, hour });
  };

  return (
    <section aria-labelledby="manage-reminders" className="reminders">
      <h2 id="manage-reminders">Vriezerherinnering</h2>
      <p className="hint">
        Een melding als er iets uit de vriezer op het weekmenu staat, en op woensdagochtend als
        volgende week nog niet gepland is. Je zet dit per apparaat aan. Op een iPhone werkt het
        alleen vanuit de app op je beginscherm.
      </p>

      {support === "ios-browser" && (
        <p className="hint">
          Je hebt het receptenboek nu in de browser open. Zet het eerst op je beginscherm (in
          Safari: Deel, dan 'Zet op beginscherm') en open het daar.
        </p>
      )}
      {support === "unsupported" && (
        <p className="hint">Deze browser kan geen meldingen ontvangen.</p>
      )}
      {support === "denied" && (
        <p className="hint">
          Meldingen staan uit voor deze app. Zet ze aan in de instellingen van je telefoon of
          browser en kom dan hier terug.
        </p>
      )}

      {support === "ok" && settings !== undefined && (
        <>
          <Switch
            label="Herinnering op dit apparaat"
            checked={settings !== null}
            disabled={!online || busy || (settings === null && !publicKey)}
            onChange={toggle}
          />
          {settings && (
            <>
              <fieldset className="segmented">
                <legend className="visually-hidden">Wanneer</legend>
                {modes.map((mode) => (
                  <button
                    key={mode.value}
                    type="button"
                    className="segment"
                    aria-pressed={settings.mode === mode.value}
                    disabled={!online || busy}
                    onClick={() => chooseMode(mode.value)}
                  >
                    {mode.name}
                  </button>
                ))}
              </fieldset>
              <p className="hint">{modes.find((mode) => mode.value === settings.mode)?.hint}</p>
              <label className="reminder-hour">
                <span>Hoe laat</span>
                <select
                  className="input"
                  value={settings.hour}
                  disabled={!online || busy}
                  onChange={(event) =>
                    change({ mode: settings.mode, hour: Number(event.target.value) })
                  }
                >
                  {hours.map((hour) => (
                    <option key={hour} value={hour}>
                      {String(hour).padStart(2, "0")}:00
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="button"
                disabled={!online || busy}
                onClick={() => void act(sendTestReminder, "Testmelding verstuurd.")}
              >
                Stuur testmelding
              </button>
            </>
          )}
        </>
      )}

      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={message.error ? "error-banner" : "saved"}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
