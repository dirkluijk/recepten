-- Migration number: 0028
-- The shopping list of a week (TASK-72). The list itself is not stored: it follows from the
-- recipes on the week menu. Stored are the household's settings and what editors did per week.

-- Ingredient names the household always has in the pantry: such lines go to "Even checken"
-- instead of on the list. A flag only, never a stock or an amount. `key` is the name in lower
-- case without what is between brackets ("bouillonblokje (kip)" is "bouillonblokje").
CREATE TABLE shopping_pantry (
  key TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO shopping_pantry (key) VALUES
  ('zout'), ('peper'), ('peper en zout'), ('zout en peper'),
  ('olie'), ('olijfolie'), ('zonnebloemolie'),
  ('suiker'), ('rietsuiker'), ('bloem'), ('tarwebloem'),
  ('bouillon'), ('bouillonblokje'), ('bouillonblokjes'),
  ('rijst'), ('couscous'),
  ('kaneel'), ('gemalen kaneel'), ('kurkuma'), ('komijn'), ('komijnzaad'), ('korianderzaad'),
  ('paprikapoeder'), ('gerookte paprikapoeder'), ('kerriepoeder'), ('chilipoeder'),
  ('chilivlokken'), ('cayennepeper'), ('knoflookpoeder'), ('uipoeder'), ('gemberpoeder'),
  ('nootmuskaat'), ('oregano'), ('tijm'), ('laurierblad'), ('laurierblaadjes'),
  ('garam masala'), ('ras el hanout'), ('italiaanse kruiden'), ('provençaalse kruiden'),
  ('mexicaanse kruiden'), ('mexicaanse kruidenmix'), ('nasikruiden');

-- Groceries bought every week, on top of each week's list.
CREATE TABLE shopping_fixed (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  count INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO shopping_fixed (name) VALUES ('eieren'), ('haverdrink'), ('kwark');

-- Per ISO week and line: taken off for this week, ticked while shopping, or a pantry line put on
-- this week's list. `key` is the line's key from the API ("n:<name>|<unit>" or "f:<id>").
CREATE TABLE shopping_marks (
  week TEXT NOT NULL,
  key TEXT NOT NULL,
  removed INTEGER NOT NULL DEFAULT 0,
  ticked INTEGER NOT NULL DEFAULT 0,
  added INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (week, key)
);
