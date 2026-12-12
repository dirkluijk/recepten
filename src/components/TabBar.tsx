import { BookOpen, Plus, Search } from "lucide-react";
import { NavLink, useNavigate } from "react-router";
import { useEditor } from "../auth/editor.tsx";
import { useOffline } from "../offline/context.ts";
import { iconProps } from "./icons.ts";

export function TabBar() {
  const navigate = useNavigate();
  const { requestEdit } = useEditor();
  const { online } = useOffline();
  return (
    <nav className="tabbar" aria-label="Menu">
      <NavLink to="/" end>
        <BookOpen {...iconProps} size={23} />
        Recepten
      </NavLink>
      <button type="button" onClick={() => navigate("/", { state: { focusSearch: true } })}>
        <Search {...iconProps} size={23} />
        Zoeken
      </button>
      <button
        type="button"
        disabled={!online}
        title={online ? undefined : "Bewerken kan weer zodra je online bent."}
        onClick={() => requestEdit("/nieuw")}
      >
        <Plus {...iconProps} size={23} />
        Nieuw
      </button>
    </nav>
  );
}
