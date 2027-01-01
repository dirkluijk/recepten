-- Migration number: 0038
-- A fixed grocery's line key is 'f:<id>', and marks, week counts and Picnic cart claims hang on it.
-- Without AUTOINCREMENT SQLite can give a new grocery the id of the last one removed, which then
-- picks up the old one's marks (TASK-107). Rebuild with AUTOINCREMENT, keeping the ids, and start
-- the sequence above every id a key still refers to.
CREATE TABLE shopping_fixed_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  count INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO shopping_fixed_new (id, name, count, created_at)
SELECT id, name, count, created_at FROM shopping_fixed;
DROP TABLE shopping_fixed;
ALTER TABLE shopping_fixed_new RENAME TO shopping_fixed;

-- A placeholder row with the highest id any key refers to, removed again: AUTOINCREMENT remembers
-- it, so new groceries get higher ids. (Avoids writing sqlite_sequence directly.)
INSERT INTO shopping_fixed (id, name, created_at)
SELECT max(id), '(placeholder)', 'migration 0038' FROM (
  SELECT CAST(substr(key, 3) AS INTEGER) AS id FROM shopping_marks WHERE key LIKE 'f:%'
  UNION ALL SELECT CAST(substr(line_key, 3) AS INTEGER) FROM picnic_cart WHERE line_key LIKE 'f:%'
  UNION ALL SELECT CAST(substr(line_key, 3) AS INTEGER) FROM picnic_proposals WHERE line_key LIKE 'f:%'
)
HAVING max(id) IS NOT NULL
ON CONFLICT (id) DO NOTHING;
DELETE FROM shopping_fixed WHERE created_at = 'migration 0038';
