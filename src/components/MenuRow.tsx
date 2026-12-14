import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { iconProps } from "./icons.ts";

/** A titled group of rows on Mijn, in the style of a settings list. */
export function MenuGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = `menu-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section className="menu-group" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul>{children}</ul>
    </section>
  );
}

/** One row that leads to a page: icon, title, a short line under it and a chevron. */
export function MenuRow({
  to,
  icon: Icon,
  title,
  sub,
}: {
  to: string;
  icon: LucideIcon;
  title: ReactNode;
  sub: string;
}) {
  return (
    <li>
      <Link to={to} className="menu-row">
        <Icon {...iconProps} size={22} />
        <span className="menu-row-text">
          <span className="menu-row-title">{title}</span>{" "}
          <span className="menu-row-sub">{sub}</span>
        </span>
        <ChevronRight {...iconProps} size={18} />
      </Link>
    </li>
  );
}
