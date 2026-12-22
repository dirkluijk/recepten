import { ChevronLeft, KeyRound, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { authClient, deletePasskey, deviceName } from "../auth/client.ts";
import { BackLink } from "../components/BackLink.tsx";
import { iconProps } from "../components/icons.ts";
import { TabBar } from "../components/TabBar.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { forgetMenu } from "../menu/api.ts";
import { useOffline } from "../offline/context.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";
import { forgetReminder } from "../push/device.ts";

const dateFormat = new Intl.DateTimeFormat("nl-NL", { dateStyle: "long" });

export function AccountPage() {
  const session = authClient.useSession();
  const passkeys = authClient.useListPasskeys();
  const navigate = useNavigate();
  const { online } = useOffline();
  const [message, setMessage] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const hasSession = Boolean(session.data);

  // The shared session state can be stale right after an invite or a login elsewhere, so ask
  // the server once before sending the visitor to the login page.
  useEffect(() => {
    if (session.isPending || hasSession) return;
    let active = true;
    void authClient.getSession().then(({ data }) => {
      if (!active) return;
      if (data) {
        authClient.$store.notify("$sessionSignal");
      } else {
        setChecked(true);
      }
    });
    return () => {
      active = false;
    };
  }, [session.isPending, hasSession]);

  if (session.isPending || (!session.data && !checked)) {
    return (
      <div className="page">
        <TopBar />
        <p className="auth-page">Laden…</p>
        <TabBar />
      </div>
    );
  }
  if (!session.data) {
    return <Navigate to="/inloggen" replace />;
  }

  const list = passkeys.data ?? [];

  const addPasskey = async () => {
    setMessage(null);
    let result = await authClient.passkey.addPasskey({ name: deviceName() });
    if (result.error && "code" in result.error && result.error.code === "SESSION_NOT_FRESH") {
      // Older sessions confirm with an existing passkey first, then try again.
      setMessage("Bevestig eerst met je huidige passkey.");
      const confirmed = await authClient.signIn.passkey();
      if (confirmed.error) {
        setMessage("Bevestigen lukt niet. Probeer het opnieuw.");
        return;
      }
      result = await authClient.passkey.addPasskey({ name: deviceName() });
    }
    setMessage(result.error ? "De passkey is niet toegevoegd." : "Passkey toegevoegd.");
  };

  const removePasskey = async (id: string) => {
    setMessage(null);
    const result = await deletePasskey(id);
    setMessage(
      result === "deleted"
        ? "Passkey verwijderd."
        : result === "last"
          ? "Je laatste passkey kun je niet verwijderen."
          : "Verwijderen lukt niet.",
    );
  };

  const logOut = async () => {
    forgetMenu();
    await forgetReminder();
    await authClient.signOut();
    navigate("/", { replace: true });
  };

  return (
    <div className="page">
      <TopBar />
      <OfflineBanner />
      <main className="auth-page account">
        <BackLink to="/beheer" className="back-link" label="Terug naar Mijn">
          <ChevronLeft {...iconProps} size={18} />
          Mijn
        </BackLink>
        <h1>Account</h1>
        <p>Ingelogd als {session.data.user.email}.</p>

        <NameForm current={session.data.user.name} online={online} />

        <section aria-labelledby="passkeys-title">
          <h2 id="passkeys-title">Passkeys</h2>
          <p className="hint">
            Voeg een tweede passkey toe voor een ander apparaat of als reserve. Zonder passkey kun
            je niet meer inloggen.
          </p>
          <ul className="passkeys">
            {list.map((passkey) => (
              <li key={passkey.id}>
                <KeyRound {...iconProps} size={18} />
                <span>
                  {passkey.name ?? "Passkey"}
                  <small> sinds {dateFormat.format(new Date(passkey.createdAt))}</small>
                </span>
                <button
                  type="button"
                  className="link-button"
                  disabled={!online || list.length < 2}
                  title={list.length < 2 ? "Voeg eerst een tweede passkey toe." : undefined}
                  onClick={() => removePasskey(passkey.id)}
                >
                  Verwijder
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="button" disabled={!online} onClick={addPasskey}>
            <Plus {...iconProps} size={18} />
            Passkey toevoegen
          </button>
          {message && <p role="status">{message}</p>}
        </section>

        <button type="button" className="link-button" disabled={!online} onClick={logOut}>
          Log uit
        </button>
      </main>
      <TabBar />
    </div>
  );
}

/** The name the week menu shows for this editor ("Dirk weg"). */
function NameForm({ current, online }: { current: string; online: boolean }) {
  const [name, setName] = useState(current);
  const [status, setStatus] = useState<string | null>(null);
  const save = async () => {
    const result = await authClient.updateUser({ name: name.trim() });
    setStatus(result.error ? "Bewaren lukt niet." : "Naam bewaard.");
  };
  return (
    <form
      className="name-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) void save();
      }}
    >
      <label htmlFor="account-name">Je naam in het weekmenu</label>
      <div>
        <input
          id="account-name"
          className="input"
          value={name}
          maxLength={40}
          onChange={(event) => setName(event.target.value)}
        />
        <button
          type="submit"
          className="button small"
          disabled={!online || !name.trim() || name.trim() === current}
        >
          Bewaar
        </button>
      </div>
      {status && <p role="status">{status}</p>}
    </form>
  );
}
