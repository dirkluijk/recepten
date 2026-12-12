/** What the app can offer to put itself on the home screen. */
export type InstallOffer = "prompt" | "ios" | null;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const dismissKey = "install-dismissed-until";
const viewedKey = "install-recipes-viewed";
const quietDays = 30;

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

// Chromium fires this early, often before React has rendered, so listen from module load.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isStandalone(): boolean {
  const standaloneMedia =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  return standaloneMedia || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isDismissed(now = Date.now()): boolean {
  const until = Number(localStorage.getItem(dismissKey));
  return Number.isFinite(until) && until > now;
}

export function dismissInstall(now = Date.now()) {
  localStorage.setItem(dismissKey, String(now + quietDays * 24 * 60 * 60 * 1000));
  notify();
}

/** Counts opened recipes, so the offer never shows on the very first screen. */
export function noteRecipeViewed() {
  const count = Number(localStorage.getItem(viewedKey)) || 0;
  localStorage.setItem(viewedKey, String(count + 1));
  notify();
}

function recipesViewed(): number {
  return Number(localStorage.getItem(viewedKey)) || 0;
}

export function currentOffer(): InstallOffer {
  if (isStandalone() || isDismissed() || recipesViewed() < 1) return null;
  if (deferred) return "prompt";
  if (isIos()) return "ios";
  return null;
}

/** Shows the browser's own install dialog; resolves to true when the app was installed. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  notify();
  return outcome === "accepted";
}
