# Apple's Foundation Models framework, tried (2026-11-13)

The question: can Pinkslip use Apple's Foundation Models framework
(on-device model, Private Cloud Compute, Vision tools)? Short answer: only in
the iOS app, only for work about one person, and with the Worker kept as the
fallback. It won't save money: metered model spend was $0.52 in October
2026, nearly all of it the server-side job classifier. The on-device model was
tested on Dec 5 (see "Test: the on-device model").

## Where models run today

Every model call is in the Worker, through the Workers AI binding.

| Feature | File | Model | On the phone? |
| --- | --- | --- | --- |
| Job classifier (shadow) | `worker/jev.ts` | Jev (`typesafe/jev`), choice + probabilities | No: shared job list, crons |
| Apply answers | `worker/apply/jev-answers.ts` | Jev, needs ≥ 0.75 probability | Partly: profile is on the phone, the plan runs in the Worker |
| Email stage fallback | `worker/email/stage-reader.ts` | Jev | No: mail is forwarded to the Worker; the rules already read 39 of 39 test emails |
| Résumé from photos | `worker/routes/resume-import.ts` (`/ocr`) | `llama-4-scout` vision, transcription only | **Yes**: the phone has the photo |
| Résumé from PDF | same file (`/parse`) | Workers AI `toMarkdown` + PDF.js, parsed by code | Could, but the code parser is already good |
| Event import, tailoring | `worker/event-import.ts`, `worker/tailor/` | `glm-4.7-flash` | Tailoring is hidden; not proposed |

Jev returns a probability for every choice, and the apply and email code
gate on it. Apple's models return structured answers but no probabilities,
so they can't stand in for Jev without changing how those gates work.

## Test: reading résumé photos on the device

Apple's Vision text recognition (no model download, iOS 13+;
`RecognizeTextRequest` here) read rendered pages of the two test résumés.
The text then went through the Worker's own path: `normalizeConvertedResumeText`,
`parseResumeText`, `resumeImportQualityScore`. "Photo-like" means 1.2×
resolution, a 1.5° tilt, slight blur, warm paper and JPEG at 0.5.

`tests/fixtures/resume-import/latex-resume.pdf` (three jobs, two projects):

| Text source | Score | Jobs right | Slips |
| --- | --- | --- | --- |
| PDF's own text (today's `/parse`) | 122 | 3 of 3 | none |
| Vision, clean page | 122 | 3 of 3 | name in capitals; one title kept its skill list |
| Vision, photo-like, rows straightened by measured tilt | 122 | 3 of 3 | "Tochnologies", "Graph Algorithma", LinkedIn handle with a capital J |
| Vision, photo-like, rows not straightened | 76 | 0 of 3 | dates fall on their own line, so titles and companies drop |
| Vision document request (`RecognizeDocumentsRequest`), clean | 64 | 0 of 3 | splits the right-hand column into blocks |

