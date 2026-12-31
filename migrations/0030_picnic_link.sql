-- Migration number: 0030
-- The household's one link to its Picnic account (TASK-95). One row at most. The password is
-- never stored; the auth key Picnic gives is kept encrypted (AES-GCM under the Worker secret
-- PICNIC_KEY_SECRET), with its IV. `state` is 'code' while Picnic waits for the SMS code (until
-- `pending_until`), 'linked' after that, and 'expired' when Picnic no longer takes the key.
CREATE TABLE picnic_link (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  state TEXT NOT NULL CHECK (state IN ('code', 'linked', 'expired')),
  auth_key TEXT,
  auth_iv TEXT,
  -- The device id sent to Picnic, random per link, so the code and later calls come from one device.
  device_id TEXT NOT NULL,
  email TEXT,
  linked_by TEXT,
  linked_at TEXT,
  pending_until TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
