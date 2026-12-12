import type { ReactNode } from "react";
import { Icon } from "./Icon.tsx";

export function SearchField({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="search">
      <Icon name="search" />
      <input
        type="search"
        aria-label="Zoek op recept of ingrediënt"
        placeholder="Recept of ingrediënt"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {children}
    </div>
  );
}
