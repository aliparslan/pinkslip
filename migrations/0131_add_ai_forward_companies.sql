-- AI-forward and modern companies the owner approved on 2026-11-21 (groups A
-- and B of docs/company-picks-2026-11-21.md), and eight YC companies moved to
-- their own Ashby boards (group C). Every board was read through Pinkslip's own
-- reader and its website taken from the board where it gives one. Astera Labs
-- and Tenstorrent get their main board and their early-career board, as Marshall
-- Wace's graduate board is its own row. Match Group, Mirage, Kira and Hebbia
-- were already polled and are left alone.
--
-- New companies arrive switched off, hourly tier, and the moved ones are
-- switched off too, so each board can be backfilled without its open jobs going
-- out as new-job alerts; a later migration switches them on. A company that
-- already exists by name or by source is skipped.

CREATE TABLE add_0131_companies (
  name TEXT NOT NULL,
  ats_type TEXT NOT NULL,
  source_type TEXT NOT NULL,
  ats_slug TEXT NOT NULL,
  website TEXT NOT NULL
);

INSERT INTO add_0131_companies VALUES
  ('Reliable Robotics', 'ashby', 'ashby', 'reliable-robotics', 'https://reliable.co'),
  ('Atoms', 'greenhouse', 'greenhouse', 'atoms', 'https://atoms.co'),
  ('Writer', 'ashby', 'ashby', 'writer', 'https://writer.com'),
  ('Parloa', 'ashby', 'ashby', 'parloa', 'https://www.parloa.com'),
  ('Factory', 'ashby', 'ashby', 'factory', 'https://factory.ai'),
  ('Handshake', 'ashby', 'ashby', 'handshake', 'https://joinhandshake.com'),
  ('ZipRecruiter', 'greenhouse', 'greenhouse', 'ziprecruiter', 'https://ziprecruiter.com'),
  ('Freed', 'ashby', 'ashby', 'freed', 'https://www.getfreed.ai'),
  ('Socket', 'ashby', 'ashby', 'socket', 'https://socket.dev'),
  ('Clay', 'ashby', 'ashby', 'claylabs', 'https://www.clay.com'),
  ('Norm Ai', 'ashby', 'ashby', 'norm', 'https://norm.ai'),
  ('Snorkel AI', 'greenhouse', 'greenhouse', 'snorkelai', 'https://snorkel.ai'),
  ('NextToken', 'ashby', 'ashby', 'nexttoken', 'https://nexttoken.co'),
  ('Chai Discovery', 'ashby', 'ashby', 'chaidiscovery', 'https://chaidiscovery.com'),
  ('Lovable', 'ashby', 'ashby', 'lovable', 'https://lovable.dev'),
  ('Anyscale', 'ashby', 'ashby', 'anyscale', 'https://www.anyscale.com'),
  ('Astera Labs', 'greenhouse', 'greenhouse', 'asteralabs', 'https://asteralabs.com'),
  ('Astera Labs (Early Career)', 'greenhouse', 'greenhouse', 'asteraearlycareer2027', 'https://asteralabs.com'),
  ('Hex', 'ashby', 'ashby', 'hex', 'https://hex.tech'),
  ('Dust', 'ashby', 'ashby', 'dust', 'https://dust.tt'),
  ('Speak', 'ashby', 'ashby', 'speak', 'https://www.speak.com'),
  ('Xaira Therapeutics', 'greenhouse', 'greenhouse', 'xairatherapeutics', 'https://www.xaira.com'),
  ('Rox', 'ashby', 'ashby', 'Rox-Data-Corp', 'https://rox.com'),
  ('Midjourney', 'ashby', 'ashby', 'midjourney', 'https://www.midjourney.com'),
  ('Inngest', 'ashby', 'ashby', 'inngest', 'https://www.inngest.com'),
  ('Sourcegraph', 'greenhouse', 'greenhouse', 'sourcegraph91', 'https://sourcegraph.com'),
  ('Metalenz', 'ashby', 'ashby', 'metalenz', 'https://metalenz.com'),
  ('Tenstorrent', 'greenhouse', 'greenhouse', 'tenstorrent', 'https://tenstorrent.com'),
  ('Tenstorrent (University)', 'greenhouse', 'greenhouse', 'tenstorrentuniversity', 'https://tenstorrent.com'),
  ('Groq', 'custom', 'gem', 'groq', 'https://groq.com'),
  ('Poolside', 'ashby', 'ashby', 'poolside', 'https://poolside.ai'),
  ('Imbue', 'greenhouse', 'greenhouse', 'imbue', 'https://imbue.com'),
  ('Ideogram', 'ashby', 'ashby', 'ideogram', 'https://ideogram.ai'),
  ('Bolt.new', 'greenhouse', 'greenhouse', 'stackblitz', 'https://bolt.new'),
  ('OpenEvidence', 'ashby', 'ashby', 'openevidence', 'https://www.openevidence.com'),
  ('Nabla', 'ashby', 'ashby', 'nabla', 'https://www.nabla.com'),
  ('Suki', 'greenhouse', 'greenhouse', 'suki', 'https://suki.ai'),
  ('Gamma', 'ashby', 'ashby', 'gamma', 'https://gamma.app'),
  ('Granola', 'ashby', 'ashby', 'granola', 'https://granola.ai'),
  ('Surge AI', 'ashby', 'ashby', 'surge-ai', 'https://surgehq.ai'),
  ('HeyGen', 'greenhouse', 'greenhouse', 'heygen', 'https://www.heygen.com'),
  ('Anterior', 'ashby', 'ashby', 'anterior', 'https://anterior.com'),
  ('Relevance AI', 'ashby', 'ashby', 'relevanceai', 'https://relevanceai.com'),
  ('Spellbook', 'ashby', 'ashby', 'spellbook.com', 'https://spellbook.com'),
  ('AlphaSense', 'greenhouse', 'greenhouse', 'alphasense', 'https://alpha-sense.com'),
  ('Sony Pictures Imageworks', 'greenhouse', 'greenhouse', 'sonypicturesimageworks', 'https://imageworks.com'),
  ('Relling', 'ashby', 'ashby', 'relling', 'https://rellingsystems.com'),
  ('Spectral Labs', 'ashby', 'ashby', 'spectral labs', 'https://spectrallabs.ai');

