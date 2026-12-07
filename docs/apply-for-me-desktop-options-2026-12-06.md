# Apply for me on desktop, the torn stub, and "waiting for confirmation"

Options for the three things the owner set aside to brainstorm on Dec 5.
Each has a pick marked. Nothing here is built yet.

## 1. Apply for me on the website

What the owner saw: after Check first, the answers sit below the ticket in the
same style as the job page, so it reads as part of the page. Send to
{company} under them is a full-width button, too big. Leave the job while
it's applying and nothing shows it's still going. While it fills, there's
nothing to watch.

### Check first

- **A. A dialog (pick).** Check first opens a dialog over the job: "What
  Pinkslip will send to Flexport", the resume, then the answers with their
  questions small above them. The footer has Not now and Send to Flexport at
  normal size. Editing an answer happens in the dialog. The below-the-ticket
  view stays for after it's sent, as the proof.
- **B. A side sheet.** The same contents slide in from the right over the job
  pane, and the list stays visible. It's roomier for long forms, but on a
  narrow window it covers the job completely.
- **C. Keep it inline, restyled.** A raised card with its own header and a
  normal-sized button. It's the smallest change, but it still scrolls with
  the job and can still be mistaken for part of the listing.

### Progress when you leave the job

- **A. A live pill (pick).** A small pill at the bottom of the window, like
  the phone's live bar: bot mark, "Flexport · 11 of 17", and a thin fill.
  Clicking it opens the job. It shows on every page while a send is going.
  When the send needs you it turns pink ("Flexport · 2 questions"), and it
  leaves a few seconds after the send ends.
- **B. On the rail.** A ring around the Tracker icon fills while a send is
  going, and a dot appears when one needs you. It's quiet, but it's easy to
  miss and can't say which job.
- **C. On the row only.** The job's row in each list shows the progress. It
  shows nothing while you're on Tracker or Settings.

Pills A and C can work together: the pill everywhere, and the row as well
when the job is in view.

### Something to watch while it fills

- **A. The fill moves (pick).** The button already fills as fields fill. Add
  a soft sheen that slides across the filled part every couple of seconds,
  and step the fill field by field rather than jumping. Reduced motion keeps
  the plain fill.
- **B. The bot mark works.** The mark's eyes blink or look side to side while
  it's busy. It has character, but it's small, and it's an icon animating
  next to text.
- **C. The form as it goes.** Under the button, a short log ticks down the
  fields: "Name ✓ Email ✓ Resume ✓ Work authorization…". It's the most
  honest option, but also the most text, which runs against less text.

## 2. The torn stub on desktop

On the phone, the stub tears off the ticket when an application is
confirmed (Peel) and falls into the Tracker tab. On desktop the ticket is in
the job pane and Tracker is on the left rail.

- **A. Peel, then fly to the rail (pick).** The same tear and fall, driven
  by the shared path in `packages/core/src/stub-motion.ts` and played with
  the Web Animations API. The fall bends toward the rail's Tracker icon, and
  the icon gives one small bump as the stub lands. The motion stays the same
  across devices, and the landing makes the same point: it's in Tracker now.
- **B. Peel and fall, no destination.** The stub tears and drops out of the
  pane. It's simpler, but on a wide window it falls into empty space and the
  "where did it go" answer is lost.
- **C. No tear on desktop.** The stub stays, and an Applied stamp lands on
  it. It's calm, but a signature moment is missing on the platform where
  most applying happens.

With reduced motion, any of these becomes the stamp in C.

## 3. "Sent · waiting for confirmation"

How it works now (worker/apply/sends.ts, worker/notification-kinds.ts):

- If the site shows a thank-you page, the send is submitted. The push says
  "Sent for you" and the button says "Applied Dec 6".
- If Submit was pressed but no thank-you page showed, the send is
  unconfirmed. The push says "Sent, but no confirmation yet. Check your
  email" and the button says "Sent · waiting for Flexport".
- A confirmation email that comes in later doesn't change the send. Email
  tracking moves the application in Tracker, but the button stays on
  waiting.

The owner's points: it can take two pushes to say one thing; without email
forwarding, nothing ever confirms it, so it waits forever; with forwarding,
wait a few minutes before saying anything.

- **A. One push, ever (pick).** A thank-you page sends "Applied" at once.
  With no thank-you page and email forwarding on, Pinkslip holds the push
  for up to ten minutes. If the confirmation email arrives, it sends
  "Applied, confirmed by email", and the send becomes submitted. If not, it
  sends "Sent to Flexport", with no "waiting". With no forwarding, "Sent to
  Flexport" goes out at once. The button never says waiting. It says
  "Applied Dec 6" when confirmed and "Sent Dec 6" when not. A confirmation
  that comes later still upgrades it to Applied, silently, and shows in
  Today's What changed.
- **B. Reword only.** Keep the timing and say "Sent to Flexport" in both the
  push and the button. It's a smaller change, and the waiting forever
  problem goes away. A later confirmation still means nothing and changes
  nothing.
- **C. Silent until known.** No push for an unconfirmed send until email
  confirms it or a day passes. Fewer pushes, but a person who asked for
  Apply for me hears nothing at the moment it happened.

A needs the email reader to recognize a confirmation for a send's company
and mark the send submitted. That's new Worker work, and it touches real
sends, so it lands switched off.
