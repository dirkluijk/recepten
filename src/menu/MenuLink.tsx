import { CalendarDays } from "lucide-react";
import { NavLink } from "react-router";
import { iconProps } from "../components/icons.ts";
import { useMenuAccess } from "./access.ts";

/** The Weekmenu link in the desktop top bar, for editors only. */
export function MenuLink() {
  if (useMenuAccess() !== "yes") return null;
  return (
    <NavLink to="/weekmenu" className="topbar-link">
      <CalendarDays {...iconProps} size={18} />
      Weekmenu
    </NavLink>
  );
}
