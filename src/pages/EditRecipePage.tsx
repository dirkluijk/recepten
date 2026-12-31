import {
  BookOpen,
  CircleAlert,
  ClipboardPaste,
  Link2,
  LoaderCircle,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import type { ImportedRecipe, Label, Recipe, Unit } from "../../shared/types.ts";
import { useEditor } from "../auth/editor.tsx";
import { AutoGrowTextarea } from "../components/AutoGrowTextarea.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { iconProps } from "../components/icons.ts";
import { LabelIcon } from "../components/Labels.tsx";
import { ErrorBanner, RecipeSkeleton } from "../components/States.tsx";
import { Switch } from "../components/Switch.tsx";
import { type Book, useBook, useReloadBook } from "../data/book.tsx";
import {
  addSuggestions,
  type Draft,
  type DraftGroup,
  type DraftIngredient,
  draftToBody,
  emptyGroup,
  emptyIngredient,
  emptyStep,
  importedToDraft,
  type LabelChoice,
  type LinkKind,
  newDraft,
  newKey,
  recipeToDraft,
  stepIngredients,
  suggestRequest,
  toggleChanges,
  toggleLink,
} from "../editor/draft.ts";
import { PhotoEditor } from "../editor/PhotoEditor.tsx";
import { formatAmountInput, parseIngredientLine } from "../editor/parse.ts";
import { useBack } from "../lib/back.ts";
import { allCountries, countryFlag, countryName } from "../lib/country.ts";
import { sourceHost } from "../lib/source.ts";
import { pickerUnits, resolveUnit } from "../lib/units.ts";
import { useOffline } from "../offline/context.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";
import { NotFound } from "./NotFound.tsx";

export function EditRecipePage() {
  const book = useBook();
  const { status, requestEdit } = useEditor();
  const { slug } = useParams();
  const [params] = useSearchParams();
  const path = slug ? `/recept/${slug}/bewerken` : "/nieuw";

  if (book.status === "loading" || status === "unknown") {
    return <RecipeSkeleton />;
  }
  if (status === "anonymous") {
    return (
      <main className="auth-page">
        <h1>Inloggen</h1>
        <p>Alleen nodig om te bewerken.</p>
        <button type="button" className="button primary" onClick={() => requestEdit(path)}>
          Log in
        </button>
      </main>
    );
  }
  if (book.status === "error") {
    return <ErrorBanner message="Laden lukt niet." onRetry={() => window.location.reload()} />;
  }
  const recipe = slug ? book.recipes.find((candidate) => candidate.slug === slug) : undefined;
  if (slug && !recipe) {
    return <NotFound />;
  }
  // "Maak er een recept van" in the week menu opens /nieuw?titel=…&link=… for an eaten idea.
  const draft = recipe
    ? recipeToDraft(recipe)
    : {
        ...newDraft(book.chapters[0]?.slug ?? ""),
        title: params.get("titel")?.slice(0, 200) ?? "",
        note: params.get("link")?.slice(0, 500) ?? "",
      };
  return <RecipeEditor key={slug ?? "new"} book={book} slug={slug ?? null} initial={draft} />;
}

async function send(method: string, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(
      response.status === 401
        ? "Je bent niet meer ingelogd."
        : (data?.error ?? "Opslaan lukt niet."),
    );
  }
  return response.status === 204 ? null : response.json();
}

