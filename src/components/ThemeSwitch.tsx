import { useState } from "react";
import { readTheme, saveTheme, type ThemeChoice } from "../lib/theme.ts";

const choices: { value: ThemeChoice; name: string }[] = [
  { value: "light", name: "Licht" },
  { value: "dark", name: "Donker" },
  { value: "system", name: "Systeem" },
];

/** Light, dark or follow the device; remembered on this device. */
export function ThemeSwitch() {
  const [choice, setChoice] = useState(readTheme);

  return (
    <section className="theme-switch" aria-labelledby="theme-switch">
      <h2 id="theme-switch">Weergave</h2>
      <fieldset className="segmented">
        <legend className="visually-hidden">Weergave</legend>
        {choices.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segment"
            aria-pressed={choice === option.value}
            onClick={() => {
              saveTheme(option.value);
              setChoice(option.value);
            }}
          >
            {option.name}
          </button>
        ))}
      </fieldset>
    </section>
  );
}
