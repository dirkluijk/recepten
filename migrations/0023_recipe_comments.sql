-- Migration number: 0023
-- A small log per recipe for editors: when they ate it, an optional reaction and a text. Only
-- editors read these; public comments get their own view later, until then all are private.
CREATE TABLE recipe_comments (
  id INTEGER PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  author TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  eaten_on TEXT NOT NULL CHECK (date(eaten_on) = eaten_on),
  reaction TEXT CHECK (reaction IS NULL OR reaction IN ('😋', '👍', '🤔')),
  text TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX recipe_comments_recipe ON recipe_comments (recipe_id, eaten_on);
