-- Migration number: 0026
-- Where a recipe came from, such as the page it was imported from (TASK-89); null when unknown.
-- Only the link is kept: nothing of the source page, and never its images.
ALTER TABLE recipes ADD COLUMN source_url TEXT;