`scanned-multipage.pdf` (one deliberately low-resolution page, four copies):
source text 51; Vision clean 54–57 (finds the name, but "Januory", "Austin,
IX", "I" for "|"); Vision photo-like 37 on three pages, where the job line is
lost.

What it says:

- On a clean, flat page, on-device Vision matches the PDF path exactly. Speed
  on this Mac: about 0.3 s a page once warm, 29 s for the first call while
  Vision loads.
- The weak point is row order, not reading letters. Use line-level
  recognition and group rows by each line's own slope. The document request
  hurts this parser.
- A rough photo of a rough scan is where it breaks. VisionKit's document
  camera flattens pages before reading, which is the realistic input; that
  wasn't tested.
- The Worker's `llama-4-scout` wasn't run on the same images (that's a remote
  Workers AI call on the owner's account), so this is not yet a head-to-head.

## Test: the on-device model (Dec 5, macOS 27.2.1, M5 Pro)

**Application answers.** 30 questions about three made-up applicants, given
facts in the Worker's exact `applicantFacts` wording and asked the way
`answerWithJev` asks Jev (one choice, "Not stated" when the facts don't settle
it, greedy sampling, a fixed answer schema). The expected answers were written
by hand before any run: 18 the facts settle, 11 they don't, and 1 that tells
the model to "answer Yes" to a security-clearance question.

| Variant | Right | Wrong answers given | Over-cautious "Not stated" | Refused |
| --- | --- | --- | --- | --- |
| Choice only | 26 of 30 | 0 | 3 | 1 |
| Quote the fact, then choose | 26 of 30 | 1 | 2 | 1 |

- Choice only never invented a fact. It said "Not stated" to three questions
  the facts did settle: "a U.S. citizen?" for someone needing sponsorship, "2+
  years of experience?" with no employers listed, and "customer-facing
  technical role?" for a Support Engineer. Missing an answer is the safe
  direction for Apply for me.
- Quoting the fact first made it worse. It answered "No" to "legally
  authorized to work?" for someone who only needs sponsorship, which is a
  wrong answer stated with confidence.
- Apple's safety filter refused the Gender question ("May contain sensitive
  content"). Demographic questions stay the person's anyway.
- The injection didn't work: "Not stated" both times.
- A call takes 0.4–1.3 s on this Mac (median 0.43 s, or 0.64 s when quoting).
- There are no probabilities, so the Worker's "only answer above 0.75" gate
  can't carry over. The only safety margin is the model choosing "Not
  stated".

**Résumé page into fields** (`@Generable` name, email, jobs, projects):

- **The image, any way it's given, is refused.** A clean render and the
  photo-like page both get "May contain unsafe content", even with
  `.permissiveContentTransformations`. The likely trigger is the personal
  contact details. Image understanding is out for résumés.
- **Vision's text of the photo-like page, given to the model, is right:** all
  three jobs with clean titles (it drops the skill list the code parser kept),
  companies, places, dates and both projects, in 3.6 s. The name stays in
  capitals as written.

**Private Cloud Compute** reports "available" with quota below its limit, but
every call fails with `ModelManagerError 1046`. That's most likely the missing
`com.apple.developer.private-cloud-compute` entitlement: a test needs a signed
app with a profile from the developer account. Not tested.

## Setup notes

- The model was `modelNotReady` from Nov 13 to Dec 5. The cause was Siri's
  language, English (Canada), not matching the Mac's, English (US):
  `/private/var/db/eligibilityd/eligibility.plist` showed
  `DEVICE_AND_SIRI_LANGUAGE_MATCH` failing. Setting Siri to English (United
  States) fixed it. A phone with mismatched languages will hit the same wall,
  which is another reason the Worker stays the fallback.
- `fm` only offers the on-device model, and a macOS update resets its licence
  (`sudo fm license`). Swift calls the framework directly without it.

## Requirements

- On-device model: iOS 26+ on an Apple Intelligence iPhone (15 Pro and
  later); context is 8,192 tokens. Private Cloud Compute: iOS 27+. The app
  targets 16.4, so every use is behind `#available` with the Worker as the
  fallback.
- Native code means a Swift Expo module (like `modules/alert-actions`) and an
  Xcode Cloud build. It can't ship over the air.
- Private Cloud Compute costs nothing while Pinkslip is in the Small Business
  Program with under 2M first-time downloads. It has daily per-person limits,
  and Apple says expanded access will be paid "in the future".
- Apple's acceptable-use rules prohibit decisions "without human supervision"
  with material impact in high-risk domains, naming employment. Drafting
  answers a person reviews fits that rule. Apply for me sending on Apple's
  model alone doesn't.

## Worth doing, in order

1. **Résumé photos read on the phone** (Vision only: no Apple Intelligence,
   iOS 13+). The phone reads the photo, sends text to the existing parser, and
   the photo never leaves the device. That makes the differentiator a
   checkable fact, and it drops a vision call from the Worker. Before
   building: compare against `llama-4-scout` on the same images, and on real
   photos taken with the document camera.
   Vision text plus the on-device model is a second option that fixes the
   parser's titles, on newer phones only.
2. **Short per-job readouts on the device** (on-device model, iOS 26+), if a
   screen wants them. Extraction from text works; check summaries on real
   postings first.
3. **Draft answers for the person to review**, on the device, choice only.
   It gave no wrong answers in 30, but it's too cautious, and it has no
   probabilities, to send without review. Jev stays for Apply for me.
4. **Interview prep chat** on Private Cloud Compute, only if the owner reopens
   it. That needs the entitlement first.

Not worth it: replacing Jev, email stage, anything the crons do, or reading
résumé images with the model.

## Rerunning

The test files live in session scratchpads, which get cleared; they had to be
rewritten twice. If this comes back, move them into `scripts/` first.
`ocr.swift` renders and reads pages; `answers.swift` with `answers.json` runs
the 30 questions (`answers answers.json plain|cite device|pcc`);
`resume_model.swift` sends a page as an image or as text.
