import { NavLink } from "react-router";

/** Week, Inspiratie, Vriezer and Boodschappen under the Weekmenu title. */
export function MenuTabs() {
  return (
    <nav className="menu-tabs" aria-label="Weekmenu">
      <NavLink to="/weekmenu" end>
        Week
      </NavLink>
      <NavLink to="/weekmenu/inspiratie">Inspiratie</NavLink>
      <NavLink to="/weekmenu/vriezer">Vriezer</NavLink>
      <NavLink to="/weekmenu/boodschappen">Boodschappen</NavLink>
    </nav>
  );
}
