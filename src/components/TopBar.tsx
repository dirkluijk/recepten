import type { ReactNode } from "react";
import { Link } from "react-router";
import { MenuLink } from "../menu/MenuLink.tsx";
import { OfflineIndicator } from "../offline/OfflineStatus.tsx";
import { AccountButton } from "./AccountLink.tsx";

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
    <header className={className ? `topbar ${className}` : "topbar"}>
      <Link to="/" className="wordmark">
        Ons receptenboek <span aria-hidden="true">♡</span>
      </Link>
      <div className="topbar-search">{children}</div>
      <MenuLink />
      <OfflineIndicator />
      {actions}
      <AccountButton />
    </header>
  );
}
