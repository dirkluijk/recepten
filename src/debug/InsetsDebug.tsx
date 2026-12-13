import { useEffect, useState } from "react";
import { useLocation } from "react-router";

// Temporary: ?debug=insets shows the live safe area values to find why the tab bar on the
// overview slides under Android's navigation bar. ?debug=off turns it off again.
const key = "recepten-debug-insets";

function enabled(search: string): boolean {
  const debug = new URLSearchParams(search).get("debug");
  if (debug === "insets") sessionStorage.setItem(key, "1");
  if (debug === "off") sessionStorage.removeItem(key);
  return sessionStorage.getItem(key) === "1";
}

/**
 * Reads env() through the width of a hidden absolute probe; a padding on a fixed element would be
 * the pattern that makes Chrome keep its chin, and change what we try to measure.
 */
function probe(value: string): string {
  const element = document.createElement("div");
  element.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;height:0;width:${value}`;
  document.body.append(element);
  const width = getComputedStyle(element).width;
  element.remove();
  return width;
}

function read(): [string, string][] {
  const bar = document.querySelector(".tabbar")?.getBoundingClientRect();
  const viewport = window.visualViewport;
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const chrome = /Chrome\/([\d.]+)/.exec(navigator.userAgent)?.[1] ?? "none";
  return [
    ["safe-area-inset-bottom", probe("env(safe-area-inset-bottom, -1px)")],
    ["safe-area-max-inset-bottom", probe("env(safe-area-max-inset-bottom, -1px)")],
    ["--safe-bottom-max", probe("var(--safe-bottom-max)")],
    ["innerHeight", String(window.innerHeight)],
    [
      "visualViewport",
      viewport ? `${Math.round(viewport.height)} @ ${Math.round(viewport.offsetTop)}` : "none",
    ],
    [
      "scrollY / scrollHeight",
      `${Math.round(window.scrollY)} / ${document.documentElement.scrollHeight}`,
    ],
    ["display-mode", standalone ? "standalone" : "browser"],
    ["Chrome", chrome],
    [
      "tabbar",
      bar
        ? `top ${Math.round(bar.top)} bottom ${Math.round(bar.bottom)} h ${Math.round(bar.height)}`
        : "none",
    ],
  ];
}

export function InsetsDebug() {
  const { search, pathname } = useLocation();
  const [on, setOn] = useState(() => enabled(search));
  const [values, setValues] = useState<[string, string][]>([]);

  useEffect(() => {
    setOn(enabled(search));
  }, [search]);

  useEffect(() => {
    if (!on) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setValues(read()));
    };
    update();
    const timer = window.setInterval(update, 500);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [on, pathname]);

  if (!on) return null;
  return (
    <div className="insets-debug" role="status" aria-label="Insets debug">
      <b>{pathname}</b>
      {(values.length > 0 ? values : read()).map(([name, value]) => (
        <div key={name}>
          {name}: {value}
        </div>
      ))}
    </div>
  );
}
