import { LogIn } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { authClient } from "../auth/client.ts";
import { BookMark } from "../components/BookMark.tsx";
import { iconProps } from "../components/icons.ts";
import { TopBar } from "../components/TopBar.tsx";
import { useOffline } from "../offline/context.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";

export function LoginPage() {
  const navigate = useNavigate();
  const { online } = useOffline();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const logIn = async () => {
    setBusy(true);
    setFailed(false);
    const result = await authClient.signIn.passkey();
    setBusy(false);
    if (result.error) {
      setFailed(true);
      return;
    }
    navigate("/account", { replace: true });
  };

  return (
    <div className="page">
      <TopBar />
      <OfflineBanner />
      <main className="auth-page">
        <BookMark />
        <h1>Inloggen</h1>
        <p>Alleen nodig om te bewerken.</p>
        {failed && <p role="alert">Inloggen lukt niet. Probeer het opnieuw.</p>}
        <button type="button" className="button primary" disabled={!online || busy} onClick={logIn}>
          <LogIn {...iconProps} size={18} />
          Log in
        </button>
      </main>
    </div>
  );
}
