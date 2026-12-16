-- Migration number: 0022
-- The moment of the day a chapter's recipes are for, so the dice in Inspiratie can pick for one
-- moment. New chapters are a meal unless an editor picks otherwise.
ALTER TABLE chapters ADD COLUMN moment TEXT NOT NULL DEFAULT 'maaltijd'
  CHECK (moment IN ('maaltijd', 'toetje', 'drankje', 'erbij'));

UPDATE chapters SET moment = 'toetje' WHERE slug = 'desserts';
UPDATE chapters SET moment = 'drankje' WHERE slug = 'dranken';
UPDATE chapters SET moment = 'erbij' WHERE slug = 'sauzen';
