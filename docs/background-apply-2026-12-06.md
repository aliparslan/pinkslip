# Finishing background auto-apply (2026-12-06)

The owner asked to finish auto-apply that runs without the person starting it.
Most of it already exists. This note says what is built, what production shows,
what has to be fixed whatever is decided, and the three calls that are the
owner's.

## What is built

Live for admins and anyone granted `AUTO_APPLY_SEND` since 2026-10-29
(`worker/apply/asks.ts`, Worker `dae34f97`):

- **Ask me** (the default): when a strong match posts, one push, "Apply for
  you?", with Apply and Not this one. It replaces that job's new-job alert. At
  most 5 a day; one found from 10pm to 8am waits for 8am.
- **Apply for me** (Pro): strong matches are sent as they post, with no ask,
  within the plan's sends.
- **A strong match** fits the search on level, role and location, is on
  Greenhouse or Ashby, and isn't hidden, applied to, sent or asked about.
- **Pause** for a day, a week or until resumed; pausing stops queued automatic
  sends and gives their allowance back.
- **The send** (since 2026-10-24) fills on the server, never invents a required
  answer, stops before Submit when one is missing ("needs you"), never sends
  the same job twice, and keeps what it sent. Every answer is read back before
  Submit (since 2026-11-27), but stopping on a mismatch (`hold`) is off.

## What production shows

All counts are from D1 on 2026-12-06.

- **Asks:** 327 sent, 1 applied, 70 dismissed, 256 never answered. One person
  has settings saved, on Ask me. Nobody has used Apply for me.
- **Real sends:** 136 from two people, 2026-10-24 to 2026-12-05.

| | Submitted | Needs you | Unconfirmed | Blocked | Gone | Failed |
| --- | --- | --- | --- | --- | --- | --- |
| Greenhouse | 34 | 52 | 1 | | | 1 |
| Ashby | 0 | 30 | 15 | 5 | 3 | |

- **Needs you** is about 60% of real sends, with 2.6 (Ashby) to 3.9
  (Greenhouse) required questions each. Most are company-specific and the
  person's to answer: "Why Anthropic?", in-office days, past interviews, export
  control, start date. Some look answerable from the profile and shouldn't stop
  a send: Email (5), Location (9), "Are you legally authorized to work in the
  United States?" (5). Their cause isn't traced yet.
- **Ashby never confirms.** Every Ashby send that pressed Submit ended
  "Submit was pressed, but no confirmation showed." Pinkslip can't tell whether
  those 15 applications went in.
- **Read-back** (see `readback-mismatches-2026-11-29.md`): Greenhouse's phone
  country reads back `+1` and fails every send, so `hold` stays off. The city
  picker settled on the wrong town in 34 sends (Nycklebyn, Sweden for NYC), one
  of them pressed Submit, and read-back passed all of them.

## Fix first, whatever is decided

Unattended sends can't go to anyone else while these stand:

1. **The city picker** picks the wrong town, and read-back accepts it.
2. **The phone country** false positive, so `hold` can go on and a mismatch
   stops the send instead of submitting it.
3. **Profile answers that still stop sends:** email, location, US work
   authorisation.
4. **Ashby's confirmation:** read what Ashby shows after Submit, or settle each
   send from the company's confirmation email. Until then an automatic Ashby
   send can't say whether it applied. Proving it takes one real Ashby send the
   owner picks.

All four are server fixes, tested on dry runs. Number 4 alone needs one real
send.

## The owner's calls

### 1. Who gets Apply for me first

| | What it means | For | Against |
| --- | --- | --- | --- |
| A. Admins and granted testers | As today, with the fixes | No App Store or Pro work; real data from people you know | Few sends to learn from |
| B. Everyone, on Free's sends | 3 a week, automatic allowed on Free | The most sends to learn from | Needs its own App Store version with review notes; costs browser time with no revenue |
| C. Pro only | As decided on Oct 29 | Matches the plan | Blocked until the App Store purchase side is built |

**Recommendation: A now, then C.** Run it unattended on your account and the
testers' for a couple of weeks after the fixes, then ship it with Pro.

### 2. How a stopped send asks

