import { RefreshCw, X } from "lucide-react";
import { useState } from "react";
import { useLocation } from "react-router";
import { iconProps } from "../components/icons.ts";
import { useOffline } from "./context.ts";
import { useUpdateHeld } from "./hold.ts";

// Reloading would throw away an unsaved recipe or the cook progress, so the prompt waits until
// those are closed. Other pages hold it only while a form has unsaved input (./hold.ts).
const editing = /^\/(nieuw|recept\/[^/]+\/(bewerken|koken))\/?$/;

/** Shows that a new version of the app is waiting; it only reloads when asked. */
export function UpdatePrompt() {
  const { update } = useOffline();
  const { pathname } = useLocation();
  const [later, setLater] = useState(false);
  const held = useUpdateHeld();

  if (!update.available || later || held || editing.test(pathname)) {
    return null;
  }
  return (
    <div className="update-toast" role="status">
      <RefreshCw {...iconProps} size={16} />
      <span>Nieuwe versie beschikbaar</span>
      <button type="button" className="update-reload" onClick={update.apply}>
        Vernieuwen
      </button>
      <button
        type="button"
        className="update-later"
        aria-label="Later"
        onClick={() => setLater(true)}
      >
        <X {...iconProps} size={16} />
      </button>
    </div>
  );
}
