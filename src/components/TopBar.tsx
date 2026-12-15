import type { ReactNode } from "react";
import { SiteNav } from "./SiteNav.tsx";

/** The navigation bar, and below it the page's own bar (search, actions) when it has one. */
export function TopBar({
  children,
  actions,
  className,
}: {
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <>
      <SiteNav />
      {(children || actions) && (
        <header className={className ? `topbar ${className}` : "topbar"}>
          <div className="topbar-search">{children}</div>
          {actions}
        </header>
      )}
    </>
  );
}
