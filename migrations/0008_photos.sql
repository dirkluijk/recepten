-- Migration number: 0008
-- Where a recipe photo comes from: 'upload' or the Workers AI model id that made it.
ALTER TABLE recipes ADD COLUMN photo_source TEXT;

-- Estimated Workers AI neurons used per UTC day, to stay inside the free daily allocation.
CREATE TABLE ai_usage (
  day TEXT PRIMARY KEY,
  neurons REAL NOT NULL DEFAULT 0
);
