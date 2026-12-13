import { ChevronRight, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { iconProps } from "../components/icons.ts";
import { TabBar } from "../components/TabBar.tsx";
import { TopBar } from "../components/TopBar.tsx";
import { changelog, hasUnseen, markSeen } from "./changelog.ts";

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

/** Plain text link, for the overview footer. */
export function WhatsNewLink() {
  return (
    <Link to="/wat-is-er-nieuw" className="whats-new-link">
      Wat is er nieuw
      <NewsDot />
    </Link>
  );
}

/** Row for /beheer, in the style of the account row. */
export function WhatsNewRow() {
  return (
    <Link to="/wat-is-er-nieuw" className="account-row">
      <Sparkles {...iconProps} size={24} />
      <span className="account-row-text">
        <span className="account-row-title">
          Wat is er nieuw <NewsDot />
        </span>{" "}
        <span className="account-row-sub">Wat er de laatste dagen veranderd is</span>
      </span>
      <ChevronRight {...iconProps} size={18} />
    </Link>
  );
}
