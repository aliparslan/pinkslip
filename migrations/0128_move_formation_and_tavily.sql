-- Formation Bio's Ashby board moved from `formation` (404 since 2026-11-09) to
-- `formationbio`, and Tavily left Ashby (404 since 2026-11-13) for Greenhouse.
-- Each new board was read and names the same company. Both are switched off so
-- the new board's open jobs can be backfilled without going out as new-job
-- alerts; a later migration turns them back on with 0126's companies. Their
-- failure streaks and quarantine are cleared so they poll normally then
-- (docs/poll-failures-2026-11-14.md).

UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'formationbio',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0
WHERE id = '81b9075c8278c19125404e9db8fd8f61' AND ats_slug = 'formation';

UPDATE companies
SET ats_type = 'greenhouse', source_type = 'greenhouse', ats_slug = 'tavily',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0
WHERE id = 'seed-0021-tavily' AND source_type = 'ashby';
