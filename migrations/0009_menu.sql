-- Migration number: 0009
-- The private week menu of the editors. A day without a row is "everyone home, nothing planned".
CREATE TABLE menu_days (
  date TEXT PRIMARY KEY,
  -- JSON array of household members (editor e-mail addresses) who do not eat at home that day.
  -- Storing who is away keeps a new member at home on older days.
  away TEXT NOT NULL DEFAULT '[]',
  guests INTEGER NOT NULL DEFAULT 0 CHECK (guests BETWEEN 0 AND 20),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by TEXT
);

-- A recipe dish keeps the recipe title in text, so the history still reads after a delete.
CREATE TABLE menu_dishes (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL REFERENCES menu_days (date) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  recipe_id INTEGER REFERENCES recipes (id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  url TEXT
);

CREATE INDEX menu_dishes_date ON menu_dishes (date, position);
CREATE INDEX menu_dishes_recipe ON menu_dishes (recipe_id);
