import { useEffect } from "react";
import { useBackClose } from "../lib/backClose.ts";

export function ConfirmDialog({
  title,
  body,
  confirm,
  cancel = "Annuleer",
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useBackClose(onCancel);
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onCancel();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onCancel]);

  return (
    <div className="dialog-layer">
      <button type="button" className="sheet-backdrop" aria-label={cancel} onClick={onCancel} />
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title">
        <h2 id="dialog-title">{title}</h2>
        <p>{body}</p>
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onCancel}>
            {cancel}
          </button>
          <button
            type="button"
            className={danger ? "button danger" : "button primary"}
            onClick={onConfirm}
          >
            {confirm}
          </button>
        </div>
      </div>
    </div>
  );
}
