import type { Label, RecipeLabel } from "../../shared/types.ts";
import { Icon, isIconName } from "./Icon.tsx";

export function LabelIcon({ label }: { label: Label }) {
  return isIconName(label.icon) ? <Icon name={label.icon} /> : null;
}

export function RecipeLabels({ labels, all }: { labels: RecipeLabel[]; all: Label[] }) {
  return (
    <ul className="labels">
      {labels.map((recipeLabel) => {
        const label = all.find((candidate) => candidate.slug === recipeLabel.slug);
        if (!label) return null;
        return (
          <li key={label.slug} className={recipeLabel.possible ? "label possible" : "label"}>
            <LabelIcon label={label} />
            {label.name}
            {recipeLabel.possible && <em> mogelijk</em>}
          </li>
        );
      })}
    </ul>
  );
}
