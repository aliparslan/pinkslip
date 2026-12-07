-- D1 read 897M rows on Dec 7 and refused requests as overloaded. 620M of them
-- were two lookups by company on every source poll (the shadow cache and
-- location rulings) scanning the whole of job_classification_shadow, which
-- had no index on company_id.
CREATE INDEX IF NOT EXISTS classification_shadow_company
  ON job_classification_shadow (company_id, status);

-- The delivery tick's claim-expiry UPDATE scanned all of notification_log
-- every minute to find the few rows still sending.
CREATE INDEX IF NOT EXISTS idx_notification_log_sending
  ON notification_log (scheduled_for) WHERE status = 'sending';
