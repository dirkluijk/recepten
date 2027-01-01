-- Migration number: 0037
-- "Vervang wat de app eerder toevoegde" (TASK-110): a claim the app took out of the basket again is
-- 'removed'; one whose remove got no clear answer is 'removing' and is never removed again blindly.
-- 'ordered': added before the household's last Picnic order, so part of that order. 'gone': no
-- longer in the basket when it was read. Neither counts as the app's anymore; both can be added again.
CREATE TABLE picnic_cart_new (
  week TEXT NOT NULL,
  line_key TEXT NOT NULL,
  product_id TEXT NOT NULL,
  count INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('adding', 'added', 'unknown', 'removing', 'removed', 'ordered', 'gone')),
  added_by TEXT NOT NULL,
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (week, line_key, product_id)
);
INSERT INTO picnic_cart_new SELECT week, line_key, product_id, count, state, added_by, added_at
FROM picnic_cart;
DROP TABLE picnic_cart;
ALTER TABLE picnic_cart_new RENAME TO picnic_cart;
