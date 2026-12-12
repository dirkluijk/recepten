import { FileDown } from "lucide-react";
import { useState } from "react";
import { iconProps } from "../components/icons.ts";
import { useOffline } from "../offline/context.ts";

type State =
  | { step: "idle" }
  | { step: "making" }
  | { step: "ready"; file: File }
  | { step: "failed"; message: string };

function save(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Fetches a PDF from the Worker. Where the share sheet takes files (iOS, also the home screen app)
 * it opens that, so the PDF can go to Bestanden or a printer; elsewhere it downloads the file.
 */
export function DownloadPdf({
  url,
  name,
  className = "button",
}: {
  url: string;
  name: string;
  className?: string;
}) {
  const { online } = useOffline();
  const [state, setState] = useState<State>({ step: "idle" });

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file], title: name });
      setState({ step: "idle" });
    } catch (error) {
      // Safari only shares right after a tap; making the PDF can take longer than that.
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        setState({ step: "ready", file });
      } else {
        setState({ step: "idle" });
      }
    }
  };

  const download = async () => {
    setState({ step: "making" });
    try {
      const response = await fetch(url);
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "PDF maken lukt nu niet.");
      }
      const file = new File([await response.blob()], `${name}.pdf`, { type: "application/pdf" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await share(file);
      } else {
        save(file);
        setState({ step: "idle" });
      }
    } catch (error) {
      setState({
        step: "failed",
        message: error instanceof Error ? error.message : "PDF maken lukt nu niet.",
      });
    }
  };

  if (state.step === "ready") {
    return (
      <button type="button" className={className} onClick={() => share(state.file)}>
        <FileDown {...iconProps} size={18} />
        Bewaar of deel de PDF
      </button>
    );
  }

  return (
    <span className="pdf-download">
      <button
        type="button"
        className={className}
        disabled={!online || state.step === "making"}
        aria-busy={state.step === "making" || undefined}
        onClick={download}
      >
        <FileDown {...iconProps} size={18} />
        {state.step === "making" ? "PDF maken…" : "Download PDF"}
      </button>
      {!online && <small>PDF maken kan alleen online.</small>}
      {state.step === "failed" && <small role="alert">{state.message}</small>}
    </span>
  );
}
