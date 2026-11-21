-- Switches on the ten companies that waited, switched off, for a backfill:
-- 0126's four owner-approved additions, 0128's two moved boards and 0129's
-- four. Each was backfilled on 2026-11-21 with the admin route's own code
-- (pollCompany with fullBackfill, then matching) while off, so its open jobs
-- are already stored and go out as no new-job alerts; jobs left from a moved
-- board's old board close through the usual misses
-- (docs/poll-failures-2026-11-14.md).

UPDATE companies
SET enabled = 1
WHERE enabled = 0
  AND id IN (
    'f3c83c419d3c6f9d7c42653975efd0ff', -- Aledade
    '62e27003aeb81459c1f18284ad008e2b', -- Marshall Wace
    'd2b41f2a7bb17db4659477afbee7d38d', -- McMaster-Carr
    '2dd261a4f211c21117252cb9c6bd3da3', -- SEP
    '81b9075c8278c19125404e9db8fd8f61', -- Formation Bio
    'seed-0021-tavily',                 -- Tavily
    'seed-0021-browserbase',            -- Browserbase
    'b4dd104fbaaefa587c3279d0e0a633fa', -- Nectar Social
    'ef66b272ade5af61b9fdbf8cd8b3b79e', -- Tutor Intelligence
    '986203c9-b14e-4e26-a654-dc11e8dcbc29' -- Netflix
  );
