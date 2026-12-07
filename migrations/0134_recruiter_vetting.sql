-- Recruiters checked without a person (owner, 2026-12-07): the rules' verdict
-- on each sourced candidate, the school their profile shows, and proof from
-- real mail that an address works. See worker/outreach/sourcing/vet.ts.

-- 'listed' when the rules labelled and listed them, 'held' when they left
-- them for the owner, with the reason. Null until the rules have looked.
ALTER TABLE recruiter_candidates ADD COLUMN vet_verdict TEXT CHECK (vet_verdict IN ('listed', 'held'));
ALTER TABLE recruiter_candidates ADD COLUMN vet_reason TEXT;
ALTER TABLE recruiter_candidates ADD COLUMN vetted_at TEXT;
-- From the profile's own search result (one search each), for matching
-- people with recruiters from their school later.
ALTER TABLE recruiter_candidates ADD COLUMN school TEXT;
ALTER TABLE recruiter_candidates ADD COLUMN profile_checked_at TEXT;

-- Mail from this address reached a Pinkslip user: 'reply' when it answered
-- the user's outreach, 'mail' when it wrote about a job on its own.
ALTER TABLE company_contacts ADD COLUMN confirmed_at TEXT;
ALTER TABLE company_contacts ADD COLUMN confirmed_by TEXT CHECK (confirmed_by IN ('reply', 'mail'));

-- Recruiters seen in forwarded job mail: a person at the company's own mail
-- domain writing about a step (an interview, mostly). Kept for later use;
-- nothing here reaches users. Only the name, address and what the address
-- shows about the company's format, never the email.
CREATE TABLE recruiter_sightings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  -- The address format the name and address agree on ({first}.{last}), when they do.
  template TEXT,
  -- The latest step an email from them was about.
  stage TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  times_seen INTEGER NOT NULL DEFAULT 1,
  UNIQUE (company_id, email)
);
