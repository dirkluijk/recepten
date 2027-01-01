-- Migration number: 0040
-- The number of eaters a planned dish is made for (TASK-114); null makes the whole recipe. The
-- shopping list scales the dish's ingredients by it.
ALTER TABLE menu_dishes ADD COLUMN servings INTEGER CHECK (servings BETWEEN 1 AND 50);
