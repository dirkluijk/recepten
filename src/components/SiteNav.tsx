import { BookOpen, CalendarDays } from "lucide-react";
import { Link, useLocation } from "react-router";
import { useMenuAccess } from "../menu/access.ts";
import { OfflineIndicator } from "../offline/OfflineStatus.tsx";
import { UserButton } from "./AccountLink.tsx";
import { NewRecipeButton } from "./EditButtons.tsx";
import { iconProps } from "./icons.ts";

/** Which tab a path belongs to: the week menu and its lists, or the recipe book. */
export function navSection(pathname: string): "menu" | "book" | null {
  if (pathname === "/weekmenu" || pathname.startsWith("/weekmenu/")) return "menu";
  if (pathname === "/" || pathname.startsWith("/recept/") || pathname === "/boek") return "book";
  return null;
}

/**
 * The navigation bar on tablets and desktops, where the tab bar is hidden: the wordmark, the two
 * places to go, and on the right a new recipe and the editor's initial.
 */
export function SiteNav() {
  const { pathname } = useLocation();
  const section = navSection(pathname);
  const editor = useMenuAccess() === "yes";
  return (
    <nav className="sitenav" aria-label="Hoofdmenu">
      <Link to="/" className="wordmark">
        Ons receptenboek <span aria-hidden="true">♡</span>
      </Link>
      {editor && (
        <span className="sitenav-tabs">
          <Link
            to="/"
            className="sitenav-tab"
            aria-current={section === "book" ? "page" : undefined}
          >
            <BookOpen {...iconProps} size={17} />
            Receptenboek
          </Link>
          <Link
            to="/weekmenu"
            className="sitenav-tab"
            aria-current={section === "menu" ? "page" : undefined}
          >
            <CalendarDays {...iconProps} size={17} />
            Weekmenu
          </Link>
        </span>
      )}
      <span className="sitenav-end">
        <OfflineIndicator />
        <NewRecipeButton />
        <UserButton />
      </span>
    </nav>
  );
}
