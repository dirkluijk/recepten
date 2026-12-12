import { Search } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { iconProps } from "./icons.ts";

export function SearchField({
  value,
  onChange,
  onSubmit,
  inputRef,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  children?: ReactNode;
}) {
  return (
    <form
      className="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
    >
      <Search {...iconProps} size={18} />
      <input
        ref={inputRef}
        type="search"
        aria-label="Zoek op recept of ingrediënt"
        placeholder="Recept of ingrediënt"
        enterKeyHint="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {children}
    </form>
  );
}
