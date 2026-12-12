import { countryFlag, countryName } from "../lib/country.ts";

export function Country({ code }: { code: string }) {
  return (
    <span className="country">
      <span className="flag" aria-hidden="true">
        {countryFlag(code)}
      </span>
      {countryName(code)}
    </span>
  );
}
