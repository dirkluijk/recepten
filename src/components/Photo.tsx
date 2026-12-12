import { CookingPot } from "lucide-react";
import { iconProps } from "./icons.ts";

/** Photo placeholder until recipes have photos (slice 6). Decorative inside a link. */
export function Photo({ decorative = false }: { decorative?: boolean }) {
  if (decorative) {
    return (
      <div className="photo" aria-hidden="true">
        <CookingPot {...iconProps} size={28} />
      </div>
    );
  }
  return (
    <div className="photo" role="img" aria-label="Geen foto">
      <CookingPot {...iconProps} size={28} />
    </div>
  );
}
