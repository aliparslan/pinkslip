# Answer models for application forms (Dec 7, 2026)

Which model should answer application questions: Jev and the rules as today,
another picker, or a model that writes. Tested offline on 16 live public
forms (7 Greenhouse, 5 Ashby, 4 Lever; 381 questions) read with the app's
own page reader, answered as a made-up applicant, Jordan Lee
(`scripts/benchmarks/form-answers/applicant.ts`). Nobody's real details were
sent anywhere. Right answers are in `labels.ts`, written before any model ran.

## Results

"Filled right" is the share of questions that should be answered that were
answered correctly. "Harmful" counts wrong answers plus answers to questions
that should have been left alone (an optional consent, a hourly rate made up
from a yearly salary). Time is per page, end to end, through OpenRouter for
the writers. Cost is per form.

| Strategy | Filled right | Harmful | Left blank | Time p50 / p90 | Cost |
|---|---|---|---|---|---|
| Rules only | 78.6% | 17 | 51 | 0 s | $0 |
| **Today**: rules, then Jev | 86.1% | 21 | 26 | 1.0 / 1.2 s | $0.00006 |
| Rules, then Jev on the full applicant sheet | 89.2% | 21 | 17 | 0.2 / 0.3 s | $0.00006 |
| Rules, then Gemini Decision 1 | 90.3% | 23 | 15 | 0.3 / 0.4 s | $0.0001 |
| Rules, Jev, then Haiku 5.5 for what's left | 94.1% | 22 | 3 | 2.5 / 5.1 s | $0.0004 |
| Rules, then Luna for what's left | 95.8% | 18 | 2 | 2.4 / 5.2 s | $0.0002 |
| Rules, Jev, then Gemma 4 26B | 93.1% | 24 | 5 | 0.8 / 1.2 s | $0.0002 |
| **Haiku 5.5 alone** | **99.6%** | **0** | 1 | 3.7 / 6.3 s | $0.0008 |
| Sonnet 5.5 alone (reference) | 99.6% | 4 | 0 | 3.8 / 6.5 s | $0.013 |
| GPT-6 Luna alone | 97.1% | 2 | 6 | 4.2 / 5.9 s | $0.0005 |
| Qwen3 30B alone | 95.4% | 28 | 2 | 6.8 / 17.2 s | $0.0003 |
| Gemma 4 26B alone | 94.9% | 12 | 5 | 0.9 / 2.8 s | $0.0003 |
| DeepSeek V4.1 Flash alone | 92.5% | 4 | 16 | 2.9 / 17.8 s | $0.0011 |
| gpt-oss 120B alone | 83.7% | 22 | 31 | 3.4 / 6.0 s | $0.0006 |

Per-question answers and every mistake are in `<bench-dir>/runs/*.json`.

## After the rule fixes, with Workday (Dec 7, evening)

The rule mistakes below were fixed, and four Workday applications kept by the
admin page capture (CrowdStrike, Expedia, Adobe, eBay; 19 pages) joined the
16 forms. Job, degree and website rows aren't scored. "Planner with Haiku" is
the Kit switch: the planner's own Haiku call answers the page, the rules
take files, Workday's rows, the signing date and whatever Haiku leaves blank.
It gets only what Pinkslip knows (the profile and saved answers), not the
full applicant sheet the writers above were given. Time is per form, all
pages.

| Strategy | Filled right | Harmful | Left blank | Time p50 / p90 | Cost |
|---|---|---|---|---|---|
| Rules only | 84.1% | 1 | 58 | 0 s | $0 |
| **Today**: rules, then Jev | 89.8% | 5 | 33 | 1.3 / 1.5 s | $0.00005 |
| **Planner with Haiku** (Kit switch) | 96.8% | 2 | 10 | 5.6 / 12.4 s | $0.0012 |
| Haiku alone, full applicant sheet | 97.8% | 0 | 8 | 4.5 / 17.1 s | $0.0012 |

What's left for the planner with Haiku: non-compete and conflict questions
the profile doesn't answer (now one saved answer, asked once), Workday's "I am
not a veteran" when the saved answer says "not a protected veteran",
CrowdStrike's source menu (read without LinkedIn, so the rules pick its
careers site) and Match Group's "Other". The bench's labels for Workday were
written the same way as the rest and need the owner's read too.

## What it says (first run)

1. **The rules are now the main source of wrong answers.** Every mix that
   runs the rules first carries 18–24 harmful answers, almost all from rules:
   "Start date year" gets the job start date (2027-01-04) and "Start date
   month" January on work-history rows; "Name Pronunciation" and "preferred
   first and last name" get the name; GitHub lands in "Other Links"; a saved
   veteran or ethnicity answer doesn't reach Spotify's or Zoox's wording, so
   "prefer not to say" is picked; a university email box gets the school's
   name; an hourly-rate box gets the yearly salary; an optional data-retention
   consent is ticked; "When did you graduate from high school?" gets the
   college year; Twitch's "legally eligible to begin immediately" gets No.
2. **Pickers help a little.** Jev and Gemini Decision 1 add 8–12 points over
   the rules and answer in well under a second, but only choice questions, so
   anything typed stays blank, and they can't undo the rules' mistakes.
   Giving Jev the full applicant sheet instead of today's facts helped by 3
   points. Gemini Decision 1 was a point better than Jev and slightly bolder
   (3 more harmful answers).
3. **A writer on its own does the whole page.** Haiku 5.5 answered 270 of 271
   correctly with nothing harmful, at under a tenth of a cent per form. It
   left blank exactly what the profile doesn't settle (AI-use surveys, SAT
   scores, team preferences, Kotlin experience) and declined every optional
   consent. Luna was close, a little more cautious (6 blanks). Sonnet
   matched Haiku at 16 times the cost; its 4 "harmful" answers are judgement
   calls (it worked out an hourly rate, and named Root Insurance as summer
   plans) plus one real slip (the job's city as her location).
4. **Open models on their own aren't there yet.** Gemma 4 26B is the
   interesting one: under a second a page and 95%, but 12 harmful answers.
   Qwen3 30B and gpt-oss 120B guess too much or leave too much.

## Caveats

- **The labels are mine (Claude's), and Haiku and Sonnet are Claude models.**
  They may share my calls on when to leave a question alone. The owner should
  read `labels.ts`, especially the `null` and `maybe` rows, before this
  decides anything. Luna, from another lab, scoring 97% with 2 harmful
  answers suggests the result isn't just shared taste.
- **Workday** came later: four applications, `workday.ts` turns the kept
  pages into bench forms.
- **Speed.** A writer takes about 4 seconds a page (6 at p90) against Jev's
  fraction of a second. Workday's five or six pages would add about 20
  seconds in all, unless the call starts while the page settles. Times went
  through OpenRouter; calling the provider directly may be faster.
- **Privacy.** In production, Haiku means sending the applicant's profile
  and the page's questions to Anthropic (Luna: OpenAI). Jev and the open
  models on Workers AI keep it on Cloudflare.
- One applicant (a US citizen with no sponsorship needs). Someone on a visa
  turns more of the legal questions, which is where a wrong answer costs most.

## Suggested next steps

1. Owner reviews `labels.ts`.
2. Run the Workday pages once captured, plus a second applicant on a visa.
3. If Haiku holds up: let it answer every question except files and
   work-history rows; keep the rules only for those and as the fallback when
   the call fails or times out. Fix the rule mistakes above either way, since
   the fallback still uses them.
