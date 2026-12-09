-- Following (owner, 2026-10-16; narrows only): the companies a person
-- follows, an "only companies I follow" option for new-job alerts, and the
-- same scope for Apply for me.
CREATE TABLE IF NOT EXISTS company_follows (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, company_id)
);
CREATE INDEX IF NOT EXISTS idx_company_follows_company ON company_follows (company_id, user_id);

-- Meaningful for the new_jobs kind only.
ALTER TABLE notification_settings ADD COLUMN following_only INTEGER NOT NULL DEFAULT 0
  CHECK (following_only IN (0, 1));

ALTER TABLE auto_apply_settings ADD COLUMN scope TEXT NOT NULL DEFAULT 'all'
  CHECK (scope IN ('all', 'following'));
