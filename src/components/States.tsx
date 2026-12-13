import { RefreshCw, SearchX, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { iconProps } from "./icons.ts";

export function EmptyState({
  icon = <SearchX {...iconProps} size={24} />,
  title,
  body,
  action,
  headingLevel = 2,
}: {
  icon?: ReactNode;
  headingLevel?: 1 | 2;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      {headingLevel === 1 ? <h1>{title}</h1> : <h2>{title}</h2>}
      <p>{body}</p>
      {action}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="error-banner" role="alert">
      <TriangleAlert {...iconProps} size={18} />
      <span>{message}</span>
      <button type="button" onClick={onRetry}>
        <RefreshCw {...iconProps} size={15} />
        Opnieuw
      </button>
    </div>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="skeleton" role="status" aria-busy="true" aria-label="Recepten laden">
      <span className="skeleton-line wide" />
      <div className="grid">
        {Array.from({ length: 6 }, (_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <span key={index} className="skeleton-card" />
        ))}
      </div>
    </div>
  );
}

export function RecipeSkeleton() {
  return (
    <div
      className="skeleton recipe-skeleton"
      role="status"
      aria-busy="true"
      aria-label="Recept laden"
    >
      <span className="skeleton-photo" />
      <span className="skeleton-line" />
      <span className="skeleton-line wide" />
      <span className="skeleton-line" />
    </div>
  );
}

/** Placeholder rows for list pages such as the week menu, so the page keeps its shape. */
export function ListSkeleton({ label }: { label: string }) {
  return (
    <div className="skeleton list-skeleton" role="status" aria-busy="true" aria-label={label}>
      <span className="skeleton-line" />
      <span className="skeleton-row" />
      <span className="skeleton-row" />
      <span className="skeleton-row" />
    </div>
  );
}

export function LoadFailed() {
  return <ErrorBanner message="Laden lukt niet." onRetry={() => window.location.reload()} />;
}
