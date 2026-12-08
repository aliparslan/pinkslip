import type { SavedWorkdayAccount, WorkdayAccounts } from "../../platform/autofill/auto-apply-loop";

/**
 * A Workday application for the kit, so its pages can be gone through in the
 * simulator with no account anywhere: Sign In, three pages of questions and a
 * review page in one page that swaps its content, as Workday does, each after
 * a moment of loading. The markup is Workday's (data-automation-id), so the
 * real loop and page scripts run on it. Nothing is sent: Submit only says so.
 */
export const SAMPLE_WORKDAY_URL = "https://acme.wd1.myworkdayjobs.com/en-US/careers/job/Columbus-OH/Software-Engineer_R1/apply/applyManually";

/** A Pinkslip-made account for the sample, kept in memory only. */
export function sampleWorkdayAccounts(): WorkdayAccounts {
  const kept = new Map<string, SavedWorkdayAccount>([["acme.wd1.myworkdayjobs.com", {
    email: "jordan@lee.dev", password: "sample-only", created: true, savedAt: "2026-12-07T00:00:00Z",
  }]]);
  return {
    email: async () => "jordan@lee.dev",
    newPassword: () => "sample-only",
    get: async (host) => kept.get(host) ?? null,
    save: async (host, account) => { kept.set(host, account); },
  };
}

