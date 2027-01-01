-- Migration number: 0039
-- A remembered product sold per piece: the weight of one piece in grams, set by an editor
-- (TASK-113). Null uses a guess from the pack text or a table of vegetables and fruit.
ALTER TABLE picnic_product_items ADD COLUMN piece_grams INTEGER CHECK (piece_grams BETWEEN 1 AND 5000);
