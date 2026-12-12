let proxy: HTMLInputElement | null = null;

/**
 * iOS only opens the keyboard for a focus() call inside the tap itself. When the real input
 * appears after a navigation, focus this invisible input during the tap and move the focus on
 * once the real one is rendered: the keyboard stays open.
 */
export function holdKeyboard() {
  releaseKeyboard();
  const input = document.createElement("input");
  input.type = "text";
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  Object.assign(input.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "1px",
    height: "1px",
    padding: "0",
    border: "0",
    opacity: "0",
    fontSize: "16px",
  });
  document.body.append(input);
  input.focus({ preventScroll: true });
  proxy = input;
  const held = input;
  setTimeout(() => proxy === held && releaseKeyboard(), 2000);
}

export function releaseKeyboard() {
  proxy?.remove();
  proxy = null;
}

/** Focuses the real input and drops the proxy. */
export function focusAndRelease(input: HTMLInputElement | null) {
  input?.focus();
  releaseKeyboard();
}
