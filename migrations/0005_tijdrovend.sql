-- Migration number: 0005
-- Back to the book's own label: "Tijdrovend" instead of the inverted "Snel & makkelijk".
-- The old assignments meant the opposite, so they are dropped instead of carried over.
DELETE FROM recipe_labels WHERE label_id = (SELECT id FROM labels WHERE slug = 'snel');
UPDATE labels SET slug = 'tijdrovend', name = 'Tijdrovend', icon = 'timer' WHERE slug = 'snel';

-- The book's order.
UPDATE labels SET position = 1 WHERE slug = 'groenten';
UPDATE labels SET position = 2 WHERE slug = 'vlees';
UPDATE labels SET position = 3 WHERE slug = 'vegan';
UPDATE labels SET position = 4 WHERE slug = 'mager';
UPDATE labels SET position = 5 WHERE slug = 'tijdrovend';
UPDATE labels SET position = 6 WHERE slug = 'alcoholvrij';
