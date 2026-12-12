import {
  Beef,
  Feather,
  Leaf,
  type LucideIcon,
  type LucideProps,
  Sprout,
  Tag,
  WineOff,
  Zap,
} from "lucide-react";

/** Icons a label can use. Stored by Lucide name in labels.icon. */
export const labelIcons: Record<string, LucideIcon> = {
  leaf: Leaf,
  beef: Beef,
  sprout: Sprout,
  feather: Feather,
  zap: Zap,
  "wine-off": WineOff,
};

export function labelIcon(name: string): LucideIcon {
  return labelIcons[name] ?? Tag;
}

export const iconProps = { strokeWidth: 1.75, "aria-hidden": true } satisfies LucideProps;
