/** Public link to a recipe; `servings` adds the scaled servings that the recipe page reads. */
export function recipeUrl(origin: string, slug: string, servings: number | null = null): string {
  const url = `${origin}/recept/${encodeURIComponent(slug)}`;
  return servings === null ? url : `${url}?p=${servings}`;
}

export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, "");
}

export function whatsappUrl(title: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`;
}

/** Copies text with the Clipboard API, or with a selected textarea where that is missing. */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Falls through to the textarea, for example without clipboard permission.
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  try {
    if (!document.execCommand("copy")) {
      throw new Error("Copy failed");
    }
  } finally {
    area.remove();
  }
}
