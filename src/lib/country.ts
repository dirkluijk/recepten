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

// Codes that Intl knows but that are not countries.
const notCountries = new Set([
  "EU",
  "EZ",
  "UN",
  "QO",
  "XA",
  "XB",
  "ZZ",
  "AC",
  "CP",
  "DG",
  "EA",
  "IC",
  "TA",
]);

let countries: string[] | null = null;

/** All countries Intl can name in Dutch, sorted by that name. */
export function allCountries(): string[] {
  if (!countries) {
    const codes: string[] = [];
    for (let a = 65; a <= 90; a++) {
      for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        if (!notCountries.has(code) && names.of(code) !== code) codes.push(code);
      }
    }
    countries = codes.sort((x, y) => countryName(x).localeCompare(countryName(y), "nl"));
  }
  return countries;
}
