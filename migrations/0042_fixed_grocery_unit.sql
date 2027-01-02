-- Migration number: 0042
-- The unit of a fixed grocery's count (TASK-115): a unit name from `units` ('stuk', 'pak'). Null
-- counts packs, as before; without a count there is no unit.
ALTER TABLE shopping_fixed ADD COLUMN unit TEXT;
