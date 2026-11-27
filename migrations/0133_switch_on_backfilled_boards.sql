-- Switches on the 175 boards 0131 and 0132 added or moved, backfilled on
-- 2026-11-27 while off (pollCompany with fullBackfill, then matching): 178 jobs
-- stored, no alerts queued, so switching them on sends none for those jobs.
--
-- Ten companies 0132 moved have an empty Ashby board; one of them (Revyl) still
-- has a role open only on YC. They go back to their YC page, switched on as
-- before.
--
-- Netflix moves to the hourly tier: its Eightfold board answered 429 and then
-- failed the stability check at a 15-minute pace and was quarantined on
-- 2026-11-27 (docs/poll-failures-2026-11-14.md).

UPDATE companies
SET enabled = 1
WHERE enabled = 0
  AND id IN (
    '435727903686cecc179d7e7197d159c7',
    '8e8105fa55495c614fb4315ce25dffbe',
    '57d6f5091a3aea563bb8e505e7295038',
    '915697526915b9408cf12157a754e2e5',
    '41fa6263790bea7ef3ee88f2e8e8df58',
    'c5abbeda7fac0e53f18b6298e5a962a9',
    '985827be9a4ee62f1241129b3fa83db1',
    '4a58811bed79f0786f1bfff211c15d9c',
    '5d63a2f2d0a700509fd226c0103a6ae6',
    '2584f9f1d0070fb2f7a57facc230e53d',
    'bcfa9c61fc376ede6085f52ba08c9636',
    '4414a5d514e7b99b50d91b546a77d652',
    '005586ec100a7c84392294823e9d56cc',
    '2f066ee125075bd1129aceb952b6c976',
    'b074da950b9021258f53d56fa46c1017',
    '4498919240d5b000fd8acb68eecb313d',
    'c78a75178c5dd916d6999ca909c1a90b',
    '918d2ea27164432e05193823bc67ac19',
    'c3efa2a9501636f333b23ea7c3b3e7bb',
    '4427619c9b1591776289dc51cbe739da',
    '399054548d8a5d6f29331e616c23be88',
    '9f308547ae6f6cad218a01d7a0de9e1d',
    '01aa425c9516f97e1ba734d382483571',
    'b337f9a3b3e222aac9113bc8945e3f78',
    'c0220605d15483cdd662c2a2891c1f9d',
    '2d135ef7675d5087a2745e8d65dcd67e',
    '753ee18e21a830839def37da75e78deb',
    'c140478c98dcbd3c30218abcfee94e7c',
    '1ebc95a081349988500ec9255a92e6f6',
    '75b0081ff164e09d71682ef6ca0f5005',
    '805e12651b17f735ec9f433e18fca6e6',
    'd28a144e03ae368d57c1c833d83a4ed6',
    '9dda6a638007a050683f69e23ee84643',
    '69ca9b30f8c881affad0983f75aba524',
    'b837f5adecc722eda6f023f3db404096',
    '3feb5db35d47b45ea65b7e929f83f413',
    '814d8b77928745db7c5d8f7ff0007dbf',
    '3f4cc6ec38d07a29de4c4a69e207aa81',
    '7506b60992f4655dec590688924911a8',
    '5dd5860067d9944381776f669e8739cf',
    'a8d2ec3dc6eb3b4aaa1f97b63bcba4a3',
    'dd94b5da1fdf5b7d62cdff71e6e8c3bd',
    '9f39128505a296c89119b83ec7776c60',
    '379d5329f244d59f4ec22c1ac2179e04',
    '1ad9fa3239bd7c3d4a27dc1ec2b74253',
    '116bf35502330c5bda54e683fd011d12',
    '8664e4685d6b667272ed52308dd0d092',
    '64c0d2306665fe2ac3dfd13219e8a621',
    'c97b84f6acf9b171f482770369d95fcb',
    '821c96a5d6ec8d9e64f94e5da935439b',
    '6394d35cc4aa6ae75c49468f7c00c900',
    '92b134b95b9868c9456298edd117abcc',
    'c1a3cca0aadc914e802b193c7445e375',
    '3296a78493fd3cf3cdc35d433c86531b',
    'f32aa4b808a1820803839a98c20e17da',
    'beba8725a8df5c1c0ba70c2e1c760457',
    '11450b49efecbaac0e2b18673dd4e9ca',
    'd69f19f3381b0d297a9f296807ede9c6',
    '1cb4556f2035581e0b08cc7021838b69',
    'a1d05190a9c1e2ec2c7354fe34f8679d',
    '3927229b7569b1a97d59edd44e02f96d',
    '22cdd011c050a375c3f49b71ba8e3e8c',
    '4ca26c56095e8088b0fcf18dbfe6ff19',
    '5033adee8db13caa5ce4bcba70a86dbc',
    'db375bbbc1bda7eaf167deb3bf0bc6e4',
    '5070664ac68fb3d2fe59715f91980288',
    '90f5592bf7c4b5076daaa47bb60b7f01',
    '4256b12b5269874bd44f55546ca250a5',
    '01d67f3066fe4b26a75a0efbb167f1d1',
    '897e34498414ca386c56138d297f03cd',
    '08ea6d40deef157c435468af0efefefd',
    'da264a49edc7f5cc3a772aeeb6feedf1',
    '7d0d95c01cc23ed3b08a6dafd95b4173',
    '071650eb957e88f63321fb4d2fc0cf71',
    '3ffc8e988c5a0b973ae027fb204bf9d5',
    'b407370c384cf01f5ca4f28875402972',
    'cd5947aa7101d07c96c768231116281f',
    '437c7efee00cdabbc8643358a5fcd860',
    'bc35f87ee01f53eb78f41562be3f2079',
    'ebdad365cfb90809d24ff72b420b72ca',
    '88119f69d680179f9307665146b55919',
    'aad40d6a4b14c8942d3bbf6a3c6a5107',
    'a47a4fcacae23406814210c3060783cf',
    '64a55e2061ccfb5fad71669a35f2729f',
    '5ed8224889221f2c124128f27f70280b',
    'f9813eef262d705355452a3420483018',
    'ef7c7c4ccc6be6d1b5c3f4b80d25ea81',
    '6ecd1c001d5483921100f8421d07aca3',
    'cced3bf5ac889c26e52fc974207e772e',
    'efaa3d7e88d7c9b24e3ef54a2e9bdc9b',
    '742629be40634ac13ae438832a76a0e6',
    'eef46d636fa2a482a680d141e50d4bdd',
    'c377db4ece9cc6568e74e0f75a60edf4',
    '6029eb48e4956876b91ed98c5fbcf4df',
    'bf0063f82b93d739b8092649f465a177',
    '89022d0733ebcdcc51ed6f72fd16177f',
    'acd93fbbbc64bbd5074a9663e52307f8',
    'c7e1e786fd93315538f86cd3fa9dfbb9',
    '86ef8ddf97f8c734ca27fb790d68daef',
    '698dbf2773c0c4109e1af6a38ea5845e',
    '714a075d76c8d5f7313c80770df3087a',
    '139737f42795aea032ee27348a62096c',
    'f9c30554c16e9307320831536f698a9d',
    '77407f1962dabc9d4201969d56d88f9b',
    '2575a8b7c35a49ffd1bef5d51752913f',
    'b45ffc0eae92ba2bfa6aca16cef2d68a',
    '04956719472793e21c6dee6fd3055036',
    '5f04e109c2dc6fa93e00bf3f79750626',
    'ebb8c9364aa28ddf0e6307c6e6e61758',
    'cf22850001b0fcf54da4c607323841a9',
    '00b43ddc0fd2096270ac00de4c7c80d6',
    '9e088f7b88696081a48a1d70383ba945',
    'eb294d8d2be72a0b7147f7c00d492d9f',
    '05f064585647294ff23fe7d6e58bce55',
    '00c73aa858c9961f8d81d375629275c5',
    '30530fc7366bb8188c3d4c9066503226',
    'f56c2ba56f950d0b4d4582e4169b762e',
    '0eb6589f05b0e45eb9b5e7f84e356777',
    '7b7b8f54f98125ffbb0bbf802b95f335',
    '0c2f56faa784086e0e1bee3a42fb944d',
    '4587d9239c1813d507405b53efa8401b',
    '14047acdd5e224158af21c62a0e6781d',
    'ddb1e82becae268cc7050066c21866d1',
    '6170dda5484839e51e85727d03d037b0',
    'dd492c3e74f1f690f76fd5f15fa6dee7',
    '1c1586ce751aeaee1252fbe11b32188f',
    '14a20bed58c4af3271b2ac6e3d97c780',
    '560d8df354fe8ec425356feb2c6d9585',
    '5c95f3b09094d8238b74262c1dc9f9df',
    '84bde6f745618797528b3cd06a94af84',
    'ae3acffd78a090b0577847b6165389c5',
    'b2e2198f4465c749ae752c830b0bde09',
    '52a4096fa74067d5a6fcfc0616ca766f',
    'cc4bfbb5a01f0e249dfd1938abb9ba72',
    '556d150132f5657af017932d259bf374',
    '8fc3d88f0e9c3256af228294fce0c68c',
    '7488fcebb0e6f188ed0976f27c9829ca',
    '50cd73317635f18a98d6627747e9caee',
    '701195122d39b21a2968e4a32207aa4d',
    '108c0d1a6a9209d3d8200153ed652109',
    'aff4a9400bf79fe11aa8229e626707b9',
    '59ec4e401d54098f5e6f4ac4b5035763',
    'f55cae603c12514e6a5876f8beaa7266',
    '0a84071b949069ad323e60d8b7c83e0f',
    'c3fc472c94b6d3d2d19e4a0884bebbe4',
    'c8c26764ef26bc272e51b3ea791670ce',
    'd6ae12f3f5bc8e7f275b5a8cf4b9cd02',
    '2271bc245be30ecf89a7c4a22379ff77',
    '6b350e59fd55916dd25c15bf4f302a5d',
    'f0210f2c3fd2f857e6a2689f0576c0c2',
    '1816cf6ebfe9dad3ae40b218586d6c1d',
    '231d2c60c9ee43409c4e0f57ccc708d9',
    '377bf54db114ebddce79d5d0279155f1',
    '755393fc11d36c06276443c70acedbad',
    '1ec566051a856f7a762cf086cedc4d3f',
    'a816050d2f148053ed91c9e8d84fa638',
    'b20b3a78ad548b75305ef89f0a1f80b2',
    '708bbdd9d0dcbefd0a8ab876c7cce687',
    '948a423dfb5a7c868947dc69f7dfeec2',
    'df43cd24390aea7608cd77fa1407cbe5',
    '7a2410f52d5314bb68539afb2bb352b0',
    '66b7abdaf0fa7e7ba31fa74df24d1e97',
    '478887ef7a93ab9d29f81d1d3c2631fb',
    'a5667af052bffb802298dfe8772ae5cd',
    'b1d010116265bc47a1c7770cc101abd1',
    'f8aa98f9d63c8203a93244de22583c3f',
    '9d7e7d4adcb956ff7b5ba1faf38fd449',
    'a465cff09ec690f2f668ba3cb0aff3f9',
    '0b059b17d2cd785b2dcc25432d1514a1',
    'ff27700afe85e2ed2781125bd258dbe5',
    'aa54ea9c555870e8e320c226e0099b72',
    'b8dc55e85525f983bfc1ad17189e7533',
    'bb9c30b9a85e7634f0f10ffcf0f237f6',
    'f6ed26979a8fadb2eb5480dbb15dbc3b',
    '5fd3fb08c75a83083fd6ba6a7f3c488c'
  );

