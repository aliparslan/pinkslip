-- Companies the owner approved from Claude's picks on the review of 2026-11-10.
-- Each board was read through Pinkslip's own reader and each website opened.
-- Marshall Wace is its graduate and associate board, the one approved. Fermilab
-- was approved too but waits: its Workday board names its main site only as
-- "Batavia", which the US check can't place (docs/housekeeping-2026-11-08.md).
--
-- They arrive disabled so their open catalog can be backfilled without reaching
-- anyone as new-job alerts (shouldQueueNotificationsForCompany); a later
-- migration turns them on once the backfill has run. Hourly tier, as the long
-- tail is. A company that already exists by name or by source is skipped.

CREATE TABLE add_0126_companies (
  name TEXT NOT NULL,
  ats_type TEXT NOT NULL,
  source_type TEXT NOT NULL,
  ats_slug TEXT NOT NULL,
  website TEXT NOT NULL
);

INSERT INTO add_0126_companies VALUES
  ('Aledade', 'lever', 'lever', 'aledade', 'https://aledade.com'),
  ('Marshall Wace', 'greenhouse', 'greenhouse', 'mw-tech-grad', 'https://mwam.com'),
  ('McMaster-Carr', 'greenhouse', 'greenhouse', 'mcmastercarr', 'https://mcmaster.com'),
  ('SEP', 'lever', 'lever', 'sep', 'https://sep.com');

INSERT OR IGNORE INTO companies (id, name, ats_type, source_type, ats_slug, website, enabled, poll_tier)
SELECT lower(hex(randomblob(16))), a.name, a.ats_type, a.source_type, a.ats_slug, a.website, 0, 2
FROM add_0126_companies a
WHERE NOT EXISTS (
  SELECT 1 FROM companies c
  WHERE LOWER(TRIM(c.name)) = LOWER(TRIM(a.name))
     OR (COALESCE(c.source_type, c.ats_type) = a.source_type AND LOWER(TRIM(c.ats_slug)) = LOWER(TRIM(a.ats_slug)))
);

DROP TABLE add_0126_companies;
