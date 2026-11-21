-- Four companies moved their job boards; each new board was found on the
-- company's own careers page and read on 2026-11-21:
--   Browserbase: Ashby `browserbase` (404 since 11-17) to Greenhouse
--     `browserbaseinc` (16 jobs).
--   Nectar Social: Ashby `nectar-social` (404 since 11-17) to Ashby `nectar`
--     (25 jobs). YC's "Nectar" is Nectar Climate, a different company.
--   Tutor Intelligence: Lever (empty since 11-20) to Ashby `tutor-intelligence`
--     (86 jobs).
--   Netflix: Workday (empty since 11-14) to Eightfold, read by the existing
--     Eightfold reader (442 US jobs).
-- As in 0128, each is switched off so the new board can be backfilled without
-- its open jobs going out as new-job alerts, with failure streaks and
-- quarantine cleared so it polls normally once switched back on
-- (docs/poll-failures-2026-11-14.md).

UPDATE companies
SET ats_type = 'greenhouse', source_type = 'greenhouse', ats_slug = 'browserbaseinc',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'seed-0021-browserbase' AND ats_slug = 'browserbase';

UPDATE companies
SET ats_slug = 'nectar',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'b4dd104fbaaefa587c3279d0e0a633fa' AND ats_slug = 'nectar-social';

UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'tutor-intelligence',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'ef66b272ade5af61b9fdbf8cd8b3b79e' AND source_type = 'lever';

UPDATE companies
SET source_type = 'eightfold', ats_slug = 'https://netflix.eightfold.ai/careers?domain=netflix.com',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '986203c9-b14e-4e26-a654-dc11e8dcbc29' AND source_type = 'workday';
