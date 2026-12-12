import { NavLink } from "react-router";

/** Week, Inspiratie and Vriezer under the Weekmenu title. */
export function MenuTabs() {
  return (
    <nav className="menu-tabs" aria-label="Weekmenu">
      <NavLink to="/weekmenu" end>
        Week
      </NavLink>
      <NavLink to="/weekmenu/inspiratie">Inspiratie</NavLink>
      <NavLink to="/weekmenu/vriezer">Vriezer</NavLink>
    </nav>
  );
}
