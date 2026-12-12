import {
  Baby,
  Beef,
  Citrus,
  Cookie,
  Egg,
  Feather,
  Fish,
  Flame,
  Leaf,
  type LucideIcon,
  type LucideProps,
  Milk,
  Salad,
  Snowflake,
  Soup,
  Sprout,
  Tag,
  Timer,
  Wheat,
  WineOff,
} from "lucide-react";

/** Icons a label can use. Stored by Lucide name in labels.icon. */
export const labelIcons: Record<string, LucideIcon> = {
  leaf: Leaf,
  beef: Beef,
  sprout: Sprout,
  feather: Feather,
  timer: Timer,
  flame: Flame,
  fish: Fish,
  egg: Egg,
  wheat: Wheat,
  milk: Milk,
  cookie: Cookie,
  citrus: Citrus,
  salad: Salad,
  soup: Soup,
  snowflake: Snowflake,
  baby: Baby,
  "wine-off": WineOff,
};

export function labelIcon(name: string): LucideIcon {
  return labelIcons[name] ?? Tag;
}

export const iconProps = { strokeWidth: 1.75, "aria-hidden": true } satisfies LucideProps;
