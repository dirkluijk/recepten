import { CloudCheck, CloudDownload, TriangleAlert, WifiOff } from "lucide-react";
import { iconProps } from "../components/icons.ts";
import { useOffline } from "./context.ts";

/** Small status in the top bar: saving for offline, ready, offline or failed. */
export function OfflineIndicator() {
  const { state, online, progress } = useOffline();

  if (!online) {
    return (
      <span className="offline-indicator offline" role="status" title="Je bent offline.">
        <WifiOff {...iconProps} size={15} />
        Offline
      </span>
    );
  }
  if (state === "preparing") {
    return (
      <span
        className="offline-indicator"
        role="status"
        title="Recepten bewaren voor offline gebruik…"
      >
        <CloudDownload {...iconProps} size={15} />
        {progress.done} van {progress.total} offline
      </span>
    );
  }
  if (state === "ready") {
    const long = `Alle ${progress.total} recepten staan klaar voor offline gebruik.`;
    return (
      <span className="offline-indicator" role="status" title={long}>
        <CloudCheck {...iconProps} size={15} />
        Offline klaar
        <span className="visually-hidden"> {long}</span>
      </span>
    );
  }
  if (state === "failed") {
    return (
      <span
        className="offline-indicator failed"
        role="status"
        title="Offline bewaren is niet gelukt. Probeer het later opnieuw."
      >
        <TriangleAlert {...iconProps} size={15} />
        Offline bewaren mislukt
      </span>
    );
  }
  return null;
}

/** For screens that need the network, such as the editor (slice 5). */
export function OfflineBanner() {
  const { online } = useOffline();
  if (online) return null;
  return (
    <p className="offline-banner" role="status">
      <WifiOff {...iconProps} size={16} />
      Je bent offline. Lezen en koken gaat gewoon door, bewerken kan weer zodra je online bent.
    </p>
  );
}
