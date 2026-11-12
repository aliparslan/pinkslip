-- Which job pages Google's Indexing API has been told about
-- (worker/search-indexing.ts, docs/search-indexing-2026-11-11.md). One row per
-- job page: the last notice sent and when. Rows outlive the job, so a closed
-- job's page can still be reported gone after the job itself is purged.
CREATE TABLE IF NOT EXISTS search_index_notices (
  job_id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('URL_UPDATED', 'URL_DELETED')),
  notified_at TEXT NOT NULL
);

-- Notices sent per Pacific day, when Google's daily allowance resets, and why
-- sending stopped for the day, if it did.
CREATE TABLE IF NOT EXISTS search_index_usage (
  day TEXT PRIMARY KEY,
  sent INTEGER NOT NULL DEFAULT 0,
  stopped TEXT
);
