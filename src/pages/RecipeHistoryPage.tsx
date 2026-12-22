import { ChevronLeft, RotateCcw } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import type { RecipeVersion } from "../../shared/types.ts";
import { useEditor } from "../auth/editor.tsx";
import { BackLink } from "../components/BackLink.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { iconProps } from "../components/icons.ts";
import { ListSkeleton, LoadFailed } from "../components/States.tsx";
import { Toast } from "../components/Toast.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { useBook, useReloadBook } from "../data/book.tsx";
import { describeChanges, type Names } from "../history/diff.ts";
import { NotFound } from "./NotFound.tsx";

type Load = "loading" | "error" | "missing" | "unauthorized" | RecipeVersion[];

const kindTitle: Record<RecipeVersion["kind"], string> = {
  baseline: "Zo stond het er eerst",
  create: "Aangemaakt",
  edit: "Aangepast",
  restore: "Teruggezet",
};

/** "ma 14 dec, 10:31" in Dutch time. */
function when(iso: string): string {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat("nl-NL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Amsterdam",
  })
    .format(date)
    .replaceAll(".", "");
  const time = new Intl.DateTimeFormat("nl-NL", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  }).format(date);
  return `${day}, ${time}`;
}

/** The versions of a recipe for editors: who saved what and when, and what changed each time. */
export function RecipeHistoryPage() {
  const { slug = "" } = useParams();
  const { status, requestEdit } = useEditor();
  const path = `/recept/${slug}/geschiedenis`;

  if (status === "unknown") return <Frame slug={slug} body={<ListSkeleton label="Laden" />} />;
  if (status === "anonymous") {
    return (
      <main className="auth-page">
        <h1>Inloggen</h1>
        <p>De geschiedenis van een recept is alleen voor wie mag bewerken.</p>
        <button type="button" className="button primary" onClick={() => requestEdit(path)}>
          Log in
        </button>
      </main>
    );
  }
  return <History slug={slug} onLogin={() => requestEdit(path)} />;
}

function History({ slug, onLogin }: { slug: string; onLogin: () => void }) {
  const book = useBook();
  const reloadBook = useReloadBook();
  const [load, setLoad] = useState<Load>("loading");
  const [restoring, setRestoring] = useState<RecipeVersion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(0);
  // One restore at a time: a second tap while one runs would save an extra version.
  const [busy, setBusy] = useState(false);

  const restore = async (version: RecipeVersion) => {
    setRestoring(null);
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(
        `/api/edit/recipes/${encodeURIComponent(slug)}/versions/${version.id}/restore`,
        { method: "POST", headers: { "content-type": "application/json" } },
      ).catch(() => null);
      if (response?.status === 401) return setLoad("unauthorized");
      if (!response?.ok) {
        const data = (await response?.json().catch(() => null)) as { error?: string } | null;
        // A chapter, label or unit that is gone: say why in words, with the check's own detail.
        if (response?.status === 400 && !data?.error?.startsWith("Deze versie")) {
          return setError(
            `Deze versie kan niet terug: hij past niet meer bij het receptenboek (${data?.error ?? "onbekende fout"}).`,
          );
        }
        return setError(data?.error ?? "Terugzetten lukt niet.");
      }
      setRestored((count) => count + 1);
      await read();
      await reloadBook();
    } finally {
      setBusy(false);
    }
  };

  const read = useCallback(
    async (isActive: () => boolean = () => true) => {
      try {
        const response = await fetch(`/api/edit/recipes/${encodeURIComponent(slug)}/versions`, {
          headers: { accept: "application/json" },
        });
        if (!isActive()) return;
        if (response.status === 401) return setLoad("unauthorized");
        if (response.status === 404) return setLoad("missing");
        if (!response.ok) return setLoad("error");
        setLoad((await response.json()) as RecipeVersion[]);
      } catch {
        if (isActive()) setLoad("error");
      }
    },
    [slug],
  );

  useEffect(() => {
    let active = true;
    void read(() => active);
    return () => {
      active = false;
    };
  }, [read]);

  if (load === "missing") return <NotFound />;
  if (load === "unauthorized") {
    return (
      <main className="auth-page">
        <h1>Inloggen</h1>
        <p>Je bent niet meer ingelogd.</p>
        <button type="button" className="button primary" onClick={onLogin}>
          Log in
        </button>
      </main>
    );
  }

  const chapters = book.status === "ready" ? book.chapters : [];
  const labels = book.status === "ready" ? book.labels : [];
  const names: Names = {
    chapter: (chapter) => chapters.find((candidate) => candidate.slug === chapter)?.name ?? chapter,
    label: (label) => labels.find((candidate) => candidate.slug === label)?.name ?? label,
  };
  const title =
    book.status === "ready"
      ? book.recipes.find((recipe) => recipe.slug === slug)?.title
      : Array.isArray(load)
        ? load[0]?.recipe.title
        : undefined;

  return (
    <Frame
      slug={slug}
      title={title}
      body={
        load === "loading" ? (
          <ListSkeleton label="Geschiedenis laden" />
        ) : load === "error" ? (
          <LoadFailed />
        ) : load.length === 0 ? (
          <p className="history-empty">
            Nog geen geschiedenis. Die begint bij de eerste wijziging die je bewaart.
          </p>
        ) : (
          <>
            {error && (
              <p role="alert" className="error-banner">
                {error}
              </p>
            )}
            <ol className="versions">
              {load.map((version, index) => (
                <Version
                  key={version.id}
                  version={version}
                  before={load[index + 1]}
                  names={names}
                  onRestore={index > 0 ? () => setRestoring(version) : undefined}
                  busy={busy}
                />
              ))}
            </ol>
            {restoring && (
              <ConfirmDialog
                title="Deze versie terugzetten?"
                body={`Het recept wordt weer zoals het was op ${when(restoring.createdAt)}. De huidige versie blijft in de geschiedenis. Een foto gaat niet mee terug.`}
                confirm="Zet terug"
                onConfirm={() => void restore(restoring)}
                onCancel={() => setRestoring(null)}
              />
            )}
            <Toast message="Teruggezet" id={restored} />
          </>
        )
      }
    />
  );
}

