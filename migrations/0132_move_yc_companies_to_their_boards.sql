-- 133 YC companies that also run their own Ashby board move to it
-- (2026-11-27). YC lets about 64 of its pages through an hour from Cloudflare,
-- so YC companies were read every twelve hours; their own board is read hourly
-- with no such limit, and lists every role, not only the ones posted to YC.
-- Each board was matched by its own published website being the company's. Five
-- YC companies already polled as Ashby rows (Clipboard, Deepgram, Firecrawl,
-- Infisical, Mem0) are left for the owner.
--
-- Switched off so each board can be backfilled without its open jobs going out
-- as new-job alerts; a later migration switches them back on. Their YC jobs
-- close through the usual misses (docs/poll-failures-2026-11-14.md).

CREATE TABLE move_0132 (id TEXT PRIMARY KEY, slug TEXT NOT NULL);

INSERT INTO move_0132 (id, slug) VALUES
  -- Abundant
  ('8e8105fa55495c614fb4315ce25dffbe', 'abundant'),
  -- 9 Mothers
  ('435727903686cecc179d7e7197d159c7', '9-mothers'),
  -- AfterQuery
  ('57d6f5091a3aea563bb8e505e7295038', 'afterquery'),
  -- AgentMail
  ('915697526915b9408cf12157a754e2e5', 'agentmail'),
  -- AiPrise
  ('41fa6263790bea7ef3ee88f2e8e8df58', 'aiprise'),
  -- Airgoods
  ('c5abbeda7fac0e53f18b6298e5a962a9', 'airgoods'),
  -- Ambral
  ('985827be9a4ee62f1241129b3fa83db1', 'ambral'),
  -- Anara
  ('09011842388581c5947562ff60e99288', 'anara'),
  -- Apolink
  ('bcfa9c61fc376ede6085f52ba08c9636', 'apolink'),
  -- AnswerThis
  ('5d63a2f2d0a700509fd226c0103a6ae6', 'answerthis'),
  -- Anthrogen
  ('2584f9f1d0070fb2f7a57facc230e53d', 'anthrogen'),
  -- Andromeda Surgical
  ('4a58811bed79f0786f1bfff211c15d9c', 'andromedasurgical'),
  -- Artisan
  ('2f066ee125075bd1129aceb952b6c976', 'artisan'),
  -- Arini
  ('4414a5d514e7b99b50d91b546a77d652', 'arini'),
  -- Artie
  ('005586ec100a7c84392294823e9d56cc', 'artie'),
  -- Artos
  ('b074da950b9021258f53d56fa46c1017', 'artosai'),
  -- Astro Mechanica
  ('4498919240d5b000fd8acb68eecb313d', 'astro-mechanica'),
  -- Aurelian
  ('918d2ea27164432e05193823bc67ac19', 'aurelian'),
  -- Auctor
  ('c78a75178c5dd916d6999ca909c1a90b', 'auctor'),
  -- Avoca
  ('4427619c9b1591776289dc51cbe739da', 'avoca'),
  -- Avallon AI
  ('c3efa2a9501636f333b23ea7c3b3e7bb', 'avallon'),
  -- Bild AI
  ('399054548d8a5d6f29331e616c23be88', 'bild-ai'),
  -- Bland AI
  ('9f308547ae6f6cad218a01d7a0de9e1d', 'bland'),
  -- Blee
  ('01aa425c9516f97e1ba734d382483571', 'blee'),
  -- BootLoop
  ('b337f9a3b3e222aac9113bc8945e3f78', 'bootloop'),
  -- Bretton AI
  ('2d135ef7675d5087a2745e8d65dcd67e', 'brettonai'),
  -- Brainbase Labs
  ('c0220605d15483cdd662c2a2891c1f9d', 'brainbaselabs'),
  -- Broccoli AI
  ('c140478c98dcbd3c30218abcfee94e7c', 'broccoli'),
  -- Cambio
  ('1ebc95a081349988500ec9255a92e6f6', 'cambio'),
  -- Campfire
  ('75b0081ff164e09d71682ef6ca0f5005', 'campfire'),
  -- Capy
  ('805e12651b17f735ec9f433e18fca6e6', 'capy'),
  -- Brighterway
  ('753ee18e21a830839def37da75e78deb', 'brighterway'),
  -- Casca
  ('d28a144e03ae368d57c1c833d83a4ed6', 'casca'),
  -- Centralize
  ('9dda6a638007a050683f69e23ee84643', 'centralize'),
  -- Chariot
  ('69ca9b30f8c881affad0983f75aba524', 'chariot'),
  -- Circleback
  ('3feb5db35d47b45ea65b7e929f83f413', 'circleback'),
  -- Claim Health
  ('814d8b77928745db7c5d8f7ff0007dbf', 'claim-health'),
  -- Clarion
  ('3f4cc6ec38d07a29de4c4a69e207aa81', 'clarion'),
  -- Cinder
  ('b837f5adecc722eda6f023f3db404096', 'cinder'),
  -- Clearly AI
  ('86f5cc16afaa5841838f97d99f164c73', 'clearly-ai'),
  -- Codes Health
  ('7506b60992f4655dec590688924911a8', 'codes-health'),
  -- Complir
  ('5dd5860067d9944381776f669e8739cf', 'complir'),
  -- Conductor
  ('fc8417f499eb4458bb66bfdec13dc05e', 'conductor'),
  -- Concourse
  ('a8d2ec3dc6eb3b4aaa1f97b63bcba4a3', 'concourse'),
  -- CTGT
  ('379d5329f244d59f4ec22c1ac2179e04', 'ctgt'),
  -- CrowdVolt
  ('9f39128505a296c89119b83ec7776c60', 'crowdvolt'),
  -- Deel
  ('ef49955dc9dbcba0690e62ae1f49497d', 'deel'),
  -- Credal.ai
  ('dd94b5da1fdf5b7d62cdff71e6e8c3bd', 'credal'),
  -- Dataleap
  ('1ad9fa3239bd7c3d4a27dc1ec2b74253', 'dataleap'),
  -- David AI
  ('116bf35502330c5bda54e683fd011d12', 'david-ai'),
  -- Decoda Health
  ('8664e4685d6b667272ed52308dd0d092', 'decodahealth'),
  -- Dedalus Labs
  ('64c0d2306665fe2ac3dfd13219e8a621', 'dedalus-labs'),
  -- Dodo
  ('6394d35cc4aa6ae75c49468f7c00c900', 'dodo'),
  -- DiligenceSquared
  ('c97b84f6acf9b171f482770369d95fcb', 'diligencesquared'),
  -- Diode Computers, Inc.
  ('821c96a5d6ec8d9e64f94e5da935439b', 'diode'),
  -- Domu Technology Inc.
  ('92b134b95b9868c9456298edd117abcc', 'domu'),
  -- Ekho
  ('bd83ecd0c865985865ddc8317d9d1bf9', 'ekho'),
  -- Eloquent AI
  ('3296a78493fd3cf3cdc35d433c86531b', 'eloquentai'),
  -- Electric Air
  ('c1a3cca0aadc914e802b193c7445e375', 'electricair'),
  -- Event Horizon Labs
  ('f32aa4b808a1820803839a98c20e17da', 'event-horizon-labs'),
  -- Flai
  ('d69f19f3381b0d297a9f296807ede9c6', 'flai'),
  -- FINNY AI
  ('beba8725a8df5c1c0ba70c2e1c760457', 'finny'),
  -- FirstWork
  ('11450b49efecbaac0e2b18673dd4e9ca', 'firstwork'),
  -- FleetWorks
  ('1cb4556f2035581e0b08cc7021838b69', 'fleetworks'),
  -- Flowtel
  ('a1d05190a9c1e2ec2c7354fe34f8679d', 'flowtel'),
  -- FurtherAI
  ('22cdd011c050a375c3f49b71ba8e3e8c', 'furtherai'),
  -- General Astronautics
  ('4ca26c56095e8088b0fcf18dbfe6ff19', 'generalastronautics'),
  -- GovDash
  ('db375bbbc1bda7eaf167deb3bf0bc6e4', 'govdash'),
  -- GovEagle
  ('5070664ac68fb3d2fe59715f91980288', 'goveagle'),
  -- Fortuna Health
  ('3927229b7569b1a97d59edd44e02f96d', 'fortuna-health'),
  -- Greenboard
  ('90f5592bf7c4b5076daaa47bb60b7f01', 'greenboard'),
  -- Halluminate
  ('4256b12b5269874bd44f55546ca250a5', 'halluminate'),
  -- Hadrius
  ('0a772aae061d4d3d7114f46dc9dc81c3', 'hadrius'),
  -- Harper
  ('01d67f3066fe4b26a75a0efbb167f1d1', 'harperinsure'),
  -- Hedge
  ('897e34498414ca386c56138d297f03cd', 'hedge'),
  -- Hyperbound
  ('da264a49edc7f5cc3a772aeeb6feedf1', 'hyperbound'),
  -- Hypercubic
  ('7d0d95c01cc23ed3b08a6dafd95b4173', 'hypercubic'),
  -- Human Archive
  ('08ea6d40deef157c435468af0efefefd', 'humanarchive'),
  -- Idler
  ('071650eb957e88f63321fb4d2fc0cf71', 'idler'),
  -- Innate
  ('3ffc8e988c5a0b973ae027fb204bf9d5', 'innate'),
  -- Julius
  ('ebdad365cfb90809d24ff72b420b72ca', 'julius'),
  -- Interfere
  ('b407370c384cf01f5ca4f28875402972', 'interfere'),
  -- Juicebox
  ('bc35f87ee01f53eb78f41562be3f2079', 'juicebox'),
  -- Jeevy Fabrication
  ('437c7efee00cdabbc8643358a5fcd860', 'jeevyfabrication'),
  -- Kastle
  ('88119f69d680179f9307665146b55919', 'kastle'),
  -- Kivo Health
  ('aad40d6a4b14c8942d3bbf6a3c6a5107', 'kivo-health'),
  -- Lance
  ('a47a4fcacae23406814210c3060783cf', 'lance'),
  -- LiteLLM
  ('5ed8224889221f2c124128f27f70280b', 'litellm'),
  -- Latent
  ('64a55e2061ccfb5fad71669a35f2729f', 'latent'),
  -- Letter AI
  ('4d36506660fca6fc4ade0a46998886e1', 'letterai'),
  -- Magic Patterns
  ('6ecd1c001d5483921100f8421d07aca3', 'magicpatterns'),
  -- Luminal
  ('ef7c7c4ccc6be6d1b5c3f4b80d25ea81', 'luminal'),
  -- MangoDesk
  ('cced3bf5ac889c26e52fc974207e772e', 'mangodesk'),
  -- Loula
  ('f9813eef262d705355452a3420483018', 'loula'),
  -- Metal
  ('efaa3d7e88d7c9b24e3ef54a2e9bdc9b', 'metal'),
  -- Metriport
  ('742629be40634ac13ae438832a76a0e6', 'metriport'),
  -- Miso Labs
  ('eef46d636fa2a482a680d141e50d4bdd', 'misolabs'),
  -- Momentic
  ('c377db4ece9cc6568e74e0f75a60edf4', 'momentic'),
  -- Mux
  ('6029eb48e4956876b91ed98c5fbcf4df', 'mux'),
  -- Nango
  ('bf0063f82b93d739b8092649f465a177', 'nango'),
  -- Nowadays
  ('89022d0733ebcdcc51ed6f72fd16177f', 'nowadays'),
  -- Nox Metals
  ('acd93fbbbc64bbd5074a9663e52307f8', 'nox-metals'),
  -- OffDeal
  ('c7e1e786fd93315538f86cd3fa9dfbb9', 'offdeal'),
  -- Onyx
  ('698dbf2773c0c4109e1af6a38ea5845e', 'onyx'),
  -- One Robot
  ('86ef8ddf97f8c734ca27fb790d68daef', 'onerobot'),
  -- Outset
  ('714a075d76c8d5f7313c80770df3087a', 'outset'),
  -- Paradigm
  ('139737f42795aea032ee27348a62096c', 'paradigmai'),
  -- Pasito
  ('f9c30554c16e9307320831536f698a9d', 'pasito'),
  -- Pax Historia
  ('77407f1962dabc9d4201969d56d88f9b', 'pax-historia'),
  -- Pave Robotics
  ('f1302b2cf47da52e2ff33b066cb522f5', 'pave-robotics'),
  -- Pirros
  ('2575a8b7c35a49ffd1bef5d51752913f', 'pirros'),
  -- Pocket
  ('04956719472793e21c6dee6fd3055036', 'pocket'),
  -- Pivot Robotics
  ('b45ffc0eae92ba2bfa6aca16cef2d68a', 'pivotrobotics'),
  -- Podium
  ('41c585888de2b734ffd068b973e83f84', 'podium'),
  -- PointOne
  ('5f04e109c2dc6fa93e00bf3f79750626', 'pointone'),
  -- Polymath
  ('ebb8c9364aa28ddf0e6307c6e6e61758', 'polymath'),
  -- Proof of Human
  ('cf22850001b0fcf54da4c607323841a9', 'proofofhuman'),
  -- Pure
  ('9e088f7b88696081a48a1d70383ba945', 'pure'),
  -- Pulse
  ('00b43ddc0fd2096270ac00de4c7c80d6', 'pulse'),
  -- Reacher
  ('00c73aa858c9961f8d81d375629275c5', 'reacher'),
  -- Quindar
  ('eb294d8d2be72a0b7147f7c00d492d9f', 'quindar'),
  -- Reducto
  ('30530fc7366bb8188c3d4c9066503226', 'reducto'),
  -- Raindrop
  ('05f064585647294ff23fe7d6e58bce55', 'raindrop'),
  -- Reform
  ('f56c2ba56f950d0b4d4582e4169b762e', 'reform'),
  -- Relace
  ('0eb6589f05b0e45eb9b5e7f84e356777', 'relace'),
  -- Retell AI
  ('7b7b8f54f98125ffbb0bbf802b95f335', 'retell-ai'),
  -- Revise Robotics
  ('0c2f56faa784086e0e1bee3a42fb944d', 'reviserobotics'),
  -- Rollstack
  ('4587d9239c1813d507405b53efa8401b', 'rollstack'),
  -- SafetyKit
  ('ddb1e82becae268cc7050066c21866d1', 'safetykit'),
  -- Ryvn
  ('14047acdd5e224158af21c62a0e6781d', 'ryvn'),
  -- SalesPatriot
  ('6170dda5484839e51e85727d03d037b0', 'salespatriot'),
  -- Salient
  ('dd492c3e74f1f690f76fd5f15fa6dee7', 'salient'),
  -- Revyl
  ('50c719d4ecfeee84f45389f8a11b7dac', 'revyl');

UPDATE companies
SET ats_type = 'ashby', source_type = 'ashby',
    ats_slug = (SELECT slug FROM move_0132 m WHERE m.id = companies.id),
    enabled = 0, quarantined_at = NULL, poll_failure_count = 0, empty_snapshot_since = NULL
WHERE id IN (SELECT id FROM move_0132)
  AND COALESCE(source_type, ats_type) = 'yc';

DROP TABLE move_0132;
