-- Migration number: 0013
-- How many of a freezer item a dish uses (2 of "Erwtensoep · 2 porties"); null counts as one.
ALTER TABLE menu_dishes ADD COLUMN amount INTEGER CHECK (amount >= 1);