INSERT OR IGNORE INTO companies (id, name, ats_type, source_type, ats_slug, website, enabled, poll_tier)
SELECT lower(hex(randomblob(16))), a.name, a.ats_type, a.source_type, a.ats_slug, a.website, 0, 2
FROM add_0131_companies a
WHERE NOT EXISTS (
  SELECT 1 FROM companies c
  WHERE LOWER(TRIM(c.name)) = LOWER(TRIM(a.name))
     OR (COALESCE(c.source_type, c.ats_type) = a.source_type AND LOWER(TRIM(c.ats_slug)) = LOWER(TRIM(a.ats_slug)))
);

DROP TABLE add_0131_companies;

-- Concourse: YC page `concourse` to Ashby `concourse`.
UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'concourse',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'a8d2ec3dc6eb3b4aaa1f97b63bcba4a3' AND source_type = 'yc';

-- Tennr: YC page `tennr` to Ashby `tennr`.
UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'tennr',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '1c1586ce751aeaee1252fbe11b32188f' AND source_type = 'yc';

-- Retell AI: YC page `retell-ai` to Ashby `retell-ai`.
UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'retell-ai',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '7b7b8f54f98125ffbb0bbf802b95f335' AND source_type = 'yc';

-- Bland AI: YC page `bland-ai` to Ashby `bland`.
UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'bland',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '9f308547ae6f6cad218a01d7a0de9e1d' AND source_type = 'yc';

-- Webflow: YC page `webflow` to Ashby `webflow`.
UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'webflow',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '14a20bed58c4af3271b2ac6e3d97c780' AND source_type = 'yc';

-- Ironclad: YC page `ironclad` to Ashby `ironcladhq`.
UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'ironcladhq',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'cd5947aa7101d07c96c768231116281f' AND source_type = 'yc';

-- Campfire: YC page `campfire-2` to Ashby `campfire`.
UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'campfire',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '75b0081ff164e09d71682ef6ca0f5005' AND source_type = 'yc';

-- Giga: YC page `giga` to Ashby `gigaml`.
UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby', ats_slug = 'gigaml',
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '5033adee8db13caa5ce4bcba70a86dbc' AND source_type = 'yc';
