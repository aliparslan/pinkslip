const phase = {
  queued: "waiting",
  running: "filling the form",
  code: "waiting for a code",
  done: "finished",
};

export const title = "Two applications to one company";

export const state = (v) => `First is ${phase[v.status.a]}, second is ${phase[v.status.b]}`;

export const step = (action) => {
  if (action.startsWith("Start")) return "that send opens the form";
  if (action.startsWith("WaitATurn")) return "the later send waits its turn";
  if (action.startsWith("OpenTheForm")) return "the form asks for a code";
  if (action.startsWith("Finish")) return "that send finishes";
  if (action === "Rest") return "nothing left to send";
  return action;
};
