import { createContext, type ReactNode, use, useCallback, useEffect, useState } from "react";
import type { Chapter, Label, Recipe, Unit } from "../../shared/types.ts";

export interface Book {
  chapters: Chapter[];
  labels: Label[];
  units: Unit[];
  recipes: Recipe[];
}

export type BookState =
  { status: "loading" } | { status: "error"; error: string } | ({ status: "ready" } & Book);

export const BookContext = createContext<BookState>({ status: "loading" });

/** Loads the book again, for example after an edit. */
export const BookReloadContext = createContext<() => Promise<void>>(async () => {});

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`${path} answered ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function fetchBook(): Promise<Book> {
  const [chapters, labels, units, recipes] = await Promise.all([
    getJson<Chapter[]>("/api/chapters"),
    getJson<Label[]>("/api/labels"),
    getJson<Unit[]>("/api/units"),
    getJson<Recipe[]>("/api/recipes"),
  ]);
  return { chapters, labels, units, recipes };
}

export function BookProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<BookState>({ status: "loading" });

  const reload = useCallback(async () => {
    setState({ status: "ready", ...(await fetchBook()) });
  }, []);

  useEffect(() => {
    let active = true;
    fetchBook()
      .then((book) => active && setState({ status: "ready", ...book }))
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: "error",
            error: error instanceof Error ? error.message : String(error),
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <BookContext value={state}>
      <BookReloadContext value={reload}>{children}</BookReloadContext>
    </BookContext>
  );
}

export function useBook(): BookState {
  return use(BookContext);
}

export function useReloadBook(): () => Promise<void> {
  return use(BookReloadContext);
}
