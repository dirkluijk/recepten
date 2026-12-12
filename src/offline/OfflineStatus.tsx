import { Icon } from "../components/Icon.tsx";
import { useOffline } from "./context.ts";

export function OfflineBanner() {
  const { online } = useOffline();
  if (online) return null;
  return (
    <p className="offline-banner" role="status">
      Je bent offline. Je ziet de bewaarde recepten; bewerken kan pas weer met internet.
    </p>
  );
}

export function OfflineReady({ count }: { count: number }) {
  const { state } = useOffline();
  if (state === "ready") {
    return (
      <p className="offline-ready">
        <Icon name="check" />
        Alle {count} recepten staan klaar voor offline gebruik
      </p>
    );
  }
  if (state === "preparing") {
    return <p className="offline-ready">Recepten bewaren voor offline gebruik…</p>;
  }
  if (state === "failed") {
    return (
      <p className="offline-ready">Offline bewaren is niet gelukt. Probeer het later opnieuw.</p>
    );
  }
  return null;
}
