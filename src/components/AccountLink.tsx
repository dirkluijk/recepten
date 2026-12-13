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

/** First letter of the signed-in editor's name, in a calm circle. */
export function Initial({ name }: { name: string | null }) {
  return (
    <span className="initial" aria-hidden="true">
      {name ? name.charAt(0).toUpperCase() : <UserRound {...iconProps} size={16} />}
    </span>
  );
}

/** The personal place in the desktop top bar: your initial, or Inloggen when signed out. */
export function UserButton() {
  const { status, firstName, requestEdit } = useEditor();
  if (status === "unknown") return null;
  if (status === "anonymous") {
    return (
      <button
        type="button"
        className="button small user-login"
        onClick={() => requestEdit("/beheer")}
      >
        Inloggen
      </button>
    );
  }
  return (
    <Link to="/beheer" className="user-button" aria-label="Mijn" title={firstName ?? "Mijn"}>
      <Initial name={firstName} />
    </Link>
  );
}
