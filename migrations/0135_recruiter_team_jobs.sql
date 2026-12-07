-- Founders and engineering leads, who hire at startups with no recruiter
-- (owner, 2026-12-07; shared/recruiter-review.ts). The job column's CHECK
-- only knew recruiting jobs. SQLite can't change a CHECK, but dropping a
-- column drops its own CHECK with it, so the values move to a new column.
ALTER TABLE recruiter_candidates ADD COLUMN job_next TEXT
  CHECK (job_next IN ('recruiter', 'sourcer', 'coordinator', 'programs', 'leads', 'founder', 'engineering_lead', 'not_recruiting'));
UPDATE recruiter_candidates SET job_next = job;
ALTER TABLE recruiter_candidates DROP COLUMN job;
ALTER TABLE recruiter_candidates RENAME COLUMN job_next TO job;
