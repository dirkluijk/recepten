-- Migration number: 0016
-- Pinned ideas come first in Inspiratie and in the planner's suggestions; null is not pinned.
ALTER TABLE menu_ideas ADD COLUMN pinned_at TEXT;