function RecipeEditor({
  book,
  slug,
  initial,
}: {
  book: Book;
  slug: string | null;
  initial: Draft;
}) {
  const navigate = useNavigate();
  const reload = useReloadBook();
  const { online } = useOffline();
  const [draft, setDraft] = useState(initial);
  const unitListId = useId();
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<"leave" | "delete" | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const [openLinks, setOpenLinks] = useState<Set<string>>(new Set());
  const [suggesting, setSuggesting] = useState(false);
  const latest = useRef(draft);
  latest.current = draft;
  const [suggested, setSuggested] = useState<number | null>(null);

  // AI suggestions for the rows no step uses; they land in the draft and are kept on save.
  const suggest = async () => {
    setError(null);
    setSuggested(null);
    setSuggesting(true);
    const request = suggestRequest(draft);
    try {
      const result = (await send("POST", "/api/edit/links/suggest", request.body)) as {
        links: { step: number; ingredient: number }[];
      };
      // Toggles made while waiting stay: the suggestions go on top of the draft as it is now.
      const current = latest.current;
      const links = addSuggestions(current, request, result.links);
      const count = links.length - current.links.length;
      if (count > 0) update({ links });
      setSuggested(count);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setSuggesting(false);
    }
  };
  const links = stepIngredients(draft);
  const namedRows = draft.groups.flatMap((group) =>
    group.ingredients
      .filter((row) => row.name.trim())
      .map((row) => ({ key: row.key, name: row.name.trim() })),
  );
  const unusedNames = links.unused.flatMap(
    (key) => namedRows.find((row) => row.key === key)?.name ?? [],
  );

  const update = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setDirty(true);
  };

  const close = useBack(slug ? `/recept/${slug}` : "/");

  const [link, setLink] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [imported, setImported] = useState<ImportedRecipe | null>(null);
  const [replacing, setReplacing] = useState<ImportedRecipe | null>(null);

  const applyImport = (result: ImportedRecipe) => {
    setDraft((current) => importedToDraft(result, current.chapter));
    setDirty(true);
    setImported(result);
    setSuggested(null);
  };

  // "Van een link": the proposal replaces the form, unsaved; the chapter stays as picked.
  const importLink = async () => {
    setImportError(null);
    if (!/^https?:\/\//i.test(link.trim())) {
      setImportError("Plak een link die begint met https://.");
      return;
    }
    setImporting(true);
    try {
      const result = (await send("POST", "/api/edit/import/link", {
        url: link.trim(),
      })) as ImportedRecipe;
      // What the editor typed, also while waiting, is only replaced after asking.
      if (hasContent(latest.current)) setReplacing(result);
      else applyImport(result);
    } catch (problem) {
      setImportError(withNextStep(problem instanceof Error ? problem.message : String(problem)));
    } finally {
      setImporting(false);
    }
  };
  const importedHost = imported ? sourceHost(imported.sourceUrl) : null;
  const toCheck = imported
    ? imported.ingredients.filter((row) => row.check).length + (imported.servingsUnclear ? 1 : 0)
    : 0;

  const save = async () => {
    setError(null);
    let body: ReturnType<typeof draftToBody>;
    try {
      body = draftToBody(draft, book.labels, book.units);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
      return;
    }
    setSaving(true);
    try {
      const result = (await send(
        slug ? "PUT" : "POST",
        slug ? `/api/edit/recipes/${slug}` : "/api/edit/recipes",
        body,
      )) as { slug: string };
      await reload();
      setDirty(false);
      navigate(`/recept/${result.slug}`, { replace: true, state: { saved: true } });
    } catch (problem) {
      setError(
        `Opslaan lukt niet. Je wijzigingen staan nog hier. ${problem instanceof Error ? problem.message : ""}`.trim(),
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!slug) return;
    setConfirm(null);
    try {
      await send("DELETE", `/api/edit/recipes/${slug}`);
      await reload();
      navigate("/", { replace: true });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
  };

  return (
    <div className="page editor-page">
      <header className="editor-bar">
        <button
          type="button"
          className="text-button"
          onClick={() => (dirty ? setConfirm("leave") : close())}
        >
          Annuleer
        </button>
        <h1>{slug ? "Recept bewerken" : "Nieuw recept"}</h1>
        <button
          type="button"
          className="text-button accent"
          disabled={!online || saving}
          onClick={save}
        >
          Bewaar
        </button>
      </header>
      <OfflineBanner />

      <form
        className="editor"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}

        {!slug && (
          <div className="import-link" aria-busy={importing || undefined}>
            <label htmlFor="import-link" className="import-link-title">
              <Link2 {...iconProps} size={16} />
              Van een link
            </label>
            <div className="import-link-row">
              <input
                id="import-link"
                className="input"
                type="url"
                inputMode="url"
                placeholder="https://"
                readOnly={importing}
                aria-invalid={importError ? true : undefined}
                value={link}
                onChange={(event) => {
                  setLink(event.target.value);
                  setImportError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (link.trim() && online && !importing) void importLink();
                  }
                }}
              />
              <button
                type="button"
                className="button"
                disabled={!online || importing || !link.trim()}
                onClick={importLink}
              >
                Haal op
              </button>
            </div>
            {importing ? (
              <p className="import-link-note" role="status">
                <LoaderCircle {...iconProps} size={16} className="spin" />
                Recept lezen en in het Nederlands zetten. Dat duurt een paar tellen.
              </p>
            ) : importError ? (
              <p className="import-link-note error" role="alert">
                <CircleAlert {...iconProps} size={16} />
                {importError}
              </p>
            ) : importedHost ? (
              <p className="import-link-note" role="status">
                Overgenomen van {importedHost}.{" "}
                {toCheck === 0
                  ? "Kijk alles na en bewaar het zelf."
                  : `Kijk ${toCheck} ${toCheck === 1 ? "gemarkeerd punt" : "gemarkeerde punten"} na en bewaar het zelf.`}
              </p>
            ) : (
              <p className="import-link-note">
                Plak de link van een recept. Het komt in het Nederlands in dit formulier.
              </p>
            )}
          </div>
        )}

        <PhotoEditor
          recipe={book.recipes.find((candidate) => candidate.slug === slug) ?? null}
          online={online}
        />

        <Field label="Naam">
          {(id) => (
            <input
              id={id}
              className="input big"
              value={draft.title}
              onChange={(event) => update({ title: event.target.value })}
            />
          )}
        </Field>

        <div className="field-row">
          <Field label="Hoofdstuk">
            {(id) => (
              <select
                id={id}
                className="input"
                value={draft.chapter}
                onChange={(event) => update({ chapter: event.target.value })}
              >
                {book.chapters.map((chapter) => (
                  <option key={chapter.slug} value={chapter.slug}>
                    {chapter.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Land">
            {(id) => (
              <select
                id={id}
                className="input"
                value={draft.countryCode}
                onChange={(event) => update({ countryCode: event.target.value })}
              >
                <option value="">Geen land</option>
                {allCountries().map((code) => (
                  <option key={code} value={code}>
                    {countryFlag(code)} {countryName(code)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <Field label="Personen">
          {(id) => (
            <input
              id={id}
              className="input"
              inputMode="numeric"
              placeholder="bijv. 8 of 6-8"
              value={draft.servings}
              onChange={(event) => update({ servings: event.target.value })}
            />
          )}
        </Field>
        {imported?.servingsUnclear && !draft.servings.trim() && (
          <p className="row-check field-check">
            <CircleAlert {...iconProps} size={14} />
            Niet duidelijk op de pagina: vul het aantal zelf in.
          </p>
        )}

        <section className="editor-section" aria-labelledby="edit-ingredients">
          <h2 id="edit-ingredients">Ingrediënten</h2>
          <datalist id={unitListId}>
            {pickerUnits(book.units).map((unit) => (
              <option
                key={unit.id}
                value={unit.name}
                label={unit.plural === unit.name ? unit.name : `${unit.name} / ${unit.plural}`}
              />
            ))}
          </datalist>
          {draft.groups.map((group, index) => (
            <GroupEditor
              key={group.key}
              group={group}
              first={index === 0}
              units={book.units}
              unitListId={unitListId}
              recipes={book.recipes.filter((candidate) => candidate.slug !== slug)}
              onChange={(next) =>
                update({ groups: draft.groups.map((g) => (g.key === group.key ? next : g)) })
              }
              onRemove={
                draft.groups.length > 1
                  ? () => update({ groups: draft.groups.filter((g) => g.key !== group.key) })
                  : undefined
              }
            />
          ))}
          <button
            type="button"
            className="add-button"
            onClick={() => update({ groups: [...draft.groups, emptyGroup()] })}
          >
            <Plus {...iconProps} size={16} />
            Groep
          </button>
        </section>

        <section className="editor-section" aria-labelledby="edit-steps">
          <h2 id="edit-steps">Bereiding</h2>
          {unusedNames.length > 0 && (
            <div className="link-unused">
              <p>Nog bij geen stap: {unusedNames.join(", ")}</p>
              {draft.steps.some((step) => step.text.trim()) && (
                <button
                  type="button"
                  className="link-button"
                  disabled={!online || suggesting}
                  onClick={suggest}
                >
                  <Sparkles {...iconProps} size={14} />
                  {suggesting ? "Even denken…" : "Stel koppelingen voor"}
                </button>
              )}
            </div>
          )}
          {suggested !== null && (
            <p className="link-suggested" role="status">
              {suggested === 0
                ? "Geen voorstellen: deze ingrediënten staan in geen stap."
                : `${suggested} ${suggested === 1 ? "voorstel" : "voorstellen"} met AI erbij gezet. Kijk ze na en bewaar om ze te houden.`}
            </p>
          )}
          <ol className="step-editor">
            {draft.steps.map((step, index) => (
              <li key={step.key}>
                <AutoGrowTextarea
                  className="input"
                  aria-label={`Stap ${index + 1}`}
                  rows={2}
                  value={step.text}
                  onChange={(event) =>
                    update({
                      steps: draft.steps.map((s) =>
                        s.key === step.key ? { ...s, text: event.target.value } : s,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Verwijder stap ${index + 1}`}
                  onClick={() => update({ steps: draft.steps.filter((s) => s.key !== step.key) })}
                >
                  <X {...iconProps} size={16} />
                </button>
                {step.text.trim() && (
                  <StepLinks
                    number={index + 1}
                    rows={namedRows}
                    linked={links.perStep.get(step.key) ?? new Map()}
                    fixed={(row) => !toggleChanges(draft, step.key, row)}
                    open={openLinks.has(step.key)}
                    onOpen={() =>
                      setOpenLinks((current) => {
                        const next = new Set(current);
                        if (!next.delete(step.key)) next.add(step.key);
                        return next;
                      })
                    }
                    onToggle={(row) => update({ links: toggleLink(draft, step.key, row) })}
                  />
                )}
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="add-button"
            onClick={() => update({ steps: [...draft.steps, emptyStep()] })}
          >
            <Plus {...iconProps} size={16} />
            Stap
          </button>
        </section>

        <Field label="Tip of variatie">
          {(id) => (
            <AutoGrowTextarea
              id={id}
              className="input"
              rows={2}
              placeholder="bijv. Serveer met vanille-ijs"
              value={draft.note}
              onChange={(event) => update({ note: event.target.value })}
            />
          )}
        </Field>

        <Field label="Bron">
          {(id) => (
            <input
              id={id}
              className="input"
              type="url"
              inputMode="url"
              placeholder="https://… waar het recept vandaan komt"
              value={draft.sourceUrl}
              onChange={(event) => update({ sourceUrl: event.target.value })}
            />
          )}
        </Field>

        <section className="editor-section" aria-labelledby="edit-labels">
          <h2 id="edit-labels">Labels</h2>
          <ul className="label-editor">
            {book.labels.map((label) => (
              <LabelEditor
                key={label.slug}
                label={label}
                choice={draft.labels[label.slug] ?? "no"}
                onChange={(choice) => update({ labels: { ...draft.labels, [label.slug]: choice } })}
              />
            ))}
          </ul>
        </section>

        {slug && (
          <button
            type="button"
            className="link-button delete-link"
            disabled={!online}
            onClick={() => setConfirm("delete")}
          >
            Recept verwijderen
          </button>
        )}
      </form>

      {replacing && (
        <ConfirmDialog
          title="Formulier vervangen?"
          body="Wat je al typte gaat weg. Het recept van de link komt ervoor in de plaats."
          confirm="Vervang"
          cancel="Houd mijn tekst"
          onConfirm={() => {
            applyImport(replacing);
            setReplacing(null);
          }}
          onCancel={() => setReplacing(null)}
        />
      )}
      {confirm === "leave" && (
        <ConfirmDialog
          title="Weggaan?"
          body="Je wijzigingen zijn nog niet bewaard. Toch weggaan?"
          confirm="Weggaan"
          cancel="Blijven"
          onConfirm={close}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === "delete" && (
        <ConfirmDialog
          title={`${draft.title || "Recept"} verwijderen?`}
          body="Het recept en de foto zijn daarna weg."
          confirm="Verwijder"
          danger
          onConfirm={remove}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}

function hasContent(draft: Draft): boolean {
  return Boolean(
    draft.title.trim() ||
      draft.note.trim() ||
      draft.servings.trim() ||
      draft.groups.some((group) =>
        group.ingredients.some((row) => row.name.trim() || row.amount.trim()),
      ) ||
      draft.steps.some((step) => step.text.trim()),
  );
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
    </div>
  );
}

/**
 * "Koppel aan recept" under an ingredient row (TASK-90): search the book by title and pick one, or
 * take the link off. A link to a recipe that is no longer in the book shows as such.
 */
function RowRecipeLink({
  row,
  number,
  recipes,
  onChange,
  onMode,
}: {
  row: DraftIngredient;
  number: number;
  recipes: Recipe[];
  onChange: (recipe: string | undefined) => void;
  onMode: (mode: "make" | "buy") => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const modeName = useId();
  if (row.recipe) {
    const target = recipes.find((candidate) => candidate.slug === row.recipe);
    const mode = row.recipeMode === "buy" ? "buy" : "make";
    return (
      <div className="row-recipe-linked">
        <p className="row-recipe">
          <BookOpen {...iconProps} size={14} />
          <span>Recept: {target?.title ?? "niet meer in het boek"}</span>
          <button
            type="button"
            className="icon-button"
            aria-label={`Haal de koppeling bij ingrediënt ${number} weg`}
            onClick={() => onChange(undefined)}
          >
            <X {...iconProps} size={14} />
          </button>
        </p>
        {/* TASK-99: on the shopping list, made at home unfolds its ingredients, bought is one line. */}
        <fieldset className="row-recipe-mode">
          <legend className="visually-hidden">
            {target?.title ?? "Recept"} bij ingrediënt {number}
          </legend>
          {(
            [
              ["make", "Zelf maken"],
              ["buy", "Kant-en-klaar"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} data-checked={mode === value}>
              <input
                type="radio"
                className="visually-hidden"
                name={modeName}
                checked={mode === value}
                onChange={() => onMode(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>
      </div>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        className="row-recipe-add"
        aria-label={`Koppel ingrediënt ${number} aan een recept`}
        onClick={() => setOpen(true)}
      >
        <BookOpen {...iconProps} size={14} />
        <span>Koppel aan recept</span>
      </button>
    );
  }
  const words = normalizeTitle(query.trim());
  const found = words
    ? recipes.filter((candidate) => normalizeTitle(candidate.title).includes(words)).slice(0, 6)
    : [];
  return (
    <div className="row-recipe-search">
      <input
        className="input"
        type="search"
        aria-label={`Zoek een recept voor ingrediënt ${number}`}
        placeholder="Zoek op titel"
        // biome-ignore lint/a11y/noAutofocus: opened by a tap on "Koppel aan recept"
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "Enter") event.preventDefault();
        }}
      />
      {found.length > 0 && (
        <ul>
          {found.map((candidate) => (
            <li key={candidate.slug}>
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  onChange(candidate.slug);
                  setOpen(false);
                  setQuery("");
                }}
              >
                {candidate.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      {words && found.length === 0 && <p className="hint">Geen recept met die titel.</p>}
      <button type="button" className="text-button" onClick={() => setOpen(false)}>
        Annuleer
      </button>
    </div>
  );
}

const normalizeTitle = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function GroupEditor({
  group,
  first,
  units,
  unitListId,
  recipes,
  onChange,
  onRemove,
}: {
  group: DraftGroup;
  first: boolean;
  units: Unit[];
  unitListId: string;
  /** The recipes a row can link to: the book without this recipe. */
  recipes: Recipe[];
  onChange: (group: DraftGroup) => void;
  onRemove: (() => void) | undefined;
}) {
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");

  const setRow = (row: DraftIngredient) =>
    onChange({
      ...group,
      ingredients: group.ingredients.map((r) => (r.key === row.key ? row : r)),
    });

  const addPasted = () => {
    const rows = pasted
      .split("\n")
      .map((line) => parseIngredientLine(line, units))
      .flatMap((ingredient): DraftIngredient[] =>
        ingredient
          ? [
              {
                key: newKey(),
                amount: formatAmountInput(ingredient.amount),
                unit: ingredient.unit ?? "",
                name: ingredient.name,
                note: ingredient.note ?? "",
              },
            ]
          : [],
      );
    const kept = group.ingredients.filter((row) => row.name.trim() || row.amount.trim());
    onChange({ ...group, ingredients: [...kept, ...rows] });
    setPasted("");
    setPasting(false);
  };

  return (
    <div className="group-editor">
      <div className="group-head">
        <input
          className="input group-name"
          aria-label="Naam van de groep"
          placeholder={
            first ? "Naam van de groep (mag leeg)" : "Naam van de groep, bijv. Voor de saus"
          }
          value={group.name}
          onChange={(event) => onChange({ ...group, name: event.target.value })}
        />
        {onRemove && (
          <button
            type="button"
            className="icon-button"
            aria-label={`Verwijder groep ${group.name || ""}`.trim()}
            onClick={onRemove}
          >
            <X {...iconProps} size={16} />
          </button>
        )}
      </div>
      <ul className="ingredient-editor">
        {group.ingredients.map((row, index) => (
          <li key={row.key} data-check={row.check ? true : undefined}>
            <input
              className="input amount-input"
              aria-label={`Hoeveelheid ${index + 1}`}
              placeholder={index === 0 ? "2-4" : undefined}
              value={row.amount}
              data-range={row.amount.includes("-") || undefined}
              onChange={(event) => setRow({ ...row, amount: event.target.value })}
            />
            <input
              className="input unit-input"
              aria-label={`Eenheid ${index + 1}`}
              placeholder="geen"
              list={unitListId}
              autoComplete="off"
              value={row.unit}
              onChange={(event) => setRow({ ...row, unit: event.target.value })}
            />
            <input
              className="input name-input"
              aria-label={`Ingrediënt ${index + 1}`}
              placeholder={row.amount ? "Ingrediënt" : "Ingrediënt of vrije tekst"}
              value={row.name}
              onChange={(event) => setRow({ ...row, name: event.target.value })}
            />
            <input
              className="input note-input"
              aria-label={`Toelichting ${index + 1}`}
              placeholder="Toelichting"
              value={row.note}
              onChange={(event) => setRow({ ...row, note: event.target.value })}
            />
            <button
              type="button"
              className="icon-button"
              aria-label={`Verwijder ingrediënt ${index + 1}`}
              onClick={() =>
                onChange({
                  ...group,
                  ingredients: group.ingredients.filter((r) => r.key !== row.key),
                })
              }
            >
              <X {...iconProps} size={16} />
            </button>
            {row.check && (
              <p className="row-check">
                <CircleAlert {...iconProps} size={14} />
                {row.amount.trim() && !resolveUnit(row.unit, units)
                  ? "Controleer de eenheid."
                  : "Controleer de hoeveelheid."}{" "}
                Op de pagina: {row.check}
              </p>
            )}
            <RowRecipeLink
              row={row}
              number={index + 1}
              recipes={recipes}
              onChange={(recipe) => {
                const { recipe: _, recipeMode: __, ...rest } = row;
                setRow(recipe ? { ...rest, recipe } : rest);
              }}
              onMode={(mode) => {
                const { recipeMode: _, ...rest } = row;
                setRow(mode === "buy" ? { ...rest, recipeMode: "buy" } : rest);
              }}
            />
          </li>
        ))}
      </ul>
      <div className="group-actions">
        <button
          type="button"
          className="add-button"
          onClick={() =>
            onChange({ ...group, ingredients: [...group.ingredients, emptyIngredient()] })
          }
        >
          <Plus {...iconProps} size={16} />
          Ingrediënt
        </button>
        <button type="button" className="add-button" onClick={() => setPasting(!pasting)}>
          <ClipboardPaste {...iconProps} size={16} />
          Plak als tekst
        </button>
      </div>
      {pasting && (
        <div className="paste">
          <textarea
            className="input"
            rows={4}
            aria-label="Ingrediënten als tekst"
            placeholder="Eén ingrediënt per regel, bijv. 2-4 el water, ijskoud"
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
          />
          <button type="button" className="button" onClick={addPasted}>
            Voeg toe
          </button>
        </div>
      )}
    </div>
  );
}

function LabelEditor({
  label,
  choice,
  onChange,
}: {
  label: Label;
  choice: LabelChoice;
  onChange: (choice: LabelChoice) => void;
}) {
  return (
    <li>
      <span className="label-name">
        <LabelIcon label={label} />
        {label.name}
      </span>
      {label.allowsPossible ? (
        <fieldset className="tri-state">
          <legend className="visually-hidden">{label.name}</legend>
          {(
            [
              ["no", "Nee"],
              ["yes", "Ja"],
              ["possible", "Mogelijk"],
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              className="segment"
              aria-pressed={choice === value}
              onClick={() => onChange(value)}
            >
              {text}
            </button>
          ))}
        </fieldset>
      ) : (
        <Switch
          label={label.name}
          hideLabel
          checked={choice !== "no"}
          onChange={(on) => onChange(on ? "yes" : "no")}
        />
      )}
    </li>
  );
}

/**
 * Which ingredients a step uses, as cook mode will show them. Closed it lists them; open, each
 * ingredient is a toggle. AI links carry an "AI" mark; automatic ones come from the step text.
 */
function StepLinks({
  number,
  rows,
  linked,
  open,
  fixed,
  onOpen,
  onToggle,
}: {
  number: number;
  rows: { key: string; name: string }[];
  linked: Map<string, LinkKind>;
  open: boolean;
  /** Rows that cannot be turned off here, because the step text names them. */
  fixed: (row: string) => boolean;
  onOpen: () => void;
  onToggle: (row: string) => void;
}) {
  const id = useId();
  const label = `Ingrediënten bij stap ${number}`;
  const names = rows.filter((row) => linked.has(row.key)).map((row) => row.name);
  const hintId = `${id}-hint`;
  const anyLocked = rows.some((row) => linked.has(row.key) && fixed(row.key));
  return (
    <div className="step-links">
      <button
        type="button"
        className="link-button step-links-toggle"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={onOpen}
      >
        {names.length > 0 ? names.join(", ") : "Geen ingrediënten"}
      </button>
      {open && (
        <fieldset id={id} aria-label={label} className="chips step-links-chips">
          {rows.map((row) => {
            const kind = linked.get(row.key);
            const locked = kind !== undefined && fixed(row.key);
            return (
              <button
                key={row.key}
                type="button"
                className="chip"
                aria-pressed={kind !== undefined}
                aria-label={kind === "ai" ? `${row.name} (AI)` : row.name}
                data-kind={kind}
                disabled={locked}
                aria-describedby={locked ? hintId : undefined}
                title={
                  locked
                    ? "Deze stap noemt dit ingrediënt"
                    : kind === "ai"
                      ? "Gekoppeld door AI"
                      : kind === "auto"
                        ? "Gevonden in de tekst van de stap"
                        : undefined
                }
                onClick={() => onToggle(row.key)}
              >
                {row.name}
                {kind === "ai" && <span className="ai-mark"> AI</span>}
              </button>
            );
          })}
        </fieldset>
      )}
      {open && anyLocked && (
        <p id={hintId} className="step-links-hint">
          Gedimd: de stap noemt dit ingrediënt, dus het hoort er altijd bij.
        </p>
      )}
    </div>
  );
}

/** The server's reason a link gave no draft, with what to do next. */
function withNextStep(message: string): string {
  if (message === "Op deze pagina vond ik geen recept.") {
    return `${message} Typ het zelf over, of probeer de link van het recept zelf.`;
  }
  if (message === "Deze site laat zich niet uitlezen.") {
    return `${message} Typ het recept zelf over in het formulier.`;
  }
  return message;
}
