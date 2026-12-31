-- Migration number: 0033
-- Whether the household makes a linked recipe itself or buys it ready-made (TASK-99). Only means
-- something on a row that links to a recipe; 'make' by default. On the week's shopping list a make
-- link brings the linked recipe's ingredients instead of the row.
ALTER TABLE ingredients ADD COLUMN recipe_mode TEXT NOT NULL DEFAULT 'make'
  CHECK (recipe_mode IN ('make', 'buy'));

-- Per week a link can be switched (key 'r:<dish slug>:<linked recipe slug>'); null keeps the row's own.
ALTER TABLE shopping_marks ADD COLUMN mode TEXT CHECK (mode IN ('make', 'buy'));