About 6 in 10 automatic sends will stop for a question only the person can
answer.

| | What it means | For | Against |
| --- | --- | --- | --- |
| A. One push per job | As today | Built; fastest answer | Several pushes a day when matches cluster |
| B. One push for everything waiting | "3 applications need 5 answers", answered on one page | Quiet; questions asked once across jobs | A new page; slower per job |
| C. Only send what can finish | Fill first; send automatically only when nothing is missing, otherwise ask with the job | Automatic never leaves a half-done application | The person still answers the same questions; one extra browser run per job |

**Recommendation: B.** Answers go to the answers bank either way, so a repeated
question (start date, relocation, in-office) is asked once and then filled.

### 3. Ashby in automatic

| | What it means |
| --- | --- |
| A. Greenhouse only until Ashby confirms | Safe now; about half the reach |
| B. Both | Only after fix 4 is proven |

**Recommendation: A**, until one real Ashby send confirms.

## Decided and built (2026-12-06)

The owner picked admins first, one push for everything waiting, and
Greenhouse only. On main, not deployed:

- **The city picker** was already fixed on 2026-12-05 (6653534, d18531a).
- **The phone country** reads back as the country picked (563b473), so
  `AUTO_APPLY_READBACK` is `hold`. It was the only misread on the 55 sends
  since read-back went live.
- **Work authorization:** with yes and no saved, a five-way list now picks
  "for any employer" over "for my present employer only" (abf8aac). Three
  sends stopped on it on 2026-12-01. Email and location haven't stopped a send
  since 2026-11-24. Sponsorship and status questions with no saved answer
  still come back to the person, as decided on 2026-10-29.
- **Ashby:** an Ashby match under Apply for me is asked about, not sent
  (639d976). None of the 15 Ashby sends that pressed Submit was confirmed by
  the page or by the company's email, so they most likely didn't go in. That
  goes for sends the person starts too.
- **A daily cap:** Apply for me sends at most 10 a day on its own, even for
  admins, whose sends are otherwise unlimited (ebe7ad5).
- **One push:** stops from Apply for me wait for each other, one push every
  three hours at most and none from 10pm to 8am (59fff19).

To switch it on for the owner: deploy the Worker, give the owner's account Pro
(`PUT /api/v2/plan/admin`), and choose Apply for me in You → Auto-apply.
Nobody has Pro today, so nobody can choose it.

## Jev on required questions: the replay

`scripts/benchmarks/jev_required_replay.ts` replays every required choice
question that stopped a send through Jev, with only the facts the send had then
and never the person's answer to that question. Legal, status and voluntary
questions are left out. Run on 2026-12-06, two people, under a cent:

- 275 questions. Where the person answered later (93), Jev answered 26 at 0.75:
  24 right, 2 wrong. Both wrong were years of experience. At 0.9 it answered 9
  checkable ones, all right, and 37 of the 275 in all.
- **It barely finishes forms.** Of 216 stopped forms, 167 also stopped on
  something Jev isn't asked: free text in 81, long text in 58, legal or status
  in 58. Jev alone would have finished 12 at 0.75 and 3 at 0.9.
- Free text splits into essays only the person can write (why this company,
  writing samples) and facts Pinkslip already holds that still stop sends:
  name, email, phone, address, ZIP code, start date, desired pay.
- Jev also answered attestations from silence ("Are you subject to a
  non-compete?" No), which shouldn't count as known.

## After the replay (2026-12-06)

- **Facts in other words** (b736f57): salary, name, start date and ZIP
  wordings that stopped sends now reach the saved fact. The salary fills only
  a box for words asking in dollars. Home Address City and State are asked on
  their own.
- **Jev on required choices** (41cee70), behind `AUTO_APPLY_JEV_REQUIRED`,
  off: at 0.9, never legal, status, experience or "answered from silence"
  questions. The replay under this rule: 13 checkable answers, all right; 27
  of 184 questions answered; 3 of 216 stopped forms finished by Jev alone.

## Not covered here

- Why 256 asks went unanswered: an app and push question, not a server one.
- Lever and Workday reach.
- The Live Activity, which needs a native build.
