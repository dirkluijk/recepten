-- Migration number: 0011
-- Private lists next to the week menu: ideas to try, easy dishes without a recipe, and the freezer.
CREATE TABLE menu_ideas (
  id INTEGER PRIMARY KEY,
  -- 'idea' is tried once; 'easy' is a standing list.
  kind TEXT NOT NULL CHECK (kind IN ('idea', 'easy')),
  text TEXT NOT NULL,
  url TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by TEXT
);

CREATE TABLE freezer_items (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  count INTEGER CHECK (count >= 1),
  unit TEXT,
  -- Set aside for one person, shown as a group of its own; null is for everyone.
  for_whom TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_by TEXT
);
