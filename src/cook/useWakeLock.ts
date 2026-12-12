import { useEffect, useState } from "react";

/**
 * Keeps the screen on while `enabled`. Asks again when the page becomes visible, because the
 * browser drops the lock when you switch apps. Returns whether the lock is held; without
 * support it stays false and the indicator is hidden.
 */
export function useWakeLock(enabled: boolean): boolean {
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;

    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (!active) {
          await lock.release();
          return;
        }
        setHeld(true);
        lock.addEventListener("release", () => setHeld(false), { once: true });
      } catch {
        setHeld(false);
      }
    };

    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", request);
      void lock?.release().catch(() => {});
      setHeld(false);
    };
  }, [enabled]);

  return held;
}
