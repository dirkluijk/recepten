import { useOffline } from "./context.ts";

const amsterdam = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "Europe/Amsterdam",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "Versie 223d956 · 13 dec 09:31", with the build time in Amsterdam. */
export function buildLabel(sha: string, builtAt: string): string {
  const parts = Object.fromEntries(
    amsterdam.formatToParts(new Date(builtAt)).map((part) => [part.type, part.value]),
  );
  const month = (parts.month ?? "").replace(".", "");
  return `Versie ${sha} · ${parts.day} ${month} ${parts.hour}:${parts.minute}`;
}

/** Which build this is, so you can see on a phone whether it has the latest version. */
export function VersionLine() {
  const { update } = useOffline();
  return (
    <p className="version-line">
      <span>{buildLabel(__APP_VERSION__, __BUILD_TIME__)}</span>
      {update.available && (
        <button type="button" className="link-button" onClick={update.apply}>
          Nieuwe versie klaar · Vernieuwen
        </button>
      )}
    </p>
  );
}
