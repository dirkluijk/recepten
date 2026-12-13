-- Migration number: 0012
-- A dish remembers the list item it came from, for the planned state and what happens after the day.
ALTER TABLE menu_dishes ADD COLUMN source TEXT CHECK (source IN ('idea', 'easy', 'freezer'));
ALTER TABLE menu_dishes ADD COLUMN idea_id INTEGER REFERENCES menu_ideas (id) ON DELETE SET NULL;
ALTER TABLE menu_dishes ADD COLUMN freezer_id INTEGER REFERENCES freezer_items (id) ON DELETE SET NULL;

CREATE INDEX menu_dishes_idea ON menu_dishes (idea_id);
CREATE INDEX menu_dishes_freezer ON menu_dishes (freezer_id);

-- Days whose freezer dish already took one off the count, so saving a past day again or reading
-- the list again never counts it twice.
CREATE TABLE freezer_used (
  freezer_id INTEGER NOT NULL REFERENCES freezer_items (id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  PRIMARY KEY (freezer_id, date)
);
