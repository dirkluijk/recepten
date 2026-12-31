-- Migration number: 0031
-- The Picnic product the household chose for an ingredient name (TASK-96), reused in later weeks.
-- `key` is the name in lower case without what is between brackets, as for the pantry and the
-- kind of product. Product ids are Picnic's own and can go stale; the app checks them again when
-- it uses them. No images are kept.
CREATE TABLE picnic_products (
  key TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  name TEXT NOT NULL,
  brand TEXT,
  quantity TEXT NOT NULL,
  chosen_by TEXT NOT NULL,
  chosen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
