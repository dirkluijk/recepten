-- Migration number: 0041
-- The last known availability of a Picnic product (TASK-117), as the "Naar Picnic" resolve read it
-- from Picnic's search. The list and the proposal show it without asking Picnic again; adding a
-- product known to be unavailable is refused until it is swapped or its line is taken off.
CREATE TABLE picnic_availability (
  product_id TEXT PRIMARY KEY,
  available INTEGER NOT NULL CHECK (available IN (0, 1)),
  checked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
