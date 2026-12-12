import type { ReactNode } from "react";
import { Link } from "react-router";

export function TopBar({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <header className={className ? `topbar ${className}` : "topbar"}>
      <Link to="/" className="logo">
        Receptenboek
      </Link>
      {children}
    </header>
  );
}
