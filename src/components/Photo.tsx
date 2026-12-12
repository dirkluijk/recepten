import { CookingPot } from "lucide-react";
import { photoUrl } from "../offline/caches.ts";
import { iconProps } from "./icons.ts";

export const isAiSource = (source: string | null) => Boolean(source?.startsWith("@cf/"));

/**
 * The recipe photo, or a calm linen block with a pot when there is none. Decorative inside a
 * link (the link has the title). AI images get a small label, so they never pass for real photos.
 */
export function Photo({
  photoKey = null,
  source = null,
  alt = "",
  decorative = false,
  eager = false,
}: {
  photoKey?: string | null;
  source?: string | null;
  alt?: string;
  decorative?: boolean;
  eager?: boolean;
}) {
  if (photoKey) {
    return (
      <div className="photo has-photo" {...(decorative ? { "aria-hidden": true } : {})}>
        <img
          src={photoUrl(photoKey)}
          alt={decorative ? "" : alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
        />
        {isAiSource(source) && <span className="ai-badge">AI-beeld</span>}
      </div>
    );
  }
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
