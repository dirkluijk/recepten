-- Migration number: 0014
-- Freezer reminders: one Web Push subscription per editor and device. The endpoint is a secret
-- capability URL of the push service, so it never leaves the editor-only API.
CREATE TABLE push_subscriptions (
  id INTEGER PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  -- 'evening' looks at tomorrow's menu, 'morning' at today's; the hour is Europe/Amsterdam time.
  mode TEXT NOT NULL CHECK (mode IN ('evening', 'morning')),
  hour INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_sent_at TEXT,
  -- Menu date and mode of the last reminder ("2026-12-14 evening"), so one is never sent twice.
  last_sent_key TEXT
);

CREATE INDEX push_subscriptions_user ON push_subscriptions (user_id);
