-- Migration number: 0032
-- What went into the household's Picnic cart per ISO week and shopping line (TASK-97), so a second
-- tap adds nothing twice and every editor sees "In je Picnic-mandje". A line is claimed as 'adding'
-- before the call to Picnic and becomes 'added' once Picnic took it. Only an add that Picnic
-- refused frees the line. 'unknown' is an add whose answer never came; it, like an 'adding' claim
-- older than two minutes, is only added again when an editor asks for it.
CREATE TABLE picnic_cart (
  week TEXT NOT NULL,
  line_key TEXT NOT NULL,
  product_id TEXT NOT NULL,
  count INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('adding', 'added', 'unknown')),
  added_by TEXT NOT NULL,
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (week, line_key)
);

-- The product the "Naar Picnic" preview proposed per week and line (the only one bought before, or
-- a guess). Adding takes only that product or the line's remembered choice.
CREATE TABLE picnic_proposals (
  week TEXT NOT NULL,
  line_key TEXT NOT NULL,
  product_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (week, line_key)
);
