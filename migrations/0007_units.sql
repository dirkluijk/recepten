-- Migration number: 0007
-- Units become a managed list. ingredients.unit keeps the singular name of a unit (NULL is "geen");
-- renaming a unit updates the ingredients in the same batch (worker/db/units.ts).
CREATE TABLE units (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  plural TEXT NOT NULL,
  kind TEXT CHECK (kind IS NULL OR kind IN ('gewicht', 'volume', 'stuk')),
  position INTEGER NOT NULL
);

INSERT INTO units (name, plural, kind, position) VALUES
  ('g', 'g', 'gewicht', 1),
  ('el', 'el', 'volume', 2),
  ('tl', 'tl', 'volume', 3),
  ('ml', 'ml', 'volume', 4),
  ('stuk', 'stuks', 'stuk', 5),
  ('bol', 'bollen', 'stuk', 6),
  ('teen', 'tenen', 'stuk', 7),
  ('kg', 'kg', 'gewicht', 8),
  ('l', 'l', 'volume', 9),
  ('cm', 'cm', NULL, 10),
  ('blik', 'blikken', 'stuk', 11),
  ('pot', 'potten', 'stuk', 12),
  ('zak', 'zakken', 'stuk', 13),
  ('pak', 'pakken', 'stuk', 14),
  ('plak', 'plakken', 'stuk', 15),
  ('bosje', 'bosjes', 'stuk', 16),
  ('stengel', 'stengels', 'stuk', 17),
  ('takje', 'takjes', 'stuk', 18),
  ('blad', 'blaadjes', 'stuk', 19),
  ('stronk', 'stronken', 'stuk', 20),
  ('scheut', 'scheuten', NULL, 21),
  ('snuf', 'snuf', NULL, 22),
  ('glas', 'glazen', NULL, 23),
  ('fles', 'flessen', NULL, 24),
  ('kom', 'kommen', NULL, 25),
  ('hand', 'handen', NULL, 26);

-- The book used plurals and diminutives; every ingredient gets the singular name of its unit.
UPDATE ingredients SET unit = 'g' WHERE unit = 'gr';
UPDATE ingredients SET unit = 'bol' WHERE unit IN ('bollen', 'bolletje', 'bolletjes');
UPDATE ingredients SET unit = 'teen' WHERE unit IN ('tenen', 'teentje', 'teentjes');
UPDATE ingredients SET unit = 'stuk' WHERE unit IN ('st', 'stuks');
UPDATE ingredients SET unit = 'zak' WHERE unit IN ('zakje', 'zakjes', 'zakken');
UPDATE ingredients SET unit = 'pot' WHERE unit IN ('potje', 'potjes', 'potten');
UPDATE ingredients SET unit = 'plak' WHERE unit IN ('plakje', 'plakjes', 'plakken');
UPDATE ingredients SET unit = 'blad' WHERE unit IN ('blaadje', 'blaadjes');
UPDATE ingredients SET unit = 'snuf' WHERE unit IN ('snufje', 'snufjes');
UPDATE ingredients SET unit = 'scheut' WHERE unit IN ('scheutje', 'scheutjes');
UPDATE ingredients SET unit = 'stronk' WHERE unit = 'stronken';

-- Any other unit still in use (such as 'mg') becomes a unit of its own, so nothing is lost.
INSERT INTO units (name, plural, kind, position)
SELECT DISTINCT unit, unit, NULL, 100 FROM ingredients
WHERE unit IS NOT NULL AND unit NOT IN (SELECT name FROM units);
