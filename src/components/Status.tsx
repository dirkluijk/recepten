import type { BookState } from "../data/book.tsx";

export function BookStatus({ state }: { state: Exclude<BookState, { status: "ready" }> }) {
  if (state.status === "loading") {
    return <p className="status">Recepten laden…</p>;
  }
  return (
    <div className="status" role="alert">
      <p>De recepten konden niet geladen worden.</p>
      <button type="button" className="button" onClick={() => window.location.reload()}>
        Opnieuw proberen
      </button>
    </div>
  );
}
