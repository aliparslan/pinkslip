# Written answers: Haiku and Sonnet side by side (Dec 8, 2026)

The made-up applicant Jordan Lee (Ohio State CS, a year at Root Insurance, a Coinbase internship, a bus-arrivals side project, a hackathon win) answers ten written questions, two per job, against real public job descriptions. Same prompt and rules for both. Nothing here is a real person's. "Left blank" means the model judged the facts too thin to answer honestly, which is what it should do for a question it can't back up.


## My read (Claude's)

- Both stay inside the facts after one added rule ("don't fill in how or why something happened"). The first run, without it, had Sonnet adding steps the resume doesn't state, such as "TypeScript on the client side".
- Both left the disagreement story and "anything else?" blank, which is right: the resume says nothing about either.
- Sonnet reads a little warmer and more complete. Haiku is plainer, and once left an optional question blank that Sonnet answered (6).
- Haiku costs under a tenth of a cent an answer; Sonnet about 1.6 cents. Same speed.
- My pick is Haiku, which is what the build uses. Switching is one line (`DRAFTER_MODEL` in `worker/apply/drafter.ts`).

## 1. Why Figma?

Developer Advocate, Payload at Figma

**Haiku**

The role pairs technical content for developers with working through community issues, and I have done both kinds of work. At Coinbase I wrote the alerting runbook that the on-call team adopted, and as a teaching assistant I led weekly labs for 40 students in Systems II. I also built COTA Live, a web app with about 300 weekly users, so I have shipped something other people use.

**Sonnet**

This role centers on technical content, demos, and helping developers get working with a product, which is close to work I have already done. As a teaching assistant I led weekly labs for 40 students in Systems II, and at Coinbase I wrote the alerting runbook the on-call team adopted. I also built COTA Live, a web app with about 300 weekly users, in Rust and React. I haven't used Payload professionally, but I work daily in TypeScript and Go and want to apply that to developer advocacy.

## 2. What excites you about this role?

Developer Advocate, Payload at Figma

**Haiku**

What draws me to this role is the mix of hands-on engineering and teaching other developers. As a teaching assistant, I led weekly labs for 40 students in Systems II, covering C, memory and concurrency, and at Coinbase I wrote an alerting runbook that the on-call team adopted. I have not worked with Payload directly, but I build with TypeScript and React, and I want to help developers use tools like this in their own real projects.

**Sonnet**

This role asks for technical content, community engagement and triaging GitHub issues, and I have done related work. I built COTA Live, a web app with about 300 weekly users, and I won best use of data at HackOHI/O 2024 with Sift, a tool that groups duplicate bug reports. That bug report work is close to the issue triage the role describes. I also led weekly labs for 40 students as a teaching assistant, and I wrote an alerting runbook at Coinbase that the on-call team adopted. I don't have hands-on Payload experience yet, but explaining technical work to other developers is something I have already done.

## 3. Tell us about a project you're proud of.

Applications Developer, Workday at Robinhood

**Haiku**

I built COTA Live, a web app that shows Columbus bus arrivals from the transit agency's GTFS-realtime feed. It has about 300 weekly users. I wrote the backend in Rust, the front end in React, and deployed it on Fly.io. The project takes a live data feed from another organization and turns it into a tool people use every week. That is close to what this role asks for: taking data from source systems and building solutions that people across the business can rely on. I also build APIs at Root Insurance, where I cut a claims endpoint's p95 latency from 900 ms to 180 ms by batching policy lookups.

**Sonnet**

The project I'm proudest of is COTA Live, a web app I built in 2025 that shows Columbus bus arrivals from the transit agency's GTFS-realtime feed. It has a Rust backend and a React front end, and it runs on Fly.io. About 300 people use it each week, which means something I built is part of other people's daily routines. It also gave me practice owning a system from the data feed through to the interface people see. That fits the Applications Developer role, which asks for reliable systems that people depend on. I haven't worked in Workday, but I like building systems that other people rely on.

## 4. Describe a technical challenge you faced and how you solved it.

Applications Developer, Workday at Robinhood

**Haiku**

At Root Insurance, I work on the claims APIs that serve the mobile app's claim flow. The claims status endpoint had a p95 latency of 900 ms. I cut that to 180 ms by batching policy lookups. The job's focus on improving system performance is the part of this work I have done most directly. I have not worked in Workday, but I have built and tuned backend services in Go and TypeScript that people depend on every day.

**Sonnet**

At Root Insurance, I work on claims APIs in Go and TypeScript that serve the mobile app's claim flow. The claims status endpoint had a p95 latency of 900 ms. I cut it to 180 ms by batching policy lookups. At Coinbase, I built a ledger reconciliation service in Go that flags mismatched balances between two internal systems, and I wrote the alerting runbook the on-call team adopted for reconciliation failures. I haven't administered Workday, so I can't claim that experience. The work above is where I've done performance and data-matching problems, which is what I would bring to Workday integrations and data flows.

