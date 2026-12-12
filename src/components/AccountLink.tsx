import { ChevronRight, CircleUserRound, UserRound } from "lucide-react";
import { Link } from "react-router";
import { authClient } from "../auth/client.ts";
import { useEditor } from "../auth/editor.tsx";
import { iconProps } from "./icons.ts";

/** A row at the top of /beheer that leads to the account page. */
export function AccountRow() {
  const session = authClient.useSession();
  return (
    <Link to="/account" className="account-row">
      <CircleUserRound {...iconProps} size={24} />
      <span className="account-row-text">
        <span className="account-row-title">Account</span>{" "}
        <span className="account-row-sub">
          {session.data?.user.email ?? "Passkeys en uitloggen"}
        </span>
      </span>
      <ChevronRight {...iconProps} size={18} />
    </Link>
  );
}

/** Account button in the desktop top bar, for signed-in editors only. */
export function AccountButton() {
  const { status } = useEditor();
  if (status !== "editor") return null;
  return (
    <Link
      to="/account"
      className="round-button account-button"
      aria-label="Account"
      title="Account"
    >
      <UserRound {...iconProps} size={18} />
    </Link>
  );
}
