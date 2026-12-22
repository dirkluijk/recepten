import type { ReactNode } from "react";
import { Link } from "react-router";
import { useBackClick } from "../lib/back.ts";

/** A back link: to the page you came from in the app, or else to `to`. */
export function BackLink({
  to,
  className,
  label,
  children,
}: {
  to: string;
  className: string;
  label?: string;
  children: ReactNode;
}) {
  const onClick = useBackClick(to);
  return (
    <Link to={to} className={className} aria-label={label} onClick={onClick}>
      {children}
    </Link>
  );
}