-- Anara: back to YC `anara`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'anara', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '09011842388581c5947562ff60e99288' AND source_type = 'ashby' AND ats_slug = 'anara';

-- Clearly AI: back to YC `clearly-ai`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'clearly-ai', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '86f5cc16afaa5841838f97d99f164c73' AND source_type = 'ashby' AND ats_slug = 'clearly-ai';

-- Conductor: back to YC `conductor`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'conductor', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'fc8417f499eb4458bb66bfdec13dc05e' AND source_type = 'ashby' AND ats_slug = 'conductor';

-- Deel: back to YC `deel`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'deel', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'ef49955dc9dbcba0690e62ae1f49497d' AND source_type = 'ashby' AND ats_slug = 'deel';

-- Ekho: back to YC `ekho`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'ekho', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'bd83ecd0c865985865ddc8317d9d1bf9' AND source_type = 'ashby' AND ats_slug = 'ekho';

-- Hadrius: back to YC `hadrius`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'hadrius', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '0a772aae061d4d3d7114f46dc9dc81c3' AND source_type = 'ashby' AND ats_slug = 'hadrius';

-- Letter AI: back to YC `letter-ai`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'letter-ai', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '4d36506660fca6fc4ade0a46998886e1' AND source_type = 'ashby' AND ats_slug = 'letterai';

-- Pave Robotics: back to YC `pave-robotics`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'pave-robotics', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = 'f1302b2cf47da52e2ff33b066cb522f5' AND source_type = 'ashby' AND ats_slug = 'pave-robotics';

-- Podium: back to YC `podium`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'podium', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '41c585888de2b734ffd068b973e83f84' AND source_type = 'ashby' AND ats_slug = 'podium';

-- Revyl: back to YC `revyl`.
UPDATE companies
SET ats_type = 'custom', source_type = 'yc', ats_slug = 'revyl', enabled = 1,
    last_poll_status = NULL, last_poll_error = NULL, quarantined_at = NULL,
    poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id = '50c719d4ecfeee84f45389f8a11b7dac' AND source_type = 'ashby' AND ats_slug = 'revyl';

UPDATE companies
SET poll_tier = 2, quarantined_at = NULL, poll_failure_count = 0
WHERE id = '986203c9-b14e-4e26-a654-dc11e8dcbc29' AND source_type = 'eightfold';
