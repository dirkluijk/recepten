import { LogIn } from "lucide-react";
import { useEffect, useState } from "react";
import { authClient } from "../auth/client.ts";
import { useBackClose } from "../lib/backClose.ts";
import { useSheetExit } from "../lib/motion.ts";
import { useOffline } from "../offline/context.ts";
import { iconProps } from "./icons.ts";

export function LoginSheet({
  onClose,
  onLoggedIn,
}: {
  onClose: () => void;
  onLoggedIn: () => void;
}) {
  const { online } = useOffline();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [layerRef, close] = useSheetExit(onClose);
  useBackClose(close);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const logIn = async () => {
    setBusy(true);
    setFailed(false);
    const result = await authClient.signIn.passkey();
    setBusy(false);
    if (result.error) {
      setFailed(true);
      return;
    }
    onLoggedIn();
  };

  return (
    <div className="sheet-layer" ref={layerRef}>
      <button type="button" className="sheet-backdrop" aria-label="Sluiten" onClick={close} />
      <div
        className="sheet login-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
      >
        <h2 id="login-title">Inloggen</h2>
        <p>Alleen nodig om te bewerken.</p>
        {!online && <p role="status">Je bent offline. Inloggen kan weer zodra je online bent.</p>}
        {failed && <p role="alert">Inloggen lukt niet. Probeer het opnieuw.</p>}
        <button type="button" className="button primary" disabled={!online || busy} onClick={logIn}>
          <LogIn {...iconProps} size={18} />
          Log in
        </button>
      </div>
    </div>
  );
}
