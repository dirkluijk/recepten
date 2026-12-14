-- Migration number: 0015
-- The ISO week of the last 'Plan volgende week' push to a device ("2026-W52"). Claimed before the
-- push is sent, so a cron that runs twice never sends the same week twice.
ALTER TABLE push_subscriptions ADD COLUMN plan_sent_week TEXT;
