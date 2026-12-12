/** Where you are in a recipe while cooking. Kept for 12 hours, so a reload or a locked phone keeps it. */
export interface CookProgress {
  /** null while setting out the ingredients, otherwise the index of the current step. */
  step: number | null;
  ticked: string[];
}

const maxAge = 12 * 60 * 60 * 1000;
const key = (slug: string) => `recepten:koken:${slug}`;

export function loadProgress(slug: string, now = Date.now()): CookProgress {
  try {
    const raw = localStorage.getItem(key(slug));
    if (raw) {
      const saved = JSON.parse(raw) as CookProgress & { savedAt: number };
      if (now - saved.savedAt < maxAge) {
        return { step: saved.step, ticked: saved.ticked };
      }
    }
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  return { step: null, ticked: [] };
}

export function saveProgress(slug: string, progress: CookProgress, now = Date.now()) {
  try {
    localStorage.setItem(key(slug), JSON.stringify({ ...progress, savedAt: now }));
  } catch {
    // Private mode or full storage: cooking still works, it just will not survive a reload.
  }
}

export function clearProgress(slug: string) {
  try {
    localStorage.removeItem(key(slug));
  } catch {
    // Nothing to clean up.
  }
}
