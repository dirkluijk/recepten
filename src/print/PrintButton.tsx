import { type ReactNode, useEffect, useState } from "react";
import { useBackClose } from "../lib/backClose.ts";
import { DownloadPdf } from "./DownloadPdf.tsx";

// iOS 27 ignores window.print() in a web app opened from the home screen (WebKit bug 327504): no
// print sheet and no beforeprint. Safari itself still prints, so the app offers to open it there.
const startTimeoutMs = 1500;

const inIosHomeScreenApp = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** A print button that explains what to do when the device does not start printing. */
export function PrintButton({
  onPrint,
  className = "button",
  pdf,
  children,
}: {
  onPrint: () => void;
  className?: string;
  /** Offered as the other way out when printing does not start. */
  pdf?: { url: string; name: string };
  children: ReactNode;
}) {
  const [blocked, setBlocked] = useState(false);

  const print = () => {
    let started = false;
    const start = () => {
      started = true;
    };
    window.addEventListener("beforeprint", start, { once: true });
    onPrint();
    if (started || !inIosHomeScreenApp()) {
      window.removeEventListener("beforeprint", start);
      return;
    }
    window.setTimeout(() => {
      window.removeEventListener("beforeprint", start);
      if (!started) setBlocked(true);
    }, startTimeoutMs);
  };

  return (
    <>
      <button type="button" className={className} onClick={print}>
        {children}
      </button>
      {blocked && <PrintBlocked pdf={pdf} onClose={() => setBlocked(false)} />}
    </>
  );
}

function PrintBlocked({
  pdf,
  onClose,
}: {
  pdf: { url: string; name: string } | undefined;
  onClose: () => void;
}) {
  useBackClose(onClose);
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  return (
    <div className="dialog-layer">
      <button
        type="button"
        className="sheet-backdrop"
        aria-label="Sluit melding"
        onClick={onClose}
      />
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="print-blocked">
        <h2 id="print-blocked">Afdrukken lukt hier niet</h2>
        <p>
          Vanuit de app op je beginscherm kan iOS op dit moment niet afdrukken. Open deze pagina in
          Safari en kies daar Afdrukken
          {pdf ? ", of bewaar een PDF en druk die af." : "."}
        </p>
        {pdf && <DownloadPdf url={pdf.url} name={pdf.name} />}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onClose}>
            Sluiten
          </button>
          <a className="button primary" href={`x-safari-${window.location.href}`}>
            Open in Safari
          </a>
        </div>
      </div>
    </div>
  );
}
