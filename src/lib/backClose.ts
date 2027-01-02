import { useEffect, useRef } from "react";

/*
 * TASK-119: the browser's or Android's Vorige closes the open sheet or dialog instead of leaving
 * the page. Every open layer owns one history entry on top of the page's own, marked with its
 * depth in `history.state.sheet`; the entries carry the page's router key and index, so the router
 * sees no navigation.
 *
 * - Vorige lands on a lower depth: the layers above it close, top first.
 * - A layer closed another way (cross, swipe, Escape, an action) takes its entry back with
 *   history.go; router pushes in the meantime wait until that is done, so nothing is lost.
 * - An entry left behind (a sheet closed by leaving the page, or a reload) has no layer. Landing
 *   on it walks on in the same direction, so it never becomes an extra step, also not for the
 *   in-app back helper.
 */

interface Layer {
  close: () => void;
}

interface Mark {
  idx: number;
  depth: number;
}

const stack: Layer[] = [];
/** What a history.go we started is for: our own bookkeeping, or walking past a stale entry. */
let pending: "own" | "skip" | null = null;
let scheduled = false;
let last: Mark = { idx: 0, depth: 0 };
const waiting: (() => void)[] = [];
let installed = false;

const depthOf = (state: unknown) => {
  const sheet = (state as { sheet?: unknown } | null)?.sheet;
  return typeof sheet === "number" ? sheet : 0;
};

const markOf = (state: unknown): Mark => {
  const idx = (state as { idx?: unknown } | null)?.idx;
  return { idx: typeof idx === "number" ? idx : 0, depth: depthOf(state) };
};

let push: History["pushState"] = () => {};

function reconcile() {
  scheduled = false;
  if (pending) return;
  const actual = depthOf(history.state);
  const wanted = stack.length;
  if (wanted > actual) {
    for (let depth = actual + 1; depth <= wanted; depth += 1) {
      push({ ...(history.state ?? {}), sheet: depth }, "");
    }
    last = markOf(history.state);
  } else if (wanted < actual) {
    pending = "own";
    history.go(wanted - actual);
  }
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(reconcile);
}

function onPop(event: PopStateEvent) {
  const mark = markOf(event.state);
  const before = last;
  last = mark;

  if (pending === "own") {
    // Our own step back: the page did not change, so the router need not hear of it.
    pending = null;
    event.stopImmediatePropagation();
    for (const call of waiting.splice(0)) call();
    reconcile();
    return;
  }
  if (pending === "skip") {
    // Landed past a stale entry: the router hears this one, it is the real move.
    pending = null;
    for (const call of waiting.splice(0)) call();
    return;
  }

  if (mark.depth < stack.length && mark.idx === before.idx) {
    // Vorige with a layer open: close what is above, the top one first.
    event.stopImmediatePropagation();
    for (const layer of stack.splice(mark.depth).reverse()) layer.close();
    return;
  }

  if (mark.depth > stack.length) {
    // A stale entry: walk on in the direction of the step, so it is never a step of its own.
    event.stopImmediatePropagation();
    const back = mark.idx < before.idx || (mark.idx === before.idx && mark.depth < before.depth);
    pending = "skip";
    history.go(back ? stack.length - mark.depth : 1);
  }
}

/** Once, before the router: our listener has to come first to keep our own steps from it. */
export function installBackClose() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);
  push = original;
  // A router push or replace while our step back is under way waits for it, so it is not undone.
  const pushed = (...args: Parameters<History["pushState"]>) => {
    original(...args);
    last = markOf(history.state);
  };
  const replaced = (...args: Parameters<History["replaceState"]>) => {
    replace(...args);
    last = markOf(history.state);
  };
  history.pushState = (...args: Parameters<History["pushState"]>) => {
    if (pending) waiting.push(() => pushed(...args));
    else pushed(...args);
  };
  history.replaceState = (...args: Parameters<History["replaceState"]>) => {
    if (pending) waiting.push(() => replaced(...args));
    else replaced(...args);
  };
  window.addEventListener("popstate", onPop, true);
  last = markOf(history.state);
  // After a reload no layer is open: step off entries that were left behind.
  const depth = depthOf(history.state);
  if (depth > 0) {
    pending = "skip";
    history.go(-depth);
  }
}

/**
 * Lets Vorige close a sheet or dialog while `open`. `close` is what the cross does; closing any
 * other way needs nothing extra.
 */
export function useBackClose(close: () => void, open = true) {
  const latest = useRef(close);
  latest.current = close;

  useEffect(() => {
    if (!open) return;
    installBackClose();
    const layer: Layer = { close: () => latest.current() };
    stack.push(layer);
    schedule();
    return () => {
      const index = stack.indexOf(layer);
      if (index === -1) return;
      stack.splice(index, 1);
      schedule();
    };
  }, [open]);
}

/** For tests: how many layers are open. */
export const openLayers = () => stack.length;