function Version({
  version,
  before,
  names,
  onRestore,
  busy,
}: {
  version: RecipeVersion;
  before: RecipeVersion | undefined;
  names: Names;
  /** Absent for the newest version: that is the recipe as it is now. */
  onRestore: (() => void) | undefined;
  busy: boolean;
}) {
  const id = `version-${version.id}`;
  const changes = before ? describeChanges(before.recipe, version.recipe, names) : [];
  // A baseline after other versions: the recipe changed outside the app, for example by an import.
  const outside = version.kind === "baseline" && before !== undefined;
  return (
    <li className="version" aria-labelledby={id}>
      <h2 id={id} className="version-title">
        {version.reason ?? (outside ? "Bijgewerkt buiten de app" : kindTitle[version.kind])}
      </h2>
      <p className="version-meta">
        {when(version.createdAt)}
        {version.by && ` · ${version.by}`}
      </p>
      {version.kind === "baseline" && !outside ? (
        <p className="version-note">Zo stond het recept er voor de eerste wijziging.</p>
      ) : version.kind === "create" || !before ? (
        <p className="version-note">Het recept is gemaakt.</p>
      ) : changes.length === 0 ? (
        <p className="version-note">Geen zichtbare wijziging.</p>
      ) : (
        <ul className="version-changes">
          {changes.map((line, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the same line can occur twice
            <li key={index}>{line}</li>
          ))}
        </ul>
      )}
      {onRestore && (
        <button
          type="button"
          className="text-button version-restore"
          disabled={busy}
          onClick={onRestore}
        >
          <RotateCcw {...iconProps} size={15} />
          Zet deze versie terug
        </button>
      )}
    </li>
  );
}

function Frame({
  slug,
  title,
  body,
}: {
  slug: string;
  title?: string | undefined;
  body: ReactNode;
}) {
  return (
    <div className="page">
      <TopBar />
      <main className="recipe-history">
        <BackLink to={`/recept/${slug}`} className="history-back">
          <ChevronLeft {...iconProps} size={18} />
          {title ?? "Terug naar het recept"}
        </BackLink>
        <h1>Geschiedenis</h1>
        {body}
      </main>
    </div>
  );
}
