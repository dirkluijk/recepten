import {
  Bell,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  CircleUserRound,
  FileDown,
  ImagePlus,
  Link2,
  ListOrdered,
  Plus,
  Scale,
  ShoppingBasket,
  Tags,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { useLocation, useParams } from "react-router";
import {
  type ChapterMode,
  type ChapterMoment,
  chapterColors,
  chapterModes,
  chapterMoments,
} from "../../shared/schema.ts";
import type { Chapter, Label } from "../../shared/types.ts";
import { authClient } from "../auth/client.ts";
import { useEditor } from "../auth/editor.tsx";
import { BackLink } from "../components/BackLink.tsx";
import { BookMark } from "../components/BookMark.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { iconProps, labelIcons } from "../components/icons.ts";
import { LabelIcon } from "../components/Labels.tsx";
import { MenuGroup, MenuRow } from "../components/MenuRow.tsx";
import { RecipeSkeleton } from "../components/States.tsx";
import { Switch } from "../components/Switch.tsx";
import { TabBar } from "../components/TabBar.tsx";
import { ThemeSwitch } from "../components/ThemeSwitch.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { type Book, useBook, useReloadBook } from "../data/book.tsx";
import { modeOf, modeTexts } from "../lib/chapterMode.ts";
import { momentOf } from "../lib/chapterMoment.ts";
import { useOffline } from "../offline/context.ts";
import { useHoldUpdate } from "../offline/hold.ts";
import { OfflineBanner } from "../offline/OfflineStatus.tsx";
import { VersionLine } from "../offline/VersionLine.tsx";
import { WhatsNewRow, WhatsNewTop } from "../whatsnew/WhatsNew.tsx";
import { ManageLinks, recipesWithLoose } from "./ManageLinks.tsx";
import { ManageOrder } from "./ManageOrder.tsx";
import { ManagePhotos } from "./ManagePhotos.tsx";
import { ManagePicnic } from "./ManagePicnic.tsx";
import { ManageReminders } from "./ManageReminders.tsx";
import { ManageShopping } from "./ManageShopping.tsx";
import { ManageThemes } from "./ManageThemes.tsx";
import { ManageUnits } from "./ManageUnits.tsx";
import { NotFound } from "./NotFound.tsx";

const colorNames: Record<(typeof chapterColors)[number], string> = {
  terracotta: "Terracotta",
  saffron: "Saffraan",
  herb: "Kruidengroen",
  plum: "Pruim",
  teal: "Petrol",
  indigo: "Indigo",
  olive: "Olijf",
  blue: "Blauw",
};

/** An edit call; resolves with the answer's JSON, or null for an empty answer. */
async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "Opslaan lukt niet.");
  }
  return response.status === 204 ? null : response.json().catch(() => null);
}

async function send(method: string, path: string, body?: unknown): Promise<void> {
  await request(method, path, body);
}

type Run = (action: () => Promise<void>, done: string | (() => string)) => Promise<void>;

interface ManageContext {
  book: Book;
  online: boolean;
  run: Run;
}

