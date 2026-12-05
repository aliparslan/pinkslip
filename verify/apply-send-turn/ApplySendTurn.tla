---- MODULE ApplySendTurn ----
\* Two Greenhouse sends to one company, in the order ApplySendWorkflow runs them.
\*
\* Sends are "a" then "b" (a was created first). sendsTurn in worker/apply/sends.ts
\* lets a start and holds b while a is queued, running, or waiting for a code.
\* ApplySendWorkflow.run then starts b anyway once its checks are used up
\* (worker/apply/send-workflow.ts, the loop that does not return).
\*
\* Wait FALSE is the code before a3d0cefa: nothing waited, so both opened.
\* FallThrough FALSE is the promise in the sendsTurn comment, which the
\* workflow does not implement.

EXTENDS Naturals, FiniteSets

CONSTANTS MaxChecks, Wait, FallThrough

VARIABLES status, checks

Sends == {"a", "b"}
\* queued is included because sendsTurn treats a send still in line as ahead.
Blocking == {"queued", "running", "code"}
vars == <<status, checks>>

Before(self, other) == other = "a" /\ self = "b"

ItsTurn(self) ==
  ~\E other \in Sends :
    Before(self, other) /\ status[other] \in Blocking

Init ==
  /\ status = [s \in Sends |-> "queued"]
  /\ checks = [s \in Sends |-> 0]

\* step.do("open, fill and submit") after the wait loop.
Start(self) ==
  /\ status[self] = "queued"
  /\ \/ ~Wait
     \/ ItsTurn(self)
     \/ (FallThrough /\ checks[self] >= MaxChecks)
  /\ status' = [status EXCEPT ![self] = "running"]
  /\ UNCHANGED checks

\* One pass of the for loop when sendsTurn is false.
WaitATurn(self) ==
  /\ Wait
  /\ status[self] = "queued"
  /\ ~ItsTurn(self)
  /\ checks[self] < MaxChecks
  /\ checks' = [checks EXCEPT ![self] = @ + 1]
  /\ UNCHANGED status

\* runSend reached code_needed. A code email can arrive.
OpenTheForm(self) ==
  /\ status[self] = "running"
  /\ status' = [status EXCEPT ![self] = "code"]
  /\ UNCHANGED checks

Finish(self) ==
  /\ status[self] = "code"
  /\ status' = [status EXCEPT ![self] = "done"]
  /\ UNCHANGED checks

\* Both sends have finished. A stutter so the end state is not a deadlock.
Rest ==
  /\ \A self \in Sends : status[self] = "done"
  /\ UNCHANGED vars

Next ==
  \/ \E self \in Sends :
      Start(self) \/ WaitATurn(self) \/ OpenTheForm(self) \/ Finish(self)
  \/ Rest

Spec == Init /\ [][Next]_vars

\* The sentence in sendsTurn: a company only ever has one code on its way.
\* "running" is included because that send is already past the wait and a
\* code can be emailed the moment Submit is pressed.
OneCodeOnItsWay ==
  Cardinality({s \in Sends : status[s] \in {"running", "code"}}) <= 1

====
