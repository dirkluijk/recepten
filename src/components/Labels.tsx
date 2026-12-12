import type { Label, RecipeLabel } from "../../shared/types.ts";
import { iconProps, labelIcon } from "./icons.ts";

export function LabelIcon({ label, size = 15 }: { label: Label; size?: number }) {
  const Icon = labelIcon(label.icon);
  return <Icon {...iconProps} size={size} />;
}

export function RecipeLabels({ labels, all }: { labels: RecipeLabel[]; all: Label[] }) {
  if (labels.length === 0) return null;
  return (
    <ul className="labels">
      {labels.map((recipeLabel) => {
        const label = all.find((candidate) => candidate.slug === recipeLabel.slug);
        if (!label) return null;
        return (
          <li
            key={label.slug}
            className="label"
            data-label={label.slug}
            data-possible={recipeLabel.possible || undefined}
          >
            <LabelIcon label={label} />
            {label.name}
            {recipeLabel.possible && <em> mogelijk</em>}
          </li>
        );
      })}
    </ul>
  );
}
