import { Sparkles, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link } from "react-router";
import { useEditor } from "../auth/editor.tsx";
import { iconProps } from "../components/icons.ts";
import { MenuRow } from "../components/MenuRow.tsx";
import { TabBar } from "../components/TabBar.tsx";
import { TopBar } from "../components/TopBar.tsx";
import {
  changelog,
  countUnseen,
  dismissNewsCard,
  hasUnseen,
  itemId,
  markRead,
  openNews,
  showNewsCard,
  spotlight,
  subscribeNews,
} from "./changelog.ts";

/** How long a new line stays in view before it counts as read. */
const readAfter = 1000;

const useUnseen = () => useSyncExternalStore(subscribeNews, hasUnseen, () => false);
const useUnseenCount = () => useSyncExternalStore(subscribeNews, countUnseen, () => 0);

/** The lines that are still new on this device; each one is read after a second in view. */
function useUnreadLines() {
  const [unread, setUnread] = useState<Set<string>>(() => new Set());
  const [ever, setEver] = useState<Set<string>>(() => new Set());
  const observer = useRef<IntersectionObserver | null>(null);
  const timers = useRef(new Map<Element, ReturnType<typeof setTimeout>>());

  useLayoutEffect(() => {
    const opened = openNews();
    setUnread(new Set(opened));
    setEver(new Set(opened));
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const pending = timers.current;
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const element = entry.target as HTMLElement;
          const id = element.dataset.id;
          if (!id) continue;
          const timer = pending.get(element);
          if (entry.isIntersecting && !timer) {
            pending.set(
              element,
              setTimeout(() => {
                pending.delete(element);
                seen.unobserve(element);
                markRead(id);
                setUnread((current) => {
                  const next = new Set(current);
                  next.delete(id);
                  return next;
                });
              }, readAfter),
            );
          } else if (!entry.isIntersecting && timer) {
            clearTimeout(timer);
            pending.delete(element);
          }
        }
      },
      // The bottom strip is under the tab bar on a phone.
      { threshold: 0.6, rootMargin: "0px 0px -80px 0px" },
    );
    observer.current = seen;
    return () => {
      seen.disconnect();
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  const watch = useCallback((element: HTMLElement | null) => {
    if (element) observer.current?.observe(element);
  }, []);

  return { unread, ever, watch };
}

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
  const { unread, ever, watch } = useUnreadLines();
  useEffect(() => {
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
              {day.items.map((item) => {
                const id = itemId(day.date, item);
                return (
                  <li
                    key={item.text}
                    data-id={id}
                    data-unread={unread.has(id) || undefined}
                    ref={ever.has(id) && unread.has(id) ? watch : undefined}
                  >
                    {ever.has(id) &&
                      (unread.has(id) ? (
                        <span className="news-dot item-dot" role="img" aria-label="nieuw" />
                      ) : (
                        <span className="news-dot item-dot" aria-hidden="true" />
                      ))}
                    <time dateTime={`${day.date}T${item.time}`}>{item.time}</time>
                    <span>{item.text}</span>
                  </li>
                );
              })}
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
  const unseen = useUnseen();
  if (!unseen) return null;
  return <span className="news-dot" role="img" aria-label="nieuw" />;
}

/** The same dot on an avatar, where the button keeps its own name. */
export function AvatarDot() {
  const unseen = useUnseen();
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
        <span className="news-card-text">Nieuw: {spotlight.text}</span>
        <b>Bekijk</b>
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

/** On top of Mijn while there is unread news, so it is not only at the bottom of the page. */
export function WhatsNewTop() {
  const count = useUnseenCount();
  if (count === 0) return null;
  return (
    <ul className="news-top">
      <MenuRow
        to="/wat-is-er-nieuw"
        icon={Sparkles}
        title={
          <>
            Nieuw in de app <NewsDot />
          </>
        }
        sub={count === 1 ? "1 update" : `${count} updates`}
      />
    </ul>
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
