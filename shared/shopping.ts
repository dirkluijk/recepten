// The names a shopping line is summed and flagged by (TASK-72), shared by the worker and the app.

/** The name lines are summed by: lower case, single spaces, one kind of apostrophe. */
export function shoppingName(name: string): string {
  return name.normalize("NFC").replace(/[‘’]/g, "'").toLowerCase().replace(/\s+/g, " ").trim();
}

/** The pantry flag ignores what is between brackets: "bouillonblokje (kip)" is "bouillonblokje". */
export function pantryKey(name: string): string {
  return shoppingName(name.replace(/\([^)]*\)/g, " "));
}
