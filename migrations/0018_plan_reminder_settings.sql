-- Migration number: 0018
-- Per device: the freezer reminder and the 'Plan volgende week' reminder each on or off, and the
-- plan reminder's ISO weekday (1 = Monday) and hour in Europe/Amsterdam time. Existing devices
-- keep both on, the plan reminder on Wednesday at 09:00 as before.
ALTER TABLE push_subscriptions ADD COLUMN freezer_on INTEGER NOT NULL DEFAULT 1 CHECK (freezer_on IN (0, 1));
ALTER TABLE push_subscriptions ADD COLUMN plan_on INTEGER NOT NULL DEFAULT 1 CHECK (plan_on IN (0, 1));
ALTER TABLE push_subscriptions ADD COLUMN plan_weekday INTEGER NOT NULL DEFAULT 3 CHECK (plan_weekday BETWEEN 1 AND 7);
ALTER TABLE push_subscriptions ADD COLUMN plan_hour INTEGER NOT NULL DEFAULT 9 CHECK (plan_hour BETWEEN 0 AND 23);
