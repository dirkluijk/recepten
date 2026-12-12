import { KeyRound } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { authClient, deviceName, redeemInvite } from "../auth/client.ts";
import { iconProps } from "../components/icons.ts";
import { TopBar } from "../components/TopBar.tsx";
import { useOffline } from "../offline/context.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";

type Step = "start" | "busy" | "invalid" | "passkey-failed";

export function WelcomePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { online } = useOffline();
  const code = params.get("code") ?? "";
  const [step, setStep] = useState<Step>(code ? "start" : "invalid");
  const [redeemed, setRedeemed] = useState(false);

  const createPasskey = async () => {
    setStep("busy");
    if (!redeemed) {
      if (!(await redeemInvite(code))) {
        setStep("invalid");
        return;
      }
      setRedeemed(true);
    }
    const result = await authClient.passkey.addPasskey({ name: deviceName() });
    if (result.error) {
      setStep("passkey-failed");
      return;
    }
    navigate("/account", { replace: true });
  };

  return (
    <div className="page">
      <TopBar />
      <OfflineBanner />
      <main className="auth-page">
        <span className="empty-icon">
          <KeyRound {...iconProps} size={24} />
        </span>
        <h1>Welkom</h1>
        {step === "invalid" ? (
          <p role="alert">Deze uitnodiging werkt niet (meer). Vraag een nieuwe aan.</p>
        ) : (
          <>
            <p>
              Maak een passkey om recepten te kunnen bewerken. Je logt daarna in met Face ID, Touch
              ID of je telefoon.
            </p>
            {step === "passkey-failed" && (
              <p role="alert">De passkey is niet gemaakt. Probeer het nog een keer.</p>
            )}
            <button
              type="button"
              className="button primary"
              disabled={!online || step === "busy"}
              onClick={createPasskey}
            >
              Maak passkey
            </button>
          </>
        )}
      </main>
    </div>
  );
}
