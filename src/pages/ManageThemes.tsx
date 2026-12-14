import { useEffect, useState } from "react";
import type { DayTheme } from "../../shared/types.ts";
import { useHoldUpdate } from "../offline/hold.ts";

const weekdays = ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];

type Send = (method: string, path: string, body?: unknown) => Promise<void>;
type Run = (action: () => Promise<void>, done: string) => void;

/** Dagthema's in Mijn: an emoji and a name per weekday, as a hint in the week menu. */
export function ManageThemes({ online, send, run }: { online: boolean; send: Send; run: Run }) {
  const [themes, setThemes] = useState<(DayTheme | null)[] | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/menu/themes", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? (response.json() as Promise<(DayTheme | null)[]>) : null))
      .then((loaded) => active && setThemes(Array.isArray(loaded) ? loaded : null))
      .catch(() => active && setThemes(null));
    return () => {
      active = false;
    };
  }, []);

  if (!themes) return null;
  return (
    <section aria-labelledby="manage-themes">
      <h2 className="visually-hidden" id="manage-themes">
        Dagthema's
      </h2>
      <p className="hint">Een hint bij de dag in het weekmenu.</p>
      <ul className="manage-list">
        {weekdays.map((weekday, index) => (
          <ThemeRow
            key={weekday}
            weekday={weekday}
            theme={themes[index] ?? null}
            online={online}
            onSave={(theme) =>
              run(async () => {
                await send("PUT", `/api/menu/themes/${index + 1}`, theme);
                setThemes(themes.map((t, i) => (i === index ? (theme.name ? theme : null) : t)));
              }, "Dagthema bewaard.")
            }
          />
        ))}
      </ul>
    </section>
  );
}

function ThemeRow({
  weekday,
  theme,
  online,
  onSave,
}: {
  weekday: string;
  theme: DayTheme | null;
  online: boolean;
  onSave: (theme: { emoji: string | null; name: string }) => void;
}) {
  const [emoji, setEmoji] = useState(theme?.emoji ?? "");
  const [name, setName] = useState(theme?.name ?? "");
  const changed = emoji !== (theme?.emoji ?? "") || name !== (theme?.name ?? "");
  useHoldUpdate(changed);
  return (
    <li className="theme-row">
      <span className="theme-weekday">{weekday}</span>
      <input
        className="input theme-emoji"
        aria-label={`Emoji voor ${weekday.toLowerCase()}`}
        placeholder="+"
        value={emoji}
        maxLength={16}
        onChange={(event) => setEmoji(event.target.value)}
      />
      <input
        className="input"
        aria-label={`Thema voor ${weekday.toLowerCase()}`}
        placeholder="Geen thema"
        value={name}
        maxLength={40}
        onChange={(event) => setName(event.target.value)}
      />
      <button
        type="button"
        className="button small"
        disabled={!online || !changed}
        onClick={() => onSave({ emoji: emoji.trim() || null, name: name.trim() })}
      >
        Bewaar
      </button>
    </li>
  );
}
