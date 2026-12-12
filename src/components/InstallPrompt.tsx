import { Share, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router";
import { currentOffer, dismissInstall, promptInstall, subscribeInstall } from "../lib/install.ts";
import { useOffline } from "../offline/context.ts";
import { iconProps } from "./icons.ts";

// Only on browsing screens, never while cooking, editing or signing in.
const browsing = /^\/(recept\/[^/]+)?\/?$/;

/** A quiet card that offers to put the app on the home screen. */
export function InstallPrompt() {
  const offer = useSyncExternalStore(subscribeInstall, currentOffer, () => null);
  const { pathname } = useLocation();
  const { update } = useOffline();
  const [ready, setReady] = useState(false);

  // Give the page a moment before the card slides in.
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 1500);
    return () => clearTimeout(timer);
  }, []);

  if (!offer || !ready || update.available || !browsing.test(pathname)) return null;

  return (
    <aside className="install-card" aria-label="Zet op beginscherm">
      <img src="/icons/pwa-64x64.png" alt="" width={40} height={40} />
      <div className="install-text">
        <p className="install-title">Zet op je beginscherm</p>
        {offer === "ios" ? (
          <p>
            Tik op <Share {...iconProps} size={15} aria-label="Deel" /> en kies Zet op beginscherm.
          </p>
        ) : (
          <p>Dan opent het als app, ook offline.</p>
        )}
      </div>
      {offer === "prompt" && (
        <button type="button" className="install-button" onClick={() => void promptInstall()}>
          Installeer
        </button>
      )}
      <button
        type="button"
        className="install-close"
        aria-label="Niet nu"
        onClick={() => dismissInstall()}
      >
        <X {...iconProps} size={16} />
      </button>
    </aside>
  );
}
