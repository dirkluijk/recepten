import { BookOpen, CalendarDays, Plus, Search } from "lucide-react";
import { NavLink, useMatch, useNavigate } from "react-router";
import { useEditor } from "../auth/editor.tsx";
import { holdKeyboard } from "../lib/keyboardProxy.ts";
import { useMenuAccess } from "../menu/access.ts";
import { useOffline } from "../offline/context.ts";
import { AvatarDot } from "../whatsnew/WhatsNew.tsx";
import { Initial } from "./AccountLink.tsx";
import { iconProps } from "./icons.ts";

export function TabBar() {
  const navigate = useNavigate();
  const { requestEdit, status, firstName } = useEditor();
  const { online } = useOffline();
  const menu = useMenuAccess() === "yes";
  const managing = useMatch("/beheer/*") !== null;
  const onOverview = useMatch("/") !== null;

  const search = () => {
    const field = document.querySelector<HTMLInputElement>(".search input[type='search']");
    if (onOverview && field) {
      field.focus();
      return;
    }
    holdKeyboard();
    navigate("/", { state: { focusSearch: true } });
  };
  const offlineTitle = online ? undefined : "Bewerken kan weer zodra je online bent.";
  return (
    <nav className="tabbar" aria-label="Menu">
      <NavLink to="/" end>
        <BookOpen {...iconProps} size={23} />
        Recepten
      </NavLink>
      {menu ? (
        <NavLink to="/weekmenu">
          <CalendarDays {...iconProps} size={23} />
          Weekmenu
        </NavLink>
      ) : (
        <button type="button" onClick={search}>
          <Search {...iconProps} size={23} />
          Zoeken
        </button>
      )}
      <button
        type="button"
        disabled={!online}
        title={offlineTitle}
        onClick={() => requestEdit("/nieuw")}
      >
        <Plus {...iconProps} size={23} />
        Nieuw
      </button>
      <button
        type="button"
        className={managing ? "active" : undefined}
        aria-current={managing ? "page" : undefined}
        disabled={!online}
        title={offlineTitle}
        onClick={() => requestEdit("/beheer")}
      >
        <span className="tab-icon">
          <Initial name={status === "editor" ? firstName : null} />
          {status === "editor" && <AvatarDot />}
        </span>
        Mijn
      </button>
    </nav>
  );
}
