-- Migration number: 0002
-- Recipe book schema: chapters, labels, recipes with labels, ingredient groups, ingredients and steps.

CREATE TABLE chapters (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  position INTEGER NOT NULL
);

CREATE TABLE labels (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  position INTEGER NOT NULL
);

CREATE TABLE recipes (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  chapter_id INTEGER NOT NULL REFERENCES chapters (id),
  number INTEGER,
  country_code TEXT CHECK (country_code IS NULL OR length(country_code) = 2),
  servings_min INTEGER CHECK (servings_min IS NULL OR servings_min > 0),
  servings_max INTEGER CHECK (servings_max IS NULL OR servings_max >= servings_min),
  note TEXT,
  photo_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX recipes_chapter ON recipes (chapter_id, number);

CREATE TABLE recipe_labels (
  recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  label_id INTEGER NOT NULL REFERENCES labels (id) ON DELETE CASCADE,
  possible INTEGER NOT NULL DEFAULT 0 CHECK (possible IN (0, 1)),
  PRIMARY KEY (recipe_id, label_id)
);

CREATE TABLE ingredient_groups (
  id INTEGER PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT
);

CREATE INDEX ingredient_groups_recipe ON ingredient_groups (recipe_id, position);

-- An ingredient without amount_min is free text ("zout naar smaak").
CREATE TABLE ingredients (
  id INTEGER PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES ingredient_groups (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  amount_min REAL CHECK (amount_min IS NULL OR amount_min >= 0),
  amount_max REAL CHECK (amount_max IS NULL OR (amount_min IS NOT NULL AND amount_max >= amount_min)),
  unit TEXT,
  name TEXT NOT NULL,
  note TEXT
);

CREATE INDEX ingredients_group ON ingredients (group_id, position);

CREATE TABLE steps (
  id INTEGER PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  text TEXT NOT NULL
);

CREATE INDEX steps_recipe ON steps (recipe_id, position);

INSERT INTO chapters (slug, name, color, position) VALUES
  ('hoofdgerechten', 'Hoofdgerechten', 'terracotta', 1),
  ('soepen', 'Soepen', 'saffron', 2),
  ('sauzen', 'Sauzen', 'herb', 3),
  ('desserts', 'Desserts', 'plum', 4),
  ('dranken', 'Dranken', 'teal', 5);

INSERT INTO labels (slug, name, icon, position) VALUES
  ('groenten', 'Groenten', 'leaf', 1),
  ('vlees', 'Vlees', 'meat', 2),
  ('vegan', 'Vegan', 'sprout', 3),
  ('mager', 'Mager', 'light', 4),
  ('snel', 'Snel/makkelijk', 'clock', 5),
  ('alcoholvrij', 'Alcoholvrij', 'glass', 6);
