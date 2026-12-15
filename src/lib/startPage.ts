import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { useEditor } from "../auth/editor.tsx";

export type StartPage = "menu" | "book";

export const startPageKey = "recepten.start";

/** Where the app opens; remembered on this device, like the theme. Editors start on the menu. */
export function readStartPage(): StartPage {
  try {
    return localStorage.getItem(startPageKey) === "book" ? "book" : "menu";
  } catch {
    return "menu";
  }
}

export function saveStartPage(page: StartPage) {
  try {
    localStorage.setItem(startPageKey, page);
  } catch {
    // Without storage the app keeps opening on the menu.
  }
}

/** Only a bare start of the app counts: "/" without a query or hash, as the page first loaded. */
export function isBareStart(location: { pathname: string; search: string; hash: string }) {
  return location.pathname === "/" && location.search === "" && location.hash === "";
}

/**
 * Opens the week menu instead of the recipe book when the app starts on "/" and the editor chose
 * the menu. Shared links (a recipe, a chapter, a search) open as they are, and a tap on Recepten
 * later in the session stays on the book. The redirect replaces "/", so Back leaves the app
 * instead of bouncing between the two.
 */
export function useStartPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { status } = useEditor();
  const start = useRef<{ bare: boolean; done: boolean }>({
    bare: isBareStart(location),
    done: false,
  });

  useEffect(() => {
    if (start.current.done || status === "unknown") return;
    start.current.done = true;
    if (
      status === "editor" &&
      start.current.bare &&
      isBareStart(location) &&
      readStartPage() === "menu"
    ) {
      navigate("/weekmenu", { replace: true });
    }
  }, [status, location, navigate]);
}
