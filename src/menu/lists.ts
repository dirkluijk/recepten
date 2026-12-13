// Turns pasted text (for example a list from a notes app) into items for Inspiratie and Vriezer.

/** Shown with a group set aside for one person, like the emoji of a day theme. */
export const setAsideEmoji = "💛";

/** The people freezer items are set aside for, each a group of its own, in order of appearance. */
export function setAsideNames(items: { forWhom: string | null }[]): string[] {
  return [...new Set(items.flatMap((item) => (item.forWhom ? [item.forWhom] : [])))];
}

const bullet = /^(?:[-*•·☐☑✓✔]|\[[ xX]?\]|\d{1,3}[.)](?=\s))\s*/;

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(bullet, "").trim())
    .filter((line) => line.length > 0);
}

function hostname(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

export function parseIdeaLines(text: string): { text: string; url: string | null }[] {
  return lines(text).map((line) => {
    const url = /https?:\/\/\S+/.exec(line)?.[0] ?? null;
    if (!url) return { text: line, url: null };
    const rest = line.replace(url, "").replace(/\s+/g, " ").trim();
    const host = hostname(url);
    // Not a link after all ("http://["): keep the line as text.
    if (!host) return { text: line, url: null };
    return { text: rest || host, url };
  });
}

export interface FreezerLine {
  name: string;
  count: number | null;
  unit: string | null;
}

export function parseFreezerLines(text: string): FreezerLine[] {
  return lines(text).map((line) => {
    const item = freezerLine(line);
    return { ...item, name: capitalise(item.name) };
  });
}

function freezerLine(line: string): FreezerLine {
  // "2x pompoensoep", "3 pizza's"
  const front = /^(\d{1,3})\s*x?\s+(.+)$/i.exec(line);
  if (front?.[1] && front[2] && Number(front[1]) > 0) {
    return { name: front[2], count: Number(front[1]), unit: null };
  }
  // "boontjes 2 zakken", "Kippensoep 2"
  const back = /^(.+?)\s+(\d{1,3})(?:\s+(\S+))?$/.exec(line);
  if (back?.[1] && back[2] && Number(back[2]) > 0) {
    return { name: back[1], count: Number(back[2]), unit: back[3] ?? null };
  }
  return { name: line, count: null, unit: null };
}
