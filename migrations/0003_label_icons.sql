-- Migration number: 0003
-- Label icons become Lucide icon names, and the quick label gets its final name.
UPDATE labels SET icon = 'beef' WHERE slug = 'vlees';
UPDATE labels SET icon = 'feather' WHERE slug = 'mager';
UPDATE labels SET icon = 'zap', name = 'Snel & makkelijk' WHERE slug = 'snel';
UPDATE labels SET icon = 'wine-off' WHERE slug = 'alcoholvrij';

-- Order from the design: the quick label first, then vegan.
UPDATE labels SET position = 1 WHERE slug = 'snel';
UPDATE labels SET position = 2 WHERE slug = 'vegan';
UPDATE labels SET position = 3 WHERE slug = 'groenten';
UPDATE labels SET position = 4 WHERE slug = 'vlees';
UPDATE labels SET position = 5 WHERE slug = 'mager';
UPDATE labels SET position = 6 WHERE slug = 'alcoholvrij';
