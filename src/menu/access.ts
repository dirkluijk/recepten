import { useEditor } from "../auth/editor.tsx";
import { readMenuBefore } from "./api.ts";

/**
 * The week menu is for editors. Offline the session cannot be checked, so a device that read the
 * menu as an editor before may try: the service worker answers from its cache, and online the API
 * answers 401 when the session is gone, which forgets the menu on this device. Logging out clears
 * the cache too.
 */
export function useMenuAccess(): "unknown" | "yes" | "no" {
  const { status } = useEditor();
  if (status === "editor") return "yes";
  if (status === "anonymous" && readMenuBefore()) return "yes";
  return status === "unknown" ? "unknown" : "no";
}
