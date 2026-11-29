# Read-back mismatches, 2026-11-29

Read-back (`worker/apply/read-back.ts`) went live with Worker `36c1c4b0` at
2026-11-27 23:02 UTC. This note reviews what it recorded before
`AUTO_APPLY_READBACK = "hold"` is turned on. The verdict is to keep hold off.
Hold would stop nearly every Greenhouse send, including sends that went
through.

## What production recorded

One send has run since read-back went live. It is a Greenhouse dry run on
2026-11-28 (`c801871a`, Elastic), and it recorded one mismatch.

| Field | Pinkslip picked | The form shows |
| --- | --- | --- |
| `Country` (the phone number's country) | `United States +1` | `+1` |

The other 16 fields on that send read back as filled.

## The country picker is a false positive

Greenhouse's phone country control lists options such as `United States +1`.
After a pick, the control displays only the dial code, `+1`. `showsWanted`
treats the control as a `combobox` with options. It expects the shown text to
equal `bestOption(options, wanted)`, which is `United States +1`, so `+1`
fails. A refill picks the same option and still reads `+1`. With hold on, the
send would end `needs_you`.

Every earlier Greenhouse send shows the same `+1`. 162 of the 164 Greenhouse
sends since 2026-10-24 have `Country` set to `+1`. That count includes 25 real
sends that reached `submitted` and 15 dry runs that ended `ready`. Hold would
have stopped all 40 of them.

To reproduce the comparison, run `showsWanted` with options
`["Canada +1", "United States +1"]`, `value: "United States +1"` and shown
`"+1"`. It returns `false`.

## A wrong answer that read-back passes

`Location (City)` settled on the wrong town in 34 sends: 25 show
`Nycklebyn, Vastra Gotaland, Sweden`, 6 show `Nychum, Queensland, Australia`,
and 3 show `Nychalakh, ... Russia`. One of them was a real send that pressed
Submit and ended `unconfirmed`. Read-back flagged none of them.

The location box is a typed search with a picked suggestion (`step.pick`).
For those, `showsWanted` calls `couldBe`, which accepts a suggestion that
starts with the typed text. The cause is inferred, not confirmed. If the typed
text was a short form such as `NYC`, then `Nycklebyn, ...` matches it.
Read-back keeps `wanted` only on a mismatch, so the typed value is not in the
record.

## Worker logs

The `Auto-apply read-back:` log line could not be read. The Workers
observability query API returned `Forbidden` for the Wrangler OAuth token.
The log is labels only, and every mismatch is also stored on
`apply_sends.sent_json`, so D1 is the complete record.

## Before hold can go on

- Make the country picker read back as filled. One way is to accept a shown
  value that equals the dial code at the end of the expected option.
- Make a picked location suggestion match the place the person gave, not a
  prefix of it.
- Then rerun the queries below over new sends and confirm that no `submitted`
  or `ready` send has a `wanted` field.

Turning hold on is still a change to `wrangler.toml`. Deploys use
`wrangler deploy --keep-vars`, which keeps only the vars that are missing from
the toml. A var that the toml names, including `AUTO_APPLY_READBACK`, takes the
toml value on the next `deploy:backend`. That was read in the Wrangler 4.127.0
source (`keep_bindings`).

## Queries

All queries are read-only. Run them from the repository root.

Sends since read-back went live, with a count of the ones that recorded a
mismatch:

	wrangler d1 execute pinkslip --remote --command "SELECT ats, dry_run, status, COUNT(*) AS n, SUM(sent_json LIKE '%\"wanted\"%') AS mismatched FROM apply_sends WHERE created_at >= '2026-11-27T23:02' GROUP BY 1, 2, 3"

Every mismatched field:

	wrangler d1 execute pinkslip --remote --command "SELECT a.id, a.ats, a.dry_run, a.status, json_extract(e.value, '$.label') AS label, json_extract(e.value, '$.wanted') AS wanted, json_extract(e.value, '$.value') AS shown FROM apply_sends a, json_each(a.sent_json) e WHERE a.created_at >= '2026-11-27T23:02' AND json_extract(e.value, '$.wanted') IS NOT NULL"

How earlier sends filled one field, here the phone country:

	wrangler d1 execute pinkslip --remote --command "SELECT a.status, a.dry_run, json_extract(e.value, '$.value') AS value, COUNT(DISTINCT a.id) AS sends FROM apply_sends a, json_each(a.sent_json) e WHERE a.ats = 'greenhouse' AND json_extract(e.value, '$.label') = 'Country' GROUP BY 1, 2, 3"
