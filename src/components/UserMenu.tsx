import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { authClient } from "../auth/client.ts";
import { useEditor } from "../auth/editor.tsx";
import { readTheme, saveTheme, type ThemeChoice } from "../lib/theme.ts";
import { forgetMenu } from "../menu/api.ts";
import { useOffline } from "../offline/context.ts";
import { forgetReminder } from "../push/device.ts";
import { AvatarDot, NewsDot } from "../whatsnew/WhatsNew.tsx";
import { Initial, UserButton } from "./AccountLink.tsx";

const themes: { value: ThemeChoice; name: string }[] = [
  { value: "light", name: "Licht" },
  { value: "dark", name: "Donker" },
  { value: "system", name: "Systeem" },
];

/**
 * The initial in the navigation bar opens a small menu: who you are, Weergave on top, the way to
 * Account, Meldingen, Beheer and Wat is er nieuw, and Log uit. Escape or a click elsewhere closes
 * it, and the focus goes back to the initial.
 */
export function UserMenu() {
  const { status, firstName } = useEditor();
  const { online } = useOffline();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(readTheme);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  const close = (focus = true) => {
    setOpen(false);
    if (focus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("button, a")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        button.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (status !== "editor") return <UserButton />;

  const logOut = async () => {
    close(false);
    forgetMenu();
    await forgetReminder();
    await authClient.signOut();
    navigate("/", { replace: true });
  };

  return (
    <span className="user-menu">
      <button
        ref={button}
        type="button"
        className="user-button"
        aria-label="Mijn menu"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        title={firstName ?? "Mijn"}
        onClick={() => setOpen((value) => !value)}
      >
        <Initial name={firstName} />
        <AvatarDot />
      </button>
      {open && (
        <section ref={panel} id={id} className="user-menu-panel" aria-label="Mijn">
          <div className="user-menu-who">
            <b>{firstName ?? "Mijn"}</b>
            <Email />
          </div>
          <span className="user-menu-label" id={`${id}-theme`}>
            Weergave
          </span>
          <fieldset className="segmented" aria-labelledby={`${id}-theme`}>
            {themes.map((option) => (
              <button
                key={option.value}
                type="button"
                className="segment"
                aria-pressed={theme === option.value}
                onClick={() => {
                  saveTheme(option.value);
                  setTheme(option.value);
                }}
              >
                {option.name}
              </button>
            ))}
          </fieldset>
          <ul className="user-menu-links">
            <li>
              <Link to="/account" onClick={() => close(false)}>
                Account
              </Link>
            </li>
            <li>
              <Link to="/beheer/meldingen" onClick={() => close(false)}>
                Meldingen
              </Link>
            </li>
            <li>
              <Link to="/beheer" onClick={() => close(false)}>
                Beheer
              </Link>
            </li>
            <li>
              <Link to="/wat-is-er-nieuw" onClick={() => close(false)}>
                Wat is er nieuw
                <NewsDot />
              </Link>
            </li>
            <li>
              <button type="button" className="user-menu-out" disabled={!online} onClick={logOut}>
                Log uit
              </button>
            </li>
          </ul>
        </section>
      )}
    </span>
  );
}

/**
 * The e-mail address, read from the session only while the menu is open. Reading the session in
 * the always-mounted bar left better-auth listeners behind in tests.
 */
function Email() {
  const session = authClient.useSession();
  const email = session.data?.user.email;
  return email ? <small>{email}</small> : null;
}
