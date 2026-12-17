import { useEffect, useState } from "react";
import type { ReminderMode } from "../../shared/schema.ts";
import { Switch } from "../components/Switch.tsx";
import {
  defaultHour,
  defaultSettings,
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

const weekdays = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];

function HourSelect({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (hour: number) => void;
}) {
  return (
    <label className="reminder-hour">
      <span>{label}</span>
      <select
        className="input"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {hours.map((hour) => (
          <option key={hour} value={hour}>
            {String(hour).padStart(2, "0")}:00
          </option>
        ))}
      </select>
    </label>
  );
}

type Message = { text: string; error: boolean };

/**
 * Mijn > Meldingen: the freezer reminder, 'Plan volgende week' and new comments on recipes, each
 * on or off per device. The device's push subscription exists while at least one of them is on.
 */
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

  const toggle = (kind: "freezerOn" | "planOn" | "commentsOn", on: boolean, done: string) => {
    if (!settings) {
      // The first reminder on this device: ask for permission and subscribe, straight from the tap.
      if (!on || !publicKey) return;
      const next = { ...defaultSettings, freezerOn: false, planOn: false, [kind]: true };
      void act(async () => {
        await enableReminder(publicKey, next);
        setSettings(next);
      }, done);
      return;
    }
    const next = { ...settings, commentsOn: settings.commentsOn !== false, [kind]: on };
    if (!next.freezerOn && !next.planOn && !next.commentsOn) {
      void act(async () => {
        await disableReminder();
        setSettings(null);
      }, done);
      return;
    }
    const previous = settings;
    setSettings(next);
    void act(async () => {
      try {
        await updateReminder(next);
      } catch (problem) {
        setSettings(previous);
        throw problem;
      }
    }, done);
  };

  const chooseMode = (mode: ReminderMode) => {
    if (!settings || settings.mode === mode) return;
    // Follow the new moment's default unless an own hour was chosen.
    const hour = settings.hour === defaultHour[settings.mode] ? defaultHour[mode] : settings.hour;
    change({ ...settings, mode, hour });
  };

  const ready = support === "ok" && settings !== undefined;
  const locked = !online || busy;
  const cannotStart = settings === null && !publicKey;

  return (
    <div className="reminder-page">
      <p className="hint">
        Je zet herinneringen per apparaat aan. Op een iPhone werkt het alleen vanuit de app op je
        beginscherm.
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

      <section aria-labelledby="manage-reminders" className="reminders">
        <h2 id="manage-reminders">Vriezerherinnering</h2>
        <p className="hint">Een melding als er iets uit de vriezer op het weekmenu staat.</p>
        {ready && (
          <>
            <Switch
              label="Vriezerherinnering"
              checked={settings?.freezerOn === true}
              disabled={locked || cannotStart}
              onChange={(on) =>
                toggle(
                  "freezerOn",
                  on,
                  on ? "Vriezerherinnering staat aan." : "Vriezerherinnering staat uit.",
                )
              }
            />
            {settings?.freezerOn && (
              <>
                <fieldset className="segmented">
                  <legend className="visually-hidden">Wanneer</legend>
                  {modes.map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      className="segment"
                      aria-pressed={settings.mode === mode.value}
                      disabled={locked}
                      onClick={() => chooseMode(mode.value)}
                    >
                      {mode.name}
                    </button>
                  ))}
                </fieldset>
                <p className="hint">{modes.find((mode) => mode.value === settings.mode)?.hint}</p>
                <HourSelect
                  label="Hoe laat"
                  value={settings.hour}
                  disabled={locked}
                  onChange={(hour) => change({ ...settings, hour })}
                />
              </>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="manage-plan-reminder" className="reminders">
        <h2 id="manage-plan-reminder">Plan volgende week</h2>
        <p className="hint">Een melding als volgende week nog niet helemaal gepland is.</p>
        {ready && (
          <>
            <Switch
              label="Plan volgende week"
              checked={settings?.planOn === true}
              disabled={locked || cannotStart}
              onChange={(on) =>
                toggle(
                  "planOn",
                  on,
                  on ? "Planherinnering staat aan." : "Planherinnering staat uit.",
                )
              }
            />
            {settings?.planOn && (
              <>
                <label className="reminder-hour">
                  <span>Dag</span>
                  <select
                    className="input"
                    value={settings.planWeekday}
                    disabled={locked}
                    onChange={(event) =>
                      change({ ...settings, planWeekday: Number(event.target.value) })
                    }
                  >
                    {weekdays.map((name, index) => (
                      <option key={name} value={index + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <HourSelect
                  label="Om"
                  value={settings.planHour}
                  disabled={locked}
                  onChange={(planHour) => change({ ...settings, planHour })}
                />
              </>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="manage-comment-push" className="reminders">
        <h2 id="manage-comment-push">Nieuwe opmerkingen</h2>
        <p className="hint">Een melding als iemand anders iets schrijft bij een recept.</p>
        {ready && (
          <Switch
            label="Nieuwe opmerkingen"
            checked={settings ? settings.commentsOn !== false : false}
            disabled={locked || cannotStart}
            onChange={(on) =>
              toggle(
                "commentsOn",
                on,
                on
                  ? "Meldingen bij nieuwe opmerkingen staan aan."
                  : "Meldingen bij nieuwe opmerkingen staan uit.",
              )
            }
          />
        )}
      </section>

      {ready && settings && (
        <button
          type="button"
          className="button"
          disabled={locked}
          onClick={() => void act(sendTestReminder, "Testmelding verstuurd.")}
        >
          Stuur testmelding
        </button>
      )}

      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={message.error ? "error-banner" : "saved"}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