## 5. Please share an example of a technical demo, talk, article, video, or other resource you personally created for a developer audience. What did you create, who was it for, and what impact did it have?

Software Engineer - Backend at Databricks · optional

**Haiku**

During my internship as a Software Engineer Intern at Coinbase in 2025, I wrote the alerting runbook for reconciliation failures. The audience was the on-call team, and they adopted it. The runbook relates to the ledger reconciliation service I built in Go, which flags mismatched balances between two internal systems. Working on services that check and store large amounts of data is close to what this Backend role describes, and that is the kind of work I have done so far.

**Sonnet**

The closest example is the alerting runbook I wrote during my Coinbase internship. I had built a ledger reconciliation service in Go that flags mismatched balances between two internal systems, and the runbook covered how to handle its reconciliation failures. It was written for the on-call team, and they adopted it as their runbook for those failures. I also led weekly labs for 40 students in Systems II at Ohio State, covering C, memory, and concurrency. I haven't published articles or given conference talks, so those are the two things I've made to help other engineers and students.

## 6. What are you hoping to learn in your first year?

Software Engineer - Backend at Databricks · optional

**Haiku**

_Left blank._

**Sonnet**

I want to learn how large-scale data is stored and accessed on cloud storage backends, since that is the core of the service platforms this team builds. My work so far has been in Go on smaller pieces of that area: a ledger reconciliation service at Coinbase, and claims APIs at Root, where I cut a status endpoint's p95 latency from 900 ms to 180 ms by batching policy lookups. I would like to take that kind of performance work to services at a much larger scale. I also want to learn how the team designs, reviews, and ships to production, and to pick up its engineering practices through code review.

## 7. Why are you interested in this team? (500 characters max)

Backend Engineer, Developer & End-user Experience Platform at Stripe

**Haiku**

The team's work on balance management and APIs that handle billions of money movement requests is close to what I did at Coinbase, where I built a Go service that flags mismatched balances between two internal systems. At Root Insurance I build claims APIs in Go and TypeScript, and I cut one endpoint's p95 latency from 900 ms to 180 ms. This role puts that kind of API and reliability work at a much larger scale.

**Sonnet**

The DEEP team builds APIs and services that handle money movement, and that matches the work I've done. At Coinbase I built a Go ledger reconciliation service that flags mismatched balances between two internal systems. At Root I build Go and TypeScript claims APIs and cut one endpoint's p95 latency from 900 ms to 180 ms. I'd like to keep building ergonomic backend APIs around money.

## 8. Is there anything else you'd like us to know?

Backend Engineer, Developer & End-user Experience Platform at Stripe · optional

**Haiku**

_Left blank._

**Sonnet**

_Left blank._

## 9. Cover letter

Community Engineer, AI & Developer Experience at Cloudflare · optional

**Haiku**

I am a software engineer who likes to build things and then explain them to others. At Coinbase I wrote the alerting runbook that the on-call team adopted for reconciliation failures. As a teaching assistant, I led weekly labs for 40 students in Systems II, which covered C, memory, and concurrency. I built COTA Live, a web app that shows Columbus bus arrivals from the transit agency's GTFS-realtime feed, and it has about 300 weekly users. I also built Sift, a tool that groups duplicate bug reports using embeddings, and it won best use of data at HackOHI/O 2024. I would bring that mix of building and teaching to Cloudflare's developer demos, code samples, and community conversations.

**Sonnet**

I'm a software engineer at Root Insurance, where I build claims APIs in Go and TypeScript and cut a claims status endpoint's p95 latency from 900 ms to 180 ms by batching policy lookups. This role asks for someone who can build demos and explain the technical choices behind them. I have done versions of that. As a teaching assistant at Ohio State, I led weekly labs for 40 students in Systems II, covering C, memory, and concurrency. At Coinbase, I wrote the alerting runbook the on-call team adopted for reconciliation failures. I also built COTA Live, a Rust and React web app for Columbus bus arrivals that has about 300 weekly users, and won best use of data at HackOHI/O 2024 with Sift, a tool that groups duplicate bug reports using embeddings. I'd bring that building and explaining to Cloudflare's developer community.

## 10. Tell us about a time you disagreed with a teammate and what happened.

Community Engineer, AI & Developer Experience at Cloudflare

**Haiku**

_Left blank._

**Sonnet**

_Left blank._

## Cost and time

- Haiku: $0.0071 for ten answers, 4.1 s each on average.
- Sonnet: $0.1596 for ten answers, 3.3 s each on average.