/** Signed-in frame for Mijn and its pages: login when needed, the save message and the tab bar. */
function ManageFrame({
  title,
  back,
  children,
}: {
  title: string;
  back: boolean;
  children: (context: ManageContext) => ReactNode;
}) {
  const book = useBook();
  const { status, requestEdit } = useEditor();
  const reload = useReloadBook();
  const { online } = useOffline();
  const { pathname } = useLocation();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  if (book.status !== "ready" || status === "unknown") {
    return <RecipeSkeleton />;
  }
  if (status === "anonymous") {
    return (
      <main className="auth-page">
        <BookMark />
        <h1>Inloggen</h1>
        <p>Alleen nodig om te bewerken.</p>
        <button type="button" className="button primary" onClick={() => requestEdit(pathname)}>
          Log in
        </button>
        <ThemeSwitch />
      </main>
    );
  }

  const run: Run = async (action, done) => {
    setMessage(null);
    try {
      await action();
      await reload();
      setMessage({ text: typeof done === "string" ? done : done(), error: false });
    } catch (problem) {
      setMessage({
        text: problem instanceof Error ? problem.message : String(problem),
        error: true,
      });
    }
  };

  return (
    <div className="page">
      <TopBar />
      <OfflineBanner />
      <main className={back ? "manage manage-sub" : "manage mijn"}>
        {back && (
          <BackLink to="/beheer" className="back-link" label="Terug naar Mijn">
            <ChevronLeft {...iconProps} size={18} />
            Mijn
          </BackLink>
        )}
        <h1>{title}</h1>
        {message && (
          <p
            role={message.error ? "alert" : "status"}
            className={message.error ? "error-banner" : "saved"}
          >
            {message.text}
          </p>
        )}
        {children({ book, online, run })}
      </main>
      <TabBar />
    </div>
  );
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Mijn: a short menu in sections; the longer settings open on their own page. */
export function ManagePage() {
  const { firstName } = useEditor();
  const session = authClient.useSession();
  return (
    <ManageFrame title={firstName ?? "Mijn"} back={false}>
      {({ book }) => {
        const withoutPhoto = book.recipes.filter((recipe) => !recipe.photoKey).length;
        const loose = recipesWithLoose(book.recipes).length;
        return (
          <>
            <WhatsNewTop />
            <MenuGroup title="Account">
              <MenuRow
                to="/account"
                icon={CircleUserRound}
                title={session.data?.user.email ?? "Account"}
                sub="Naam, passkeys en uitloggen"
              />
            </MenuGroup>
            <MenuGroup title="Meldingen">
              <MenuRow
                to="/beheer/meldingen"
                icon={Bell}
                title="Herinneringen"
                sub="Vriezer en weekmenu plannen, op dit apparaat"
              />
            </MenuGroup>
            <ThemeSwitch />
            <MenuGroup title="Receptenboek">
              <MenuRow
                to="/beheer/hoofdstukken"
                icon={BookOpen}
                title="Hoofdstukken"
                sub={count(book.chapters.length, "hoofdstuk", "hoofdstukken")}
              />
              <MenuRow
                to="/beheer/volgorde"
                icon={ListOrdered}
                title="Volgorde"
                sub="Zet de recepten per hoofdstuk op hun plek"
              />
              <MenuRow
                to="/beheer/labels"
                icon={Tags}
                title="Labels"
                sub={count(book.labels.length, "label", "labels")}
              />
              <MenuRow
                to="/beheer/eenheden"
                icon={Scale}
                title="Eenheden"
                sub={count(book.units.length, "eenheid", "eenheden")}
              />
              <MenuRow
                to="/beheer/boodschappen"
                icon={ShoppingBasket}
                title="Boodschappen"
                sub="Vaste boodschappen en de vaste voorraad"
              />
              <MenuRow
                to="/beheer/dagthemas"
                icon={CalendarDays}
                title="Dagthema's"
                sub="Een hint per dag in het weekmenu"
              />
              <MenuRow
                to="/beheer/fotos"
                icon={ImagePlus}
                title="Foto's"
                sub={
                  withoutPhoto === 0
                    ? "Alle recepten hebben een foto"
                    : `Nog ${count(withoutPhoto, "recept", "recepten")} zonder foto`
                }
              />
              <MenuRow
                to="/beheer/koppelingen"
                icon={Link2}
                title="Koppelingen"
                sub={
                  loose === 0
                    ? "Alle ingrediënten horen bij een stap"
                    : `Nog ${count(loose, "recept", "recepten")} met losse ingrediënten`
                }
              />
              <MenuRow
                to="/boek"
                icon={FileDown}
                title="Receptenboek als PDF"
                sub="Het hele boek, om te printen of te bewaren"
              />
            </MenuGroup>
            <MenuGroup title="Over de app">
              <WhatsNewRow />
              <li>
                <VersionLine />
              </li>
            </MenuGroup>
          </>
        );
      }}
    </ManageFrame>
  );
}

const sections: Record<string, { title: string; render: (context: ManageContext) => ReactNode }> = {
  meldingen: {
    title: "Meldingen",
    render: ({ online }) => <ManageReminders online={online} />,
  },
  hoofdstukken: {
    title: "Hoofdstukken",
    render: ({ book, online, run }) => (
      <Chapters chapters={book.chapters} online={online} run={run} />
    ),
  },
  volgorde: {
    title: "Volgorde",
    render: ({ book, online, run }) => (
      <ManageOrder
        chapters={book.chapters}
        recipes={book.recipes}
        online={online}
        send={send}
        run={run}
      />
    ),
  },
  labels: {
    title: "Labels",
    render: ({ book, online, run }) => <Labels labels={book.labels} online={online} run={run} />,
  },
  eenheden: {
    title: "Eenheden",
    render: ({ book, online, run }) => (
      <ManageUnits units={book.units} online={online} send={send} run={run} />
    ),
  },
  boodschappen: {
    title: "Boodschappen",
    render: ({ online, run }) => (
      <>
        <ManageShopping online={online} run={run} />
        <ManagePicnic online={online} />
      </>
    ),
  },
  dagthemas: {
    title: "Dagthema's",
    render: ({ online, run }) => <ManageThemes online={online} send={send} run={run} />,
  },
  fotos: {
    title: "Foto's",
    render: ({ book, online }) => <ManagePhotos recipes={book.recipes} online={online} />,
  },
  koppelingen: {
    title: "Koppelingen",
    render: ({ book, online, run }) => (
      <ManageLinks recipes={book.recipes} online={online} send={request} run={run} />
    ),
  },
};

/** One section of Mijn on its own page, such as /beheer/hoofdstukken. */
export function ManageSectionPage() {
  const { section = "" } = useParams();
  const page = Object.hasOwn(sections, section) ? sections[section] : undefined;
  if (!page) return <NotFound />;
  return (
    <ManageFrame key={section} title={page.title} back>
      {page.render}
    </ManageFrame>
  );
}

function Chapters({ chapters, online, run }: { chapters: Chapter[]; online: boolean; run: Run }) {
  return (
    <section aria-label="Hoofdstukken">
      <ul className="manage-list">
        {chapters.map((chapter) => (
          <ChapterRow
            key={chapter.slug}
            chapter={chapter}
            online={online}
            onSave={(body) =>
              run(
                () => send("PUT", `/api/edit/chapters/${chapter.slug}`, body),
                "Hoofdstuk bewaard.",
              )
            }
            onDelete={() =>
              run(
                () => send("DELETE", `/api/edit/chapters/${chapter.slug}`),
                "Hoofdstuk verwijderd.",
              )
            }
          />
        ))}
      </ul>
      <NewChapter
        online={online}
        onAdd={(body) =>
          run(() => send("POST", "/api/edit/chapters", body), "Hoofdstuk toegevoegd.")
        }
      />
    </section>
  );
}

function Labels({ labels, online, run }: { labels: Label[]; online: boolean; run: Run }) {
  return (
    <section aria-label="Labels">
      <ul className="manage-list">
        {labels.map((label) => (
          <LabelRow
            key={label.slug}
            label={label}
            online={online}
            onSave={(body) =>
              run(() => send("PUT", `/api/edit/labels/${label.slug}`, body), "Label bewaard.")
            }
            onDelete={() =>
              run(() => send("DELETE", `/api/edit/labels/${label.slug}`), "Label verwijderd.")
            }
          />
        ))}
      </ul>
      <NewLabel
        online={online}
        onAdd={(body) => run(() => send("POST", "/api/edit/labels", body), "Label toegevoegd.")}
      />
    </section>
  );
}

type ChapterInput = {
  name: string;
  color: (typeof chapterColors)[number];
  mode: ChapterMode;
  moment: ChapterMoment;
};

function ModeSelect({
  value,
  onChange,
  label,
}: {
  value: ChapterMode;
  onChange: (mode: ChapterMode) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      title="Knop op de receptpagina"
      value={value}
      onChange={(event) => onChange(event.target.value as ChapterMode)}
    >
      {chapterModes.map((mode) => (
        <option key={mode} value={mode}>
          {modeTexts[mode].name} ({modeTexts[mode].start})
        </option>
      ))}
    </select>
  );
}

const momentNames: Record<ChapterMoment, string> = {
  maaltijd: "Maaltijd",
  toetje: "Toetje",
  drankje: "Drankje",
  erbij: "Erbij",
};

function MomentSelect({
  value,
  onChange,
  label,
}: {
  value: ChapterMoment;
  onChange: (moment: ChapterMoment) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      title="Voor de dobbelsteen in Inspiratie"
      value={value}
      onChange={(event) => onChange(event.target.value as ChapterMoment)}
    >
      {chapterMoments.map((moment) => (
        <option key={moment} value={moment}>
          {momentNames[moment]}
        </option>
      ))}
    </select>
  );
}

function ColorSelect({
  value,
  onChange,
  label,
}: {
  value: ChapterInput["color"];
  onChange: (color: ChapterInput["color"]) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      value={value}
      data-color={value}
      onChange={(event) => onChange(event.target.value as ChapterInput["color"])}
    >
      {chapterColors.map((color) => (
        <option key={color} value={color}>
          {colorNames[color]}
        </option>
      ))}
    </select>
  );
}

function ChapterRow({
  chapter,
  online,
  onSave,
  onDelete,
}: {
  chapter: Chapter;
  online: boolean;
  onSave: (body: ChapterInput) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(chapter.name);
  const [color, setColor] = useState(
    (chapterColors as readonly string[]).includes(chapter.color)
      ? (chapter.color as ChapterInput["color"])
      : "terracotta",
  );
  const [mode, setMode] = useState(modeOf(chapter));
  const [moment, setMoment] = useState(momentOf(chapter));
  const [confirm, setConfirm] = useState(false);
  const changed =
    name !== chapter.name ||
    color !== chapter.color ||
    mode !== modeOf(chapter) ||
    moment !== momentOf(chapter);
  useHoldUpdate(changed);

  return (
    <li>
      <span className="dot" data-color={color} />
      <input
        className="input"
        aria-label={`Naam van ${chapter.name}`}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <ColorSelect value={color} onChange={setColor} label={`Kleur van ${chapter.name}`} />
      <ModeSelect value={mode} onChange={setMode} label={`Modus van ${chapter.name}`} />
      <MomentSelect value={moment} onChange={setMoment} label={`Moment van ${chapter.name}`} />
      <button
        type="button"
        className="button small"
        disabled={!online || !changed}
        onClick={() => onSave({ name, color, mode, moment })}
      >
        Bewaar
      </button>
      <button
        type="button"
        className="link-button"
        disabled={!online || chapter.recipeCount > 0}
        title={chapter.recipeCount > 0 ? "Er staan nog recepten in dit hoofdstuk." : undefined}
        onClick={() => setConfirm(true)}
      >
        Verwijder
      </button>
      {confirm && (
        <ConfirmDialog
          title={`${chapter.name} verwijderen?`}
          body="Het hoofdstuk is leeg en gaat weg."
          confirm="Verwijder"
          danger
          onConfirm={() => {
            setConfirm(false);
            onDelete();
          }}
          onCancel={() => setConfirm(false)}
        />
      )}
    </li>
  );
}

function NewChapter({ online, onAdd }: { online: boolean; onAdd: (body: ChapterInput) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<ChapterInput["color"]>("indigo");
  const [mode, setMode] = useState<ChapterMode>("bereiden");
  const [moment, setMoment] = useState<ChapterMoment>("maaltijd");
  useHoldUpdate(name.trim() !== "");
  return (
    <form
      className="manage-new"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        onAdd({ name: name.trim(), color, mode, moment });
        setName("");
      }}
    >
      <input
        className="input"
        aria-label="Nieuw hoofdstuk"
        placeholder="Nieuw hoofdstuk"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <ColorSelect value={color} onChange={setColor} label="Kleur van het nieuwe hoofdstuk" />
      <ModeSelect value={mode} onChange={setMode} label="Modus van het nieuwe hoofdstuk" />
      <MomentSelect value={moment} onChange={setMoment} label="Moment van het nieuwe hoofdstuk" />
      <button type="submit" className="button small" disabled={!online || !name.trim()}>
        <Plus {...iconProps} size={16} />
        Hoofdstuk
      </button>
    </form>
  );
}

type LabelInput = { name: string; icon: string; allowsPossible: boolean };

function IconSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (icon: string) => void;
  label: string;
}) {
  return (
    <select
      className="input"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {Object.keys(labelIcons).map((icon) => (
        <option key={icon} value={icon}>
          {icon}
        </option>
      ))}
    </select>
  );
}

