-- Migration number: 0035
-- A fixed grocery's count for one week (TASK-103), on its line key ('f:<id>'); null keeps the
-- count from Mijn, or one pack.
ALTER TABLE shopping_marks ADD COLUMN count INTEGER CHECK (count BETWEEN 1 AND 99);