export const SAMPLE_WORKDAY = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { font: 15px -apple-system, Helvetica, Arial, sans-serif; color: #1a1a1a; margin: 0; padding: 20px 16px 160px; background: #fff; } /* intentional: Workday's look, not the kit's */
  h1 { font-size: 20px; margin: 0 0 6px; } .step { font-size: 13px; color: #666; margin-bottom: 16px; }
  label, .ask { display: block; font-size: 13px; color: #444; margin: 14px 0 6px; } /* intentional: Workday's look, not the kit's */
  input[type=text], input[type=password], button.pick { box-sizing: border-box; width: 100%; font: 16px -apple-system, Helvetica, Arial, sans-serif; padding: 10px; border: 1px solid #bbb; border-radius: 6px; background: #fff; text-align: left; color: #1a1a1a; } /* intentional: Workday's look, not the kit's */
  button.go { margin-top: 24px; width: 100%; padding: 14px; font: 600 16px -apple-system, Helvetica, Arial, sans-serif; color: #fff; background: #0875e1; border: 0; border-radius: 6px; } /* intentional: Workday's look, not the kit's */
  ul[role=listbox] { position: fixed; left: 16px; right: 16px; top: 30%; margin: 0; padding: 6px 0; list-style: none; background: #fff; border: 1px solid #999; border-radius: 6px; box-shadow: 0 6px 20px rgba(0,0,0,.2); } /* intentional: Workday's look, not the kit's */
  li[role=option] { padding: 12px 14px; } /* intentional: Workday's look, not the kit's */
  ul[data-automation-id=selectedItemList] { position: static; border: 0; box-shadow: none; padding: 0; }
  div[role=dialog] { position: fixed; inset: 0; background: #fff; padding: 16px; } /* intentional: Workday's look, not the kit's */
  [data-automation-id=icon] { font-size: 15px; color: #0875e1; margin-bottom: 12px; } [data-automation-id=menuItem] { padding: 12px 0; border-bottom: 1px solid #eee; } /* intentional: Workday's look, not the kit's */
  .error { color: #b00020; font-size: 13px; margin-top: 12px; } .loading { color: #666; margin-top: 40px; text-align: center; }
</style></head><body><main id="app"></main>
<script>
const app = document.getElementById("app");
const text = (id, label, required) => '<label for="' + id + '">' + label + (required ? '*' : '') + '</label><input type="text" id="' + id + '"' + (required ? ' aria-required="true"' : '') + '>';
const pick = (id, label, options) => '<div><div class="ask" id="' + id + '-ask">' + label + '*</div><button class="pick" type="button" id="' + id + '" aria-haspopup="listbox" aria-label="' + label + ' Select One Required" data-options="' + options + '">Select One</button></div>';
// A search menu that lists nothing until its own search box is searched
// with Enter, as Blue Origin's School does on a phone; a lone result is
// taken at once. Optional here, so the sample still moves on.
const SCHOOLS = ["Ohio State University", "Ohio State University - Lima", "Ohio University", "Ohio Wesleyan University"];
const search = (id, label) => '<label for="' + id + '">' + label + '</label><div><ul data-automation-id="selectedItemList" role="listbox"></ul><input type="text" id="' + id + '" data-automation-id="searchBox" data-uxi-widget-type="selectinput" placeholder="Search"></div>';
const PAGES = [
  ["My Information", text("legalName--firstName", "First Name", true) + text("legalName--lastName", "Last Name", true)
    + text("address--addressLine1", "Address Line 1", true) + text("address--city", "City", true)
    + text("phoneNumber--phoneNumber", "Phone Number", true) + text("phoneNumber--extension", "Phone Extension", false)
    + pick("source--source", "How Did You Hear About Us?", "LinkedIn|Indeed|Company Website")],
  ["My Experience", text("workExperience-1--jobTitle", "Job Title", true) + text("workExperience-1--companyName", "Company", true)
    + search("education-1--schoolName", "School or University")
    + text("linkedin--linkedin", "LinkedIn", false) + text("twitter--twitter", "Twitter", false)],
  ["Application Questions", pick("primaryQuestionnaire--authorized", "Are you legally authorized to work in the United States?", "Yes|No")
    + pick("primaryQuestionnaire--noncompete", "Are you subject to a non-compete agreement?", "Yes|No")],
  ["Review", '<p>Check your application, then submit it.</p>'],
];
let at = -1;
const loading = (then) => { app.innerHTML = '<div class="loading">Loading…</div>'; setTimeout(then, 1800); };
const signIn = () => {
  app.innerHTML = '<h1>Sign In</h1><form onsubmit="return false">'
    + '<label for="email">Email Address*</label><input type="text" id="email" data-automation-id="email" aria-required="true">'
    + '<label for="password">Password*</label><input type="password" id="password" data-automation-id="password" aria-required="true">'
    + '<button class="go" type="button" data-automation-id="signInSubmitButton">Sign In</button></form>';
  app.querySelector("[data-automation-id=signInSubmitButton]").addEventListener("click", () => loading(() => show(0)));
};
const show = (index) => {
  at = index;
  const [title, body] = PAGES[index];
  const last = index === PAGES.length - 1;
  app.innerHTML = '<h1>Software Engineer</h1><div class="step" data-automation-id="progressBarActiveStep">current step ' + (index + 1) + ' of ' + PAGES.length + title + '</div>'
    + body + '<div class="error" id="error"></div><button class="go" type="button" data-automation-id="pageFooterNextButton">' + (last ? 'Submit' : 'Save and Continue') + '</button>';
  let lists = 0;
  app.querySelectorAll("button[aria-haspopup=listbox]").forEach((button) => button.addEventListener("click", () => {
    const list = document.createElement("ul");
    list.setAttribute("role", "listbox"); list.id = "list" + (lists += 1); list.tabIndex = -1;
    const close = () => { list.remove(); button.removeAttribute("aria-controls"); };
    ["Select One", ...button.dataset.options.split("|")].forEach((name, i) => {
      const option = document.createElement("li");
      option.setAttribute("role", "option"); option.setAttribute("data-value", i ? "v" + i : ""); option.textContent = name;
      option.addEventListener("click", () => { button.textContent = name; button.setAttribute("aria-label", button.getAttribute("aria-label").replace(/Select One|Yes|No|LinkedIn|Indeed|Company Website/, name)); close(); });
      list.append(option);
    });
    list.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
    document.body.append(list); button.setAttribute("aria-controls", list.id); list.focus();
  }));
  app.querySelectorAll("input[data-uxi-widget-type=selectinput]").forEach((input) => input.addEventListener("click", () => {
    if (document.querySelector("div[role=dialog]")) return;
    const selected = input.parentElement.querySelector("[data-automation-id=selectedItemList]");
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.innerHTML = '<div data-automation-id="responsiveMonikerPrompt"><div data-automation-id="icon">Close</div><input type="text" data-automation-id="searchBox" data-uxi-widget-type="selectinput" placeholder="Search"><div data-automation-id="activeListContainer" role="listbox"></div></div>';
    document.body.append(dialog);
    const choose = (name) => { selected.innerHTML = '<li role="option">' + name + '</li>'; dialog.remove(); };
    const list = (names) => {
      const container = dialog.querySelector("[data-automation-id=activeListContainer]");
      container.innerHTML = (names.length ? names : ["No Items."]).map((name) => '<div role="option" data-automation-id="menuItem"><div data-automation-id="promptLeafNode"><div data-automation-id="promptOption" data-automation-label="' + name + '">' + name + '</div></div></div>').join("");
      if (names.length) container.querySelectorAll("[data-automation-id=promptLeafNode]").forEach((leaf) => leaf.addEventListener("click", () => choose(leaf.textContent)));
    };
    dialog.querySelector("[data-automation-id=icon]").addEventListener("click", () => dialog.remove());
    const box = dialog.querySelector("input");
    box.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      const words = box.value.toLowerCase().split(" ").filter(Boolean);
      const found = SCHOOLS.filter((name) => words.every((word) => name.toLowerCase().includes(word)));
      setTimeout(() => (found.length === 1 ? choose(found[0]) : list(found)), 600);
    });
    list([]);
  }));
  app.querySelector("[data-automation-id=pageFooterNextButton]").addEventListener("click", () => {
    const empty = [...app.querySelectorAll("[aria-required=true]")].filter((input) => !input.value)
      .concat([...app.querySelectorAll("button[aria-haspopup=listbox]")].filter((button) => button.textContent === "Select One"));
    if (empty.length) { app.querySelector("#error").textContent = "Errors found: " + empty.length + " required field" + (empty.length === 1 ? "" : "s"); return; }
    if (last) { app.innerHTML = '<h1>Sample only</h1><p>Nothing was sent. This is the kit\\'s sample Workday.</p>'; return; }
    loading(() => show(index + 1));
  });
};
signIn();
</script></body></html>`;
