-- Written answers (owner, 2026-12-08; worker/apply/drafter.ts): off, drafted
-- for the person to read, or drafted and sent by Apply for me unread.
ALTER TABLE auto_apply_settings ADD COLUMN written TEXT NOT NULL DEFAULT 'off'
  CHECK (written IN ('off', 'draft', 'send'));

-- Every draft Pinkslip wrote, by a digest of its text: a saved answer that
-- is one of these is never taken as a sample of the person's own writing,
-- and an application with one says yes when it asks whether AI helped.
CREATE TABLE IF NOT EXISTS written_drafts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  digest TEXT NOT NULL,
  job_id TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, digest)
);
CREATE INDEX IF NOT EXISTS idx_written_drafts_job ON written_drafts (user_id, job_id);
