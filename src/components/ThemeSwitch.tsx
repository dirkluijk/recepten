import { useState } from "react";
import { useEditor } from "../auth/editor.tsx";
import { readStartPage, type StartPage, saveStartPage } from "../lib/startPage.ts";
import { readTheme, saveTheme, type ThemeChoice } from "../lib/theme.ts";

const choices: { value: ThemeChoice; name: string }[] = [
  { value: "light", name: "Licht" },
  { value: "dark", name: "Donker" },
  { value: "system", name: "Systeem" },
];

const starts: { value: StartPage; name: string }[] = [
  { value: "menu", name: "Weekmenu" },
  { value: "book", name: "Receptenboek" },
];

/** Light, dark or follow the device, and for editors where the app opens; both on this device. */
export function ThemeSwitch() {
  const [choice, setChoice] = useState(readTheme);
  const [start, setStart] = useState(readStartPage);
  const { status } = useEditor();

  return (
    <section className="theme-switch" aria-labelledby="theme-switch">
      <h2 id="theme-switch">Weergave</h2>
      <div className="setting-row">
        <span className="setting-label" id="theme-choice">
          Thema
        </span>
        <fieldset className="segmented" aria-labelledby="theme-choice">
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
      </div>
      {status === "editor" && (
        <div className="setting-row">
          <span className="setting-label" id="start-choice">
            Openen op
          </span>
          <fieldset className="segmented" aria-labelledby="start-choice">
            {starts.map((option) => (
              <button
                key={option.value}
                type="button"
                className="segment"
                aria-pressed={start === option.value}
                onClick={() => {
                  saveStartPage(option.value);
                  setStart(option.value);
                }}
              >
                {option.name}
              </button>
            ))}
          </fieldset>
        </div>
      )}
    </section>
  );
}