function LabelRow({
  label,
  online,
  onSave,
  onDelete,
}: {
  label: Label;
  online: boolean;
  onSave: (body: LabelInput) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(label.name);
  const [icon, setIcon] = useState(label.icon);
  const [allowsPossible, setAllowsPossible] = useState(label.allowsPossible);
  const [confirm, setConfirm] = useState(false);
  const changed =
    name !== label.name || icon !== label.icon || allowsPossible !== label.allowsPossible;
  useHoldUpdate(changed);

  return (
    <li>
      <LabelIcon label={{ ...label, icon }} size={18} />
      <input
        className="input"
        aria-label={`Naam van ${label.name}`}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <IconSelect value={icon} onChange={setIcon} label={`Icoon van ${label.name}`} />
      <Switch label="Kan ook “mogelijk”" checked={allowsPossible} onChange={setAllowsPossible} />
      <button
        type="button"
        className="button small"
        disabled={!online || !changed}
        onClick={() => onSave({ name, icon, allowsPossible })}
      >
        Bewaar
      </button>
      <button
        type="button"
        className="link-button"
        disabled={!online}
        onClick={() => setConfirm(true)}
      >
        Verwijder
      </button>
      {confirm && (
        <ConfirmDialog
          title={`${label.name} verwijderen?`}
          body="Het label verdwijnt ook bij alle recepten die het hebben."
          confirm="Verwijder"
          danger
          onConfirm={() => {
            setConfirm(false);
            onDelete();
          }}
          onCancel={() => setConfirm(false)}
        />
      )}
    </li>
  );
}

function NewLabel({ online, onAdd }: { online: boolean; onAdd: (body: LabelInput) => void }) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("leaf");
  useHoldUpdate(name.trim() !== "");
  return (
    <form
      className="manage-new"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        onAdd({ name: name.trim(), icon, allowsPossible: false });
        setName("");
      }}
    >
      <input
        className="input"
        aria-label="Nieuw label"
        placeholder="Nieuw label"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <IconSelect value={icon} onChange={setIcon} label="Icoon van het nieuwe label" />
      <button type="submit" className="button small" disabled={!online || !name.trim()}>
        <Plus {...iconProps} size={16} />
        Label
      </button>
    </form>
  );
}
