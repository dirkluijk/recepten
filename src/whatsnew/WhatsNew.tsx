import { Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useEditor } from "../auth/editor.tsx";
import { iconProps } from "../components/icons.ts";
import { MenuRow } from "../components/MenuRow.tsx";
import { TabBar } from "../components/TabBar.tsx";
import { TopBar } from "../components/TopBar.tsx";
import {
  changelog,
  dismissNewsCard,
  hasUnseen,
  markSeen,
  showNewsCard,
  spotlight,
} from "./changelog.ts";

const dayFormat = new Intl.DateTimeFormat("nl-NL", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

function dayTitle(date: string) {
  const text = dayFormat.format(new Date(`${date}T12:00:00`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function WhatsNewPage() {
  useEffect(() => {
    markSeen();
    const previous = document.title;
    document.title = "Wat is er nieuw · Ons receptenboek";
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="page">
      <TopBar />
      <main className="whats-new">
        <h1>Wat is er nieuw</h1>
        {changelog.map((day) => (
          <section key={day.date} aria-labelledby={`day-${day.date}`}>
            <h2 id={`day-${day.date}`}>{dayTitle(day.date)}</h2>
            <ul>
              {day.items.map((item) => (
                <li key={item.text}>
                  <time dateTime={`${day.date}T${item.time}`}>{item.time}</time>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
      <TabBar />
    </div>
  );
}

/** Small accent dot while there is news the reader has not opened yet. */
export function NewsDot() {
  const [unseen] = useState(hasUnseen);
  if (!unseen) return null;
  return <span className="news-dot" role="img" aria-label="nieuw" />;
}

/** The same dot on an avatar, where the button keeps its own name. */
export function AvatarDot() {
  const [unseen] = useState(hasUnseen);
  if (!unseen) return null;
  return <span className="news-dot avatar-dot" data-news="" aria-hidden="true" />;
}

/** Once per spotlight, on top of the book and the week menu, for editors with unread news. */
export function NewsCard() {
  const { status } = useEditor();
  const [shown, setShown] = useState(showNewsCard);
  if (status !== "editor" || !shown) return null;
  return (
    <aside className="news-card" aria-label="Nieuw in de app">
      <Link to="/wat-is-er-nieuw" className="news-card-link">
        <Sparkles {...iconProps} size={16} />
        <span>
          Nieuw: {spotlight.text} <span aria-hidden="true">·</span> <b>Bekijk</b>
        </span>
      </Link>
      <button
        type="button"
        className="icon-button"
        aria-label="Sluit"
        title="Sluit"
        onClick={() => {
          dismissNewsCard();
          setShown(false);
        }}
      >
        <X {...iconProps} size={16} />
      </button>
    </aside>
  );
}

/** Plain text link, for the overview footer. */
export function WhatsNewLink() {
  return (
    <Link to="/wat-is-er-nieuw" className="whats-new-link">
      Wat is er nieuw
      <NewsDot />
    </Link>
  );
}

/** Row for the Over de app group on Mijn. */
export function WhatsNewRow() {
  return (
    <MenuRow
      to="/wat-is-er-nieuw"
      icon={Sparkles}
      title={
        <>
          Wat is er nieuw <NewsDot />
        </>
      }
      sub="Wat er de laatste dagen veranderd is"
    />
  );
}
