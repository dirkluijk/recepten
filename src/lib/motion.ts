import { useCallback, useRef } from "react";

export const motion = {
  duration: 240,
  durationOut: 200,
  easeOut: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  easeIn: "cubic-bezier(0.4, 0, 1, 1)",
};

export function prefersReducedMotion(): boolean {
  return (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function canAnimate(element: Element | null | undefined): element is HTMLElement {
  return (
    element instanceof HTMLElement &&
    typeof element.animate === "function" &&
    !prefersReducedMotion()
  );
}

/**
 * Slides a sheet down and fades its backdrop before the caller unmounts it. The ref goes on the
 * layer that holds `.sheet-backdrop` and the sheet itself.
 */
export function useSheetExit(onClose: () => void) {
  const layerRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  const close = useCallback(() => {
    if (closing.current) return;
    const layer = layerRef.current;
    const sheet = layer?.querySelector(".sheet, .cook-sheet");
    const backdrop = layer?.querySelector(".sheet-backdrop");
    if (!canAnimate(sheet)) {
      onClose();
      return;
    }
    closing.current = true;
    const options = {
      duration: motion.durationOut,
      easing: motion.easeIn,
      fill: "forwards" as const,
    };
    const animations = [sheet.animate([{ translate: "0 0" }, { translate: "0 100%" }], options)];
    if (canAnimate(backdrop)) {
      animations.push(backdrop.animate([{ opacity: 1 }, { opacity: 0 }], options));
    }
    Promise.all(animations.map((animation) => animation.finished))
      .catch(() => undefined)
      .then(() => {
        closing.current = false;
        onClose();
      });
  }, [onClose]);

  return [layerRef, close] as const;
}

/** Slides content in from the side it comes from, for steps that replace each other. */
export function slideIn(element: Element | null, direction: "forward" | "back") {
  if (!canAnimate(element)) return;
  const offset = direction === "forward" ? "32px" : "-32px";
  element.animate(
    [
      { opacity: 0, translate: `${offset} 0` },
      { opacity: 1, translate: "0 0" },
    ],
    { duration: motion.duration, easing: motion.easeOut },
  );
}
