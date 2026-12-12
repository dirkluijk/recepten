-- Migration number: 0010
-- A hint per weekday in the week menu (ISO weekday: 1 = Monday). No row or no name: no theme.
CREATE TABLE day_themes (
  weekday INTEGER PRIMARY KEY CHECK (weekday BETWEEN 1 AND 7),
  emoji TEXT,
  name TEXT NOT NULL
);

INSERT INTO day_themes (weekday, emoji, name) VALUES
  (2, '🧩', 'Vergeten of makkelijk'),
  (3, '✨', 'Nieuw recept'),
  (4, '🐟', 'Visdag'),
  (7, '🍨', 'Toetjesdag');
