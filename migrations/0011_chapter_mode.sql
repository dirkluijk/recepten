-- Migration number: 0011
-- What you do with a chapter's recipes, for the button on the recipe page and the words in cook mode.
ALTER TABLE chapters ADD COLUMN mode TEXT NOT NULL DEFAULT 'bereiden'
  CHECK (mode IN ('koken', 'bakken', 'bereiden', 'mixen'));

UPDATE chapters SET mode = 'koken' WHERE slug IN ('hoofdgerechten', 'soepen', 'sauzen');
UPDATE chapters SET mode = 'mixen' WHERE slug = 'dranken';
