-- How many people work at the company, read from search snippets ("51-200
-- employees", "127 employees"), the middle of what they say. Null when they
-- say nothing. A company of at most 200 with at most one recruiter found is
-- small: its team is who to write to (worker/outreach/sourcing/auto.ts).
ALTER TABLE recruiter_sourcing ADD COLUMN headcount INTEGER;
