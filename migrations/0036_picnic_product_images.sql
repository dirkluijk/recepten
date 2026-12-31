-- Migration number: 0036
-- A small photo of a chosen Picnic product on the shopping list (TASK-105). Only Picnic's image id
-- is kept, never a file; the URL on Picnic's own host is made again when reading.
ALTER TABLE picnic_product_items ADD COLUMN image_id TEXT;
