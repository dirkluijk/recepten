import { useEffect, useId, useState } from "react";
import type { PicnicStatus } from "../../shared/types.ts";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { MenuError } from "../menu/api.ts";
import { PicnicChoices } from "../menu/PicnicChoices.tsx";
import { PicnicHistory } from "../menu/PicnicHistory.tsx";

/** "31 december om 20:05", in Dutch time. */
const when = (iso: string) => {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat("nl-NL", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Amsterdam",
  }).format(date);
  const time = new Intl.DateTimeFormat("nl-NL", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  }).format(date);
  return `${day} om ${time}`;
};

const isStatus = (value: unknown): value is PicnicStatus =>
  typeof value === "object" && value !== null && "state" in value && "enabled" in value;

async function picnic(method: string, path: string, body?: unknown): Promise<PicnicStatus> {
  const response = await fetch(`/api/menu/picnic${path}`, {
    method,
    headers: { "content-type": "application/json", accept: "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const error = (data as { error?: string } | null)?.error;
    throw new MenuError(error ?? "Picnic doet het nu niet. Probeer het later nog eens.");
  }
  if (!isStatus(data)) throw new MenuError("Picnic doet het nu niet. Probeer het later nog eens.");
  return data;
}

/**
 * Picnic in Mijn › Boodschappen (TASK-95): the household links its one Picnic account here. The
 * password goes to the server once and is not kept; the server keeps only Picnic's key.
 */
export function ManagePicnic({ online }: { online: boolean }) {
  const [status, setStatus] = useState<PicnicStatus | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const id = useId();

  useEffect(() => {
    let active = true;
    picnic("GET", "")
      .then(async (loaded) => {
        if (!active) return;
        setStatus(loaded);
        // A link can run out at Picnic's side; check it when the page opens.
        if (loaded.enabled && loaded.state === "linked") {
          const checked = await picnic("POST", "/check").catch(() => null);
          if (active && checked) setStatus(checked);
        }
      })
      .catch(() => active && setStatus(null));
    return () => {
      active = false;
    };
  }, []);

  const act = async (action: () => Promise<PicnicStatus>) => {
    setBusy(true);
    setError(null);
    try {
      setStatus(await action());
      setPassword("");
      setCode("");
    } catch (failure) {
      setPassword("");
      setError(failure instanceof Error ? failure.message : "Dat lukt nu niet.");
      // The server may have dropped a waiting login; show what it knows now.
      const now = await picnic("GET", "").catch(() => null);
      if (now) setStatus(now);
    } finally {
      setBusy(false);
    }
  };

  if (!status) return null;
  const disabled = busy || !online;

  return (
    <section className="manage-shopping manage-picnic" aria-labelledby={`${id}-picnic`}>
      <h2 id={`${id}-picnic`}>Picnic</h2>
      {!status.enabled ? (
        <p className="hint">Picnic staat nu uit.</p>
      ) : status.state === "linked" ? (
        <>
          <p className="picnic-account">
            <strong>{status.email}</strong>
          </p>
          {status.linkedBy && status.linkedAt && (
            <p className="hint">
              Gekoppeld door {status.linkedBy} op {when(status.linkedAt)}.
            </p>
          )}
          <button
            type="button"
            className="button small"
            disabled={disabled}
            onClick={() => setConfirming(true)}
          >
            Ontkoppel
          </button>
          <PicnicHistory online={online} />
          <PicnicChoices online={online} />
          {confirming && (
            <ConfirmDialog
              title="Picnic ontkoppelen?"
              body="De lijst werkt gewoon door. Koppelen kan later weer."
              confirm="Ontkoppel"
              danger
              onCancel={() => setConfirming(false)}
              onConfirm={() => {
                setConfirming(false);
                void act(() => picnic("DELETE", ""));
              }}
            />
          )}
        </>
      ) : status.state === "code" ? (
        <form
          className="picnic-form"
          onSubmit={(event) => {
            event.preventDefault();
            void act(() => picnic("POST", "/code", { code: code.trim() }));
          }}
        >
          <p className="hint">Picnic stuurde een sms met een code.</p>
          <label className="field">
            <span>Code uit de sms</span>
            <input
              className="input"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))}
            />
          </label>
          <button type="submit" className="button" disabled={disabled || code.length < 4}>
            Bevestig
          </button>
        </form>
      ) : (
        <form
          className="picnic-form"
          onSubmit={(event) => {
            event.preventDefault();
            void act(() => picnic("POST", "/login", { email: email.trim(), password }));
          }}
        >
          <p className="hint">
            {status.state === "expired"
              ? "De koppeling is verlopen. Log opnieuw in met het Picnic-account van het huis."
              : "Nog niet gekoppeld. Log in met het Picnic-account van het huis; dat geldt dan voor iedereen hier."}
          </p>
          <label className="field">
            <span>E-mailadres van Picnic</span>
            <input
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Wachtwoord van Picnic</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button
            type="submit"
            className="button"
            disabled={disabled || !email.trim() || !password}
          >
            Koppel Picnic
          </button>
        </form>
      )}
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
