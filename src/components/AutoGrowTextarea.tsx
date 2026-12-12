import { type ComponentProps, useLayoutEffect, useRef } from "react";

const fieldSizing = () =>
  typeof CSS !== "undefined" &&
  typeof CSS.supports === "function" &&
  CSS.supports("field-sizing", "content");

/**
 * A textarea that grows with its text and never scrolls. CSS field-sizing does it where it is
 * supported; elsewhere (iOS Safari) the height follows scrollHeight after every change.
 */
export function AutoGrowTextarea({ className, value, ...props }: ComponentProps<"textarea">) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the height follows the value
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field || fieldSizing()) return;
    field.style.height = "auto";
    const border = field.offsetHeight - field.clientHeight;
    field.style.height = `${field.scrollHeight + border}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      className={className ? `${className} auto-grow` : "auto-grow"}
      value={value}
      {...props}
    />
  );
}
