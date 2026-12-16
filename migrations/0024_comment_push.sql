-- Migration number: 0024
-- A push to the other editors when someone writes a comment on a recipe, switchable per device.
-- On by default, also for the devices that already have a subscription.
ALTER TABLE push_subscriptions ADD COLUMN comments_on INTEGER NOT NULL DEFAULT 1
  CHECK (comments_on IN (0, 1));
