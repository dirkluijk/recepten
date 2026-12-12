import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { iconProps } from "../components/icons.ts";
import { motion, prefersReducedMotion } from "../lib/motion.ts";
import { useOffline } from "./context.ts";

/**
 * A quiet "Offline" pill, only while the device has no network. It fades in, and fades out
 * again when the network comes back.
 */
export function OfflineIndicator() {
  const { online } = useOffline();
  const [shown, setShown] = useState(!online);

  useEffect(() => {
    if (!online) {
      setShown(true);
      return;
    }
    const hide = setTimeout(() => setShown(false), prefersReducedMotion() ? 0 : motion.durationOut);
    return () => clearTimeout(hide);
  }, [online]);

  if (!shown) return null;
  return (
    <span
      className={online ? "offline-indicator offline leaving" : "offline-indicator offline"}
      role="status"
      title="Je bent offline. Lezen en koken gaat gewoon door."
    >
      <WifiOff {...iconProps} size={15} />
      Offline
    </span>
  );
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
