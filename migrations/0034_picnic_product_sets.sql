-- Migration number: 0034
-- A remembered Picnic choice becomes a set of one to ten products (TASK-101), such as paprika,
-- courgette and onions for "groente". picnic_products keeps who chose and when, per name;
-- picnic_product_items holds the products in order, each with a count (null: rounded from the
-- shopping line). Existing choices become a set of one.
CREATE TABLE picnic_product_items (
  key TEXT NOT NULL REFERENCES picnic_products (key) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  name TEXT NOT NULL,
  brand TEXT,
  quantity TEXT NOT NULL,
  count INTEGER CHECK (count BETWEEN 1 AND 99),
  PRIMARY KEY (key, position)
);

INSERT INTO picnic_product_items (key, position, product_id, name, brand, quantity, count)
SELECT key, 0, product_id, name, brand, quantity, NULL FROM picnic_products;

ALTER TABLE picnic_products DROP COLUMN product_id;
ALTER TABLE picnic_products DROP COLUMN name;
ALTER TABLE picnic_products DROP COLUMN brand;
ALTER TABLE picnic_products DROP COLUMN quantity;

-- The cart claim is per week, line and product, so each product of a line is added once.
CREATE TABLE picnic_cart_new (
  week TEXT NOT NULL,
  line_key TEXT NOT NULL,
  product_id TEXT NOT NULL,
  count INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('adding', 'added', 'unknown')),
  added_by TEXT NOT NULL,
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (week, line_key, product_id)
);
INSERT INTO picnic_cart_new SELECT week, line_key, product_id, count, state, added_by, added_at
FROM picnic_cart;
DROP TABLE picnic_cart;
ALTER TABLE picnic_cart_new RENAME TO picnic_cart;
