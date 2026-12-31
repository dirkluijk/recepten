-- Migration number: 0032
-- What went into the household's Picnic cart per ISO week and shopping line (TASK-97), so a second
-- tap adds nothing twice and every editor sees "In je Picnic-mandje". A line is claimed as 'adding'
-- before the call to Picnic and becomes 'added' after it; a failed add removes the claim. A claim
-- left behind by a call that never finished can be taken over after two minutes.
CREATE TABLE picnic_cart (
  week TEXT NOT NULL,
  line_key TEXT NOT NULL,
  product_id TEXT NOT NULL,
  count INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('adding', 'added')),
  added_by TEXT NOT NULL,
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (week, line_key)
);
