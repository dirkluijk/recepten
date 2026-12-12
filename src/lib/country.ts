const names = new Intl.DisplayNames(["nl"], { type: "region" });

export function countryName(code: string): string {
  return names.of(code.toUpperCase()) ?? code;
}

/** Emoji flag from the two regional indicator symbols of an ISO 3166 alpha-2 code. */
export function countryFlag(code: string): string {
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65),
  );
}
