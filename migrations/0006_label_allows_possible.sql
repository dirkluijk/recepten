-- Migration number: 0006
-- Only some labels can be "mogelijk" (vegan mogelijk, alcoholvrij mogelijk).
ALTER TABLE labels ADD COLUMN allows_possible INTEGER NOT NULL DEFAULT 0 CHECK (allows_possible IN (0, 1));
UPDATE labels SET allows_possible = 1 WHERE slug IN ('vegan', 'alcoholvrij');
