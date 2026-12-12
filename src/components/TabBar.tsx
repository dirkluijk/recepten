import { BookOpen, Search } from "lucide-react";
import { NavLink, useNavigate } from "react-router";
import { iconProps } from "./icons.ts";

export function TabBar() {
  const navigate = useNavigate();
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
    </nav>
  );
}
