import { expect, test, type Page } from "@playwright/test";
import { FILL_FORM_FUNCTION, READ_DROPDOWNS_BODY, READ_FORM_BODY, READ_WORKDAY_FORM_BODY, SNAPSHOT_MENU_FUNCTION, SUBMIT_FORM_BODY, WORKDAY_ACCOUNT_FUNCTION } from "../src/platform/autofill/scripts.generated";
import { SUBMIT_BUTTON } from "../src/platform/autofill/submit-button";
import { PLACE_MATCH_CASES } from "../../../shared/place-match-cases";

/** A Greenhouse-style form: labelled inputs, a required marker, a select,
 * radios, a consent checkbox, a resume upload and a submit button. */
const FORM = `<!doctype html><html><body>
<form id="application" onsubmit="event.preventDefault(); document.body.innerHTML = '<h1>Thank you for applying</h1>'; history.pushState({}, '', '/confirmation');">
  <label for="first">First Name *</label><input id="first" name="first_name" required>
  <label for="email">Email *</label><input id="email" name="email" type="email" required>
  <label for="phone">Phone</label><input id="phone" name="phone" type="tel">
  <label for="auth">Are you legally authorized to work in the United States? *</label>
  <select id="auth" name="auth" required><option value="">Select...</option><option>Yes</option><option>No</option></select>
  <fieldset><legend>Will you require sponsorship? *</legend>
    <label><input type="radio" name="sponsor" value="yes" required> Yes</label>
    <label><input type="radio" name="sponsor" value="no"> No</label>
  </fieldset>
  <label for="why">Why do you want to work here?</label><textarea id="why" name="why"></textarea>
  <label><input type="checkbox" id="consent" required> I agree to the privacy policy</label>
  <label for="resume">Resume/CV *</label><input id="resume" type="file" accept=".pdf" required>
  <button type="submit">Submit application</button>
</form></body></html>`;

/** Ashby's markup, from Plaid's form: required marked by a class and drawn
 * with CSS, a location search whose label names an id nothing has, and
 * checkbox and radio groups whose question is a <label> in the fieldset,
 * under a section heading. */
const ASHBY = `<!doctype html><html><head><style>._required_x::after { content: "*"; }</style></head><body>
<div class="banner"><p>This job has application limits</p></div>
<div data-field-path="name"><label class="_heading _required_x" for="name">Name</label><input id="name" name="name" type="text" value=""></div>
<div data-field-path="employed"><label class="_heading _required_x" for="employed">Have you ever been previously employed by Plaid?</label>
  <div class="yesno"><button aria-pressed="false" data-option="yes">Yes</button><button aria-pressed="false" data-option="no">No</button><input type="checkbox" tabindex="-1" name="employed"></div></div>
<div data-field-path="_systemfield_location"><label class="_heading _required_x" for="_systemfield_location">Location</label>
  <div><input placeholder="Start typing..." aria-autocomplete="list" role="combobox" value=""><button></button></div></div>
<div class="section"><h2>AI &amp; Interest in Working at Plaid</h2>
  <div data-field-path="why"><fieldset><label class="_heading _required_x" for="why">Why are you interested in working at Plaid? Select all that apply.</label>
    <div><span><input type="checkbox" id="why-option" name="Plaid's Mission"></span><label for="why-option">Plaid's Mission</label></div>
    <div><span><input type="checkbox" id="why-option" name="Company Culture"></span><label for="why-option">Company Culture</label></div>
  </fieldset></div>
  <div data-field-path="rate"><fieldset><label class="_heading _required_x" for="rate">How would you rate Plaid's position in AI?</label>
    <div><input type="radio" id="rate-option" name="rate"><label for="rate-option">1 - Slightly below average</label></div>
    <div><input type="radio" id="rate-option" name="rate"><label for="rate-option">2 - About average</label></div>
  </fieldset></div>
  <div data-field-path="github"><label class="_heading" for="github">GitHub</label><input id="github" name="github" type="url" value=""></div>
</div>
</body></html>`;

/** Lever's markup: plain HTML where each question's <label> wraps its own
 * control, a link stands in for the upload button, each radio's label is
 * nested in the question's, and the disability form asks for a signature. */
const LEVER = `<!doctype html><html><head><meta charset="utf-8"></head><body><form id="application-form"><ul>
<li class="application-question resume"><label><div class="application-label">Resume/CV <span class="required">✱</span></div><div class="application-field"><a href="#" class="postings-btn template-btn-utility"><span class="filename"></span>ATTACH RESUME/CV</a><input type="file" name="resume" required></div></label></li>
<li class="application-question"><label><div class="application-label">Full name <span class="required">✱</span></div><div class="application-field"><input type="text" name="name" required></div></label></li>
</ul>
<div class="application-question"><label><div class="application-label">Gender</div><div class="application-field"><div class="application-dropdown"><select name="eeo[gender]"><option value="">Select ...</option><option value="Male">Male</option><option value="Female">Female</option></select></div></div><div class="note">About each option</div></label></div>
<div class="application-question"><label><div class="application-label multiple-choice">Race</div><div class="application-field"><ul data-qa="multiple-choice"><li><label><input type="radio" name="eeo[race]" value="Hispanic or Latino"><span class="eeo-option-text">Hispanic or Latino</span></label></li><li><label><input type="radio" name="eeo[race]" value="White"><span class="eeo-option-text">White</span></label></li></ul></div></label></div>
<div class="application-question"><label><div class="application-label">Name</div><div class="application-field"><input type="text" name="eeo[disabilitySignature]"></div></label></div>
<li class="application-question custom-question"><div class="application-label full-width university"><div class="text">Which school do you attend?<span class="required">✱</span></div></div><div class="application-field full-width"><div class="application-university"><select class="select2-hidden-accessible" tabindex="-1" aria-hidden="true" required name="cards[x][field1]" style="position:absolute;clip:rect(0 0 0 0);width:1px;height:1px"><option value="">Select a university</option><option value="MIT">MIT</option><option value="Stanford">Stanford</option></select><span class="select2 select2-container"><span class="selection">Select a university</span></span></div></div></li>
<button type="button" id="apply-linkedin">Apply with LinkedIn</button>
<button id="hcaptchaSubmitBtn" type="submit" style="display:none"></button>
<button id="btn-submit" type="button">Submit application</button>
</form></body></html>`;

interface Control { ref: string; kind: string; label: string; required: boolean; options: string[]; value: string | string[] | null }

const read = async (page: Page) => JSON.parse(await page.evaluate(`(async () => { ${READ_FORM_BODY} })()`)) as { submitted: boolean; controls: Control[]; step: string | null };
const readWorkday = async (page: Page) => JSON.parse(await page.evaluate(`(async () => { ${READ_WORKDAY_FORM_BODY} })()`)) as { submitted: boolean; controls: Control[]; step: string | null };
const fill = (page: Page, request: unknown) => page.evaluate(`(async () => JSON.stringify(await (${FILL_FORM_FUNCTION})(${JSON.stringify(request)})))()`)
  .then((value) => JSON.parse(value as string) as { outcomes: Record<string, string> });

test("reads the form as a person sees it", async ({ page }) => {
  await page.route("https://boards.example.com/**", (route) => route.fulfill({ contentType: "text/html", body: FORM }));
  await page.goto("https://boards.example.com/jobs/1");
  const { submitted, controls } = await read(page);
  expect(submitted).toBe(false);
  const byLabel = Object.fromEntries(controls.map((control) => [control.label, control]));
  expect(byLabel["First Name"]).toMatchObject({ kind: "text", required: true, value: null });
  expect(byLabel["Email"]?.kind).toBe("email");
  expect(byLabel["Are you legally authorized to work in the United States?"]).toMatchObject({ kind: "select", options: ["Yes", "No"] });
  expect(byLabel["Will you require sponsorship?"]).toMatchObject({ kind: "radio", options: ["Yes", "No"] });
  expect(byLabel["Resume/CV"]?.kind).toBe("file");
});

test("reads Lever's questions without the options and buttons around them", async ({ page }) => {
  await page.route("https://jobs.lever.co/**", (route) => route.fulfill({ contentType: "text/html", body: LEVER }));
  await page.goto("https://jobs.lever.co/acme/1/apply");
  const { controls } = await read(page);
  const byLabel = Object.fromEntries(controls.map((control) => [control.label, control]));
  // No "Name": the disability form's signature stays the person's to give.
  expect(Object.keys(byLabel).sort()).toEqual(["Full name", "Gender", "Race", "Resume/CV", "Which school do you attend?"]);
  expect(byLabel["Resume/CV"]).toMatchObject({ kind: "file", required: true });
  expect(byLabel["Gender"]?.options).toEqual(["Male", "Female"]);
  expect(byLabel["Race"]?.options).toEqual(["Hispanic or Latino", "White"]);
  // Hidden behind a search widget, but required: left out, Submit fails in silence.
  expect(byLabel["Which school do you attend?"]).toMatchObject({ kind: "select", required: true, options: ["MIT", "Stanford"] });
});

test("Go to Submit finds Lever's real button, not its hidden one", async ({ page }) => {
  await page.route("https://jobs.lever.co/**", (route) => route.fulfill({ contentType: "text/html", body: LEVER }));
  await page.goto("https://jobs.lever.co/acme/1/apply");
  expect(await page.evaluate(`(${SUBMIT_BUTTON}).id`)).toBe("btn-submit");
});

test("fills each kind of field, attaches the resume, and submits", async ({ page }) => {
  await page.route("https://boards.example.com/**", (route) => route.fulfill({ contentType: "text/html", body: FORM }));
  await page.goto("https://boards.example.com/jobs/1");
  const { controls } = await read(page);
  const ref = (label: string) => controls.find((control) => control.label === label)!;
  const steps = [
    { ...ref("First Name"), value: "Avery" },
    { ...ref("Email"), value: "avery@example.com" },
    { ...ref("Are you legally authorized to work in the United States?"), value: "Yes" },
    { ...ref("Will you require sponsorship?"), value: "No" },
    { ...ref("Why do you want to work here?"), value: "I like the product." },
    { ...ref("I agree to the privacy policy"), value: "yes" },
  ].map(({ ref: stepRef, kind, value }) => ({ ref: stepRef, kind, value }));
  for (const step of steps) {
    const report = await fill(page, { steps: [step], resume: null });
    expect(report.outcomes[step.ref], step.ref).toBe("filled");
  }
  const resume = ref("Resume/CV");
  const upload = await fill(page, { steps: [{ ref: resume.ref, kind: "file", value: "resume" }], resume: { name: "resume.pdf", base64: Buffer.from("%PDF-1.4 test").toString("base64") } });
  expect(upload.outcomes[resume.ref]).toBe("filled");

  await expect(page.locator("#first")).toHaveValue("Avery");
  await expect(page.locator("#auth")).toHaveValue("Yes");
  await expect(page.locator("input[name=sponsor][value=no]")).toBeChecked();
  await expect(page.locator("#consent")).toBeChecked();
  expect(await page.locator("#resume").evaluate((input: HTMLInputElement) => input.files?.[0]?.name)).toBe("resume.pdf");

  const after = await read(page);
  expect(after.controls.filter((control) => control.required && (control.value === null || control.value.length === 0)).map((control) => control.label)).toEqual([]);
  const submit = JSON.parse(await page.evaluate(`(async () => { ${SUBMIT_FORM_BODY} })()`) as string) as { status: string };
  expect(submit.status).toBe("submitted");
  expect((await read(page)).submitted).toBe(true);
});

test("reads Ashby's questions, required marks and location search", async ({ page }) => {
  await page.route("https://jobs.example.com/**", (route) => route.fulfill({ contentType: "text/html", body: ASHBY }));
  await page.goto("https://jobs.example.com/plaid/1/application");
  const { controls } = await read(page);
  const summary = controls.map((control) => [control.kind, control.label, control.required]);
  expect(summary).toEqual([
    ["buttons", "Have you ever been previously employed by Plaid?", true],
    ["text", "Name", true],
    ["combobox", "Location", true],
    ["url", "GitHub", false],
    ["radio", "How would you rate Plaid's position in AI?", true],
    ["checkboxes", "Why are you interested in working at Plaid? Select all that apply.", true],
  ]);
});

test("knows Ashby's sent application, in its own words or the company's", async ({ page }) => {
  // Ashby swaps the form for its success box in place; the page's own
  // inputs (a search, a hidden form) can still be there.
  const sent = (words: string) => `<!doctype html><html><body><input type="search" placeholder="Search jobs">
<div class="ashby-application-form-success-container"><div role="status"><h2>Success</h2><p>${words}</p></div></div></body></html>`;
  await page.route("https://jobs.example.com/**", (route) => route.fulfill({ contentType: "text/html",
    body: route.request().url().includes("custom") ? sent("Thanks! The team reads every one.") : sent("Your application was successfully submitted. We'll contact you if there are next steps.") }));
  await page.goto("https://jobs.example.com/ramp/1/application");
  expect((await read(page)).submitted).toBe(true);
  await page.goto("https://jobs.example.com/custom/1/application");
  expect((await read(page)).submitted).toBe(true);
});

test("counts Ashby's resume chip as attached, though its input is empty again", async ({ page }) => {
  // Ashby takes the file, empties its input and shows the name with a delete button.
  const body = `<!doctype html><html><head><style>._required_x::after { content: "*"; }</style></head><body>
<div data-field-path="_systemfield_resume"><label class="_heading _required_x" for="_systemfield_resume">Resume</label>
  <div class="_fileUpload"><div class="_uploaded"><span>Ali_Arslan_Resume.pdf</span><button aria-label="Delete">×</button></div>
  <input id="_systemfield_resume" type="file" tabindex="-1"></div></div>
<div data-field-path="cover"><label class="_heading" for="cover">Cover letter</label>
  <div class="_fileUpload"><button>Upload File</button><span>(.pdf, .docx)</span><input id="cover" type="file" tabindex="-1"></div></div>
</body></html>`;
  await page.route("https://jobs.example.com/**", (route) => route.fulfill({ contentType: "text/html", body }));
  await page.goto("https://jobs.example.com/render/1/application");
  const { controls } = await read(page);
  const byLabel = Object.fromEntries(controls.map((control) => [control.label, control]));
  expect(byLabel["Resume"]).toMatchObject({ kind: "file", required: true, value: "Ali_Arslan_Resume.pdf" });
  expect(byLabel["Cover letter"]).toMatchObject({ kind: "file", value: null });
});

test("says when Submit brings up a box for an emailed code, without the whole wait", async ({ page }) => {
  const body = `<!doctype html><html><body><form onsubmit="event.preventDefault(); document.body.innerHTML = '<p>Enter the security code we sent to your email</p><input id=code name=security_code>';">
<label for="n">Name</label><input id="n" value="Ali"><button type="submit">Submit application</button></form></body></html>`;
  await page.route("https://boards.example.com/**", (route) => route.fulfill({ contentType: "text/html", body }));
  await page.goto("https://boards.example.com/jobs/2");
  const started = Date.now();
  const report = JSON.parse(await page.evaluate(`(async () => { ${SUBMIT_FORM_BODY} })()`) as string) as { status: string };
  expect(report.status).toBe("code");
  expect(Date.now() - started).toBeLessThan(3_000);
});

/** The email sign-in in front of a Workday application, field for field from
 * NVIDIA's: a password box, and a text field only a bot would fill. */
const WORKDAY_SIGN_IN = `<!doctype html><html><body><form>
  <label for="email">Email Address*</label><input id="email" data-automation-id="email" type="text" aria-required="true">
  <label for="password">Password*</label><input id="password" data-automation-id="password" type="password" aria-required="true" value="hunter2">
  <label for="trap">Enter website. This input is for robots only, do not enter if you're human.</label><input id="trap" data-automation-id="beecatcher" type="text">
  <button type="submit">Sign In</button>
</form></body></html>`;

/** Workday's signed-in application, from NVIDIA's: dropdowns whose lists exist
 * only while open and close on Escape to the list that has focus, a question
 * with no label of its own, a menu with its picks beside it, date boxes, and
 * the Terms box. */
const WORKDAY_PAGE = `<!doctype html><html><body>
<div data-automation-id="progressBarActiveStep">current step 3 of 5Application Questions</div>
<button id="languageSelectorButton" aria-haspopup="listbox" data-options="English|Deutsch"></button>
<div><label for="country--country">Country*</label><button id="country--country" aria-haspopup="listbox" aria-label="Country United States of America Required" data-options="United States of America|Canada">United States of America</button></div>
<div><label for="address--countryRegion">State</label><button id="address--countryRegion" aria-haspopup="listbox" aria-label="State Select One" data-options="Alabama|Virginia">Select One</button></div>
<div><div class="ask">Are you legally authorized to work here?*</div><button id="primaryQuestionnaire--a" aria-haspopup="listbox" aria-label="Are you legally authorized to work here? Select One Required" data-options="Yes|No">Select One</button></div>
<div><label for="source--source">How Did You Hear About Us?*</label><div><ul data-automation-id="selectedItemList" role="listbox"><li role="option">NVIDIA.COM</li></ul><input id="source--source" data-automation-id="searchBox" data-uxi-widget-type="selectinput" aria-required="true"></div></div>
<div><label for="skills--skills">Skills</label><div><input id="skills--skills" data-automation-id="searchBox" data-uxi-widget-type="selectinput"></div></div>
<div><input id="workExperience-40--startDate-dateSectionMonth-input" role="spinbutton" data-automation-id="dateSectionMonth-input" aria-label="Month" aria-required="true"><input id="education-49--firstYearAttended-dateSectionYear-input" role="spinbutton" data-automation-id="dateSectionYear-input" aria-label="Year"></div>
<div><label for="termsAndConditions--acceptTermsAndAgreements">Yes, I have read and consent to the terms and conditions*</label><input type="checkbox" id="termsAndConditions--acceptTermsAndAgreements" aria-required="true"></div>
<script>
let lists = 0;
document.querySelectorAll("button[aria-haspopup=listbox]").forEach((button) => button.addEventListener("click", () => {
  window.opened = (window.opened || 0) + 1;
  const list = document.createElement("ul");
  list.setAttribute("role", "listbox"); list.id = "list" + (lists += 1); list.tabIndex = -1;
  const close = () => { list.remove(); button.removeAttribute("aria-controls"); };
  ["Select One", ...button.dataset.options.split("|")].forEach((name, index) => {
    const option = document.createElement("li");
    option.setAttribute("role", "option"); option.setAttribute("data-value", index ? "v" + index : ""); option.textContent = name;
    option.addEventListener("click", () => { button.textContent = name; close(); });
    list.append(option);
  });
  list.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  document.body.append(list); button.setAttribute("aria-controls", list.id); list.focus();
}));
</script></body></html>`;
const openWorkday = async (page: Page, origin = "https://nvidia.wd5.myworkdayjobs.com") => {
  await page.route(`${origin}/**`, (route) => route.fulfill({ contentType: "text/html", body: WORKDAY_PAGE }));
  await page.goto(`${origin}/site/job/place/title/apply`);
};
const readDropdowns = (page: Page) => page.evaluate(`(async () => { ${READ_DROPDOWNS_BODY} })()`);

test("reads Workday's page as questions, without opening anything", async ({ page }) => {
  await openWorkday(page);
  const { controls, step } = await readWorkday(page);
  expect(step).toBe("current step 3 of 5Application Questions");
  expect(await page.evaluate("window.opened ?? 0")).toBe(0);
  expect(controls.map(({ label, kind, required, value }) => [label, kind, required, value])).toEqual([
    ["Country", "select", true, "United States of America"],
    ["State", "select", false, null],
    ["Are you legally authorized to work here?", "select", true, null],
    ["How Did You Hear About Us?", "combobox", true, "NVIDIA.COM"],
    ["Skills", "combobox", false, null],
    ["Work experience: start date month", "date", true, null],
    ["Education: first year attended", "date", false, null],
    ["Yes, I have read and consent to the terms and conditions", "checkbox", true, null],
  ]);
});

test("opens each unanswered Workday dropdown once, and closes it", async ({ page }) => {
  await openWorkday(page);
  await readWorkday(page);
  await readDropdowns(page);
  expect(await page.evaluate("window.opened")).toBe(2);
  expect(await page.locator("ul[id^=list]").count()).toBe(0);
  await readDropdowns(page);
  expect(await page.evaluate("window.opened")).toBe(2);
  const { controls } = await readWorkday(page);
  expect(controls.find((control) => control.label === "State")?.options).toEqual(["Alabama", "Virginia"]);
  expect(controls.find((control) => control.label === "Are you legally authorized to work here?")?.value).toBeNull();
});

test("picks a Workday dropdown's option, and closes it when none fits", async ({ page }) => {
  await openWorkday(page);
  const { controls } = await readWorkday(page);
  const ref = (label: string) => controls.find((control) => control.label === label)!.ref;
  const state = ref("State");
  expect((await fill(page, { steps: [{ ref: state, kind: "select", value: "Mars" }], resume: null })).outcomes[state]).toBe("no_match");
  expect(await page.locator("ul[id^=list]").count()).toBe(0);
  expect((await fill(page, { steps: [{ ref: state, kind: "select", value: "Virginia" }], resume: null })).outcomes[state]).toBe("filled");
  expect(await page.locator("#address--countryRegion").textContent()).toBe("Virginia");
  expect(await page.locator("ul[id^=list]").count()).toBe(0);
});

test("ticks Workday's Terms box, and types nothing into its menus", async ({ page }) => {
  await openWorkday(page);
  const { controls } = await readWorkday(page);
  const terms = controls.find((control) => /terms and conditions/i.test(control.label))!;
  const steps = controls.filter((control) => ["checkbox", "combobox"].includes(control.kind))
    .map((control) => ({ ref: control.ref, kind: control.kind, value: "checked", pick: control.kind === "combobox" }));
  const { outcomes } = await fill(page, { steps, resume: null });
  expect(outcomes[terms.ref]).toBe("filled");
  expect(new Set(Object.entries(outcomes).filter(([ref]) => ref !== terms.ref).map(([, outcome]) => outcome))).toEqual(new Set(["no_match"]));
  expect(await page.locator("#termsAndConditions--acceptTermsAndAgreements").isChecked()).toBe(true);
  expect(await page.locator("#skills--skills").inputValue()).toBe("");
});

test("keeps a Workday search menu that lists nothing as markup, without what was typed", async ({ page }) => {
  await openWorkday(page);
  const { controls } = await readWorkday(page);
  const skills = controls.find((control) => control.label === "Skills")!;
  await page.evaluate(() => document.getElementById("skills--skills")!.setAttribute("value", "typed by the person"));
  const shot = JSON.parse(await page.evaluate(`(async () => await (${SNAPSHOT_MENU_FUNCTION})(${JSON.stringify(skills.ref)}))()`) as string);
  expect(shot).toMatchObject({ found: true, rows: 0 });
  expect(shot.closed).toContain('id="skills--skills"');
  expect(shot.closed).not.toContain("typed by the person");
  expect(await page.evaluate(() => document.activeElement?.id ?? "")).not.toBe("skills--skills");
});

/** Blue Origin's School on a phone (captured 2026-12-08): the field opens a
 * full-screen menu that lists "No Items." until its own search box is
 * searched with Enter, and Workday takes a lone result by itself. The
 * schools listed come from the page's hash. */
const SCHOOL_PAGE = `<!doctype html><html><body>
<div data-automation-id="formField-school"><label for="education-20--school"><span id="label">School or University</span><abbr aria-hidden="true">*</abbr></label>
<div><div data-automation-id="multiSelectContainer" data-uxi-widget-type="multiselect"><div data-automation-id="multiselectInputContainer">
<div data-automation-hiddensearch="true" data-automation-id="monikerSearchBox"><input placeholder="Search" aria-required="true" autocomplete="off" data-uxi-widget-type="selectinput" id="education-20--school" data-automation-id="searchBox"></div>
<div><ul role="listbox" data-automation-id="selectedItemList"></ul></div></div></div></div></div>
<script>
const { items: SCHOOLS, label } = JSON.parse(decodeURIComponent(location.hash.slice(1)));
if (label) document.getElementById("label").textContent = label;
const input = document.getElementById("education-20--school");
const selected = document.querySelector("[data-automation-id=selectedItemList]");
window.searches = [];
let dialog = null;
const close = () => { dialog?.remove(); dialog = null; };
const choose = (label) => {
  const item = document.createElement("li");
  item.setAttribute("role", "presentation");
  item.innerHTML = '<div role="option" data-automation-id="selectedItem"><div data-automation-id="DELETE_charm" role="presentation"><span></span></div><p data-automation-id="promptOption" data-automation-label="' + label + '">' + label + '</p></div>';
  item.querySelector("[data-automation-id=DELETE_charm]").addEventListener("click", () => item.remove());
  selected.append(item);
  close();
};
const list = (labels) => {
  const container = dialog.querySelector("[data-automation-id=activeListContainer]");
  container.innerHTML = (labels.length ? labels : ["No Items."]).map((label) => '<div role="option" data-automation-id="menuItem"><div data-automation-id="promptLeafNode"><div data-automation-id="promptOption" data-automation-label="' + label + '">' + label + '</div></div></div>').join("");
  if (labels.length) container.querySelectorAll("[data-automation-id=promptLeafNode]").forEach((leaf) => leaf.addEventListener("click", () => choose(leaf.textContent)));
};
input.addEventListener("click", () => {
  if (dialog) return;
  dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.innerHTML = '<div data-automation-id="responsiveMonikerPrompt"><div data-automation-id="icon" tabindex="0">Close</div><div data-automation-id="monikerSearchBoxFullscreen"><input data-automation-id="searchBox" data-uxi-widget-type="selectinput" placeholder="Search"></div><div data-automation-id="activeListContainer" role="listbox"></div></div>';
  document.body.append(dialog);
  dialog.querySelector("[data-automation-id=icon]").addEventListener("click", close);
  const box = dialog.querySelector("input");
  box.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    window.searches.push(box.value);
    const words = box.value.toLowerCase().split(/\\s+/).filter(Boolean);
    const found = SCHOOLS.filter((name) => words.every((word) => name.toLowerCase().includes(word)));
    setTimeout(() => (found.length === 1 ? choose(found[0]) : list(found)), 150);
  });
  list([]);
});
</script></body></html>`;

/** Workday's search menu as Blue Origin draws it: School, or Skills. */
const fillSearch = async (page: Page, items: string[], value: string | string[], label = "School or University") => {
  await page.route("https://blueorigin.wd5.myworkdayjobs.com/**", (route) => route.fulfill({ contentType: "text/html", body: SCHOOL_PAGE }));
  await page.goto(`https://blueorigin.wd5.myworkdayjobs.com/site/job/x/y/apply#${encodeURIComponent(JSON.stringify({ items, label }))}`);
  const { controls } = await readWorkday(page);
  const control = controls.find((candidate) => candidate.label === label)!;
  const skills = Array.isArray(value) ? { skills: true } : {};
  const { outcomes } = await fill(page, { steps: [{ ref: control.ref, kind: control.kind, value, ...skills }], resume: null });
  return {
    outcome: outcomes[control.ref],
    chosen: await page.locator("[data-automation-id=selectedItemList] [role=option]").allTextContents(),
    searches: await page.evaluate("window.searches") as string[],
    open: await page.locator("[role=dialog]").count(),
    typed: await page.locator("#education-20--school").inputValue(),
  };
};

test("searches a Workday menu that lists nothing, and picks the same school, not a campus", async ({ page }) => {
  const result = await fillSearch(page, ["Ohio State University", "Ohio State University - Lima", "Ohio University", "Ohio Wesleyan University"], "The Ohio State University");
  expect(result).toEqual({ outcome: "filled", chosen: ["Ohio State University"], searches: ["The Ohio State University", "Ohio State University"], open: 0, typed: "" });
});

test("keeps the lone result Workday takes on Enter when it's the school", async ({ page }) => {
  const result = await fillSearch(page, ["Ohio State University", "Kent State University"], "Ohio State University");
  expect(result).toMatchObject({ outcome: "filled", chosen: ["Ohio State University"], open: 0 });
});

test("removes the lone result Workday takes on Enter when it's another campus", async ({ page }) => {
  const result = await fillSearch(page, ["Ohio State University - Lima", "Ohio University"], "Ohio State University");
  expect(result).toEqual({ outcome: "no_match", chosen: [], searches: ["Ohio State University"], open: 0, typed: "" });
});

test("picks the school's main campus from a list that only has campuses", async ({ page }) => {
  const result = await fillSearch(page, ["University of Virginia's College at Wise", "University of Virginia - Main Campus"], "University of Virginia");
  expect(result).toEqual({ outcome: "filled", chosen: ["University of Virginia - Main Campus"], searches: ["University of Virginia"], open: 0, typed: "" });
});

test("keeps a lone main campus Workday takes on Enter, written without spaces", async ({ page }) => {
  const result = await fillSearch(page, ["University of Virginia-Main Campus", "Virginia Tech"], "University of Virginia");
  expect(result).toMatchObject({ outcome: "filled", chosen: ["University of Virginia-Main Campus"], open: 0 });
});

test("takes the school's own name over its main campus", async ({ page }) => {
  const result = await fillSearch(page, ["Ohio State University - Main Campus", "Ohio State University"], "Ohio State University");
  expect(result).toMatchObject({ outcome: "filled", chosen: ["Ohio State University"] });
});

const SKILLS = ["JavaScript (Programming Language)", "JavaScript Frameworks", "Python (Programming Language)", "Django", "React.js", "React Native", "Git", "GitHub"];

test("adds each skill Workday lists by its name or with a note, and skips the rest", async ({ page }) => {
  const result = await fillSearch(page, SKILLS, ["JavaScript", "Python", "React", "Git", "Haskell"], "Type to Add Skills");
  expect(result).toEqual({
    outcome: "filled",
    chosen: ["JavaScript (Programming Language)", "Python (Programming Language)", "React.js", "Git"],
    searches: ["JavaScript", "Python", "React", "Git", "Haskell"],
    open: 0,
    typed: "",
  });
});

test("leaves Skills to the person when Workday lists none of them", async ({ page }) => {
  const result = await fillSearch(page, SKILLS, ["Haskell", "Go"], "Type to Add Skills");
  expect(result).toMatchObject({ outcome: "no_match", chosen: [], open: 0, typed: "" });
});

test("leaves a search with only near names to the person, emptied and closed", async ({ page }) => {
  const result = await fillSearch(page, ["Columbus State Community College", "Columbus College of Art and Design"], "Columbus College");
  expect(result).toEqual({ outcome: "no_match", chosen: [], searches: ["Columbus College"], open: 0, typed: "" });
});

/** NVIDIA's first page, as it was on 2026-12-08: Google, LinkedIn, or email,
 * which draws Workday's own Sign In form in its place. */
const NVIDIA_SIGN_IN = `<!doctype html><html><body><main><div data-automation-id="applyFlowPage"><div data-automation-id="signInContent">
<h2>Sign In</h2>
<button data-automation-id="GoogleSignInButton">Sign in with Google</button>
<button data-automation-id="LinkedInSignInButton">Sign in with LinkedIn</button>
<div class="css-1s1r74k"><button data-automation-id="SignInWithEmailButton" font-size="14" height="40">Sign in with email</button></div>
</div></div></main>
<script>
window.google = 0;
document.querySelector("[data-automation-id=GoogleSignInButton]").addEventListener("click", () => { window.google += 1; });
document.querySelector("[data-automation-id=SignInWithEmailButton]").addEventListener("click", () => {
  document.querySelector("[data-automation-id=signInContent]").innerHTML = '<form data-automation-id="signInFormo"><div data-automation-id="formField-email"><label>Email Address*</label><input type="text" data-automation-id="email"></div>'
    + '<div data-automation-id="formField-password"><label>Password*</label><input type="password" data-automation-id="password"></div>'
    + '<div data-automation-id="noCaptchaWrapper"><div><div aria-label="Submit" role="button" tabindex="0" data-automation-id="click_filter"></div><button type="submit" data-automation-id="signInSubmitButton" tabindex="-2" aria-hidden="true">Sign In</button></div></div>'
    + '<button type="button" data-automation-id="createAccountLink">Create Account</button></form>';
});
</script></body></html>`;

test("takes Sign in with email on NVIDIA's first page, never Google", async ({ page }) => {
  await page.route("https://nvidia.wd5.myworkdayjobs.com/**", (route) => route.fulfill({ contentType: "text/html", body: NVIDIA_SIGN_IN }));
  await page.goto("https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/x/y/apply/applyManually");
  const account = (request: object) => page.evaluate(`(${WORKDAY_ACCOUNT_FUNCTION})(${JSON.stringify(request)})`) as Promise<{ page: string; pressed: boolean }>;
  expect(await account({ do: "look" })).toMatchObject({ page: "choose" });
  expect(await account({ do: "withEmail" })).toMatchObject({ page: "signIn", pressed: true });
  expect(await page.evaluate("window.google")).toBe(0);
});

test("reads nothing on Workday's sign-in, and never ticks its sign-up box", async ({ page }) => {
  const signUp = `<!doctype html><html><body>
    <div data-automation-id="progressBarActiveStep">current step 1 of 6</div>
    <label for="email">Email Address*</label><input id="email" data-automation-id="email">
    <input type="checkbox" id="agree" data-automation-id="createAccountCheckbox"><label for="agree">I agree</label>
    <button data-automation-id="createAccountSubmitButton">Create Account</button></body></html>`;
  await page.route("https://acme.wd1.myworkdayjobs.com/**", (route) => route.fulfill({ contentType: "text/html", body: signUp }));
  await page.goto("https://acme.wd1.myworkdayjobs.com/site/job/x/y/apply/applyManually");
  expect((await readWorkday(page)).controls).toEqual([]);
  const { controls } = await read(page);
  const box = controls.find((control) => control.kind === "checkbox")!;
  expect((await fill(page, { steps: [{ ref: box.ref, kind: "checkbox", value: "checked" }], resume: null })).outcomes[box.ref]).toBe("no_match");
  expect(await page.locator("#agree").isChecked()).toBe(false);
});

test("doesn't read a listbox button as a question away from Workday", async ({ page }) => {
  await openWorkday(page, "https://boards.example.com");
  const { controls } = await readWorkday(page);
  expect(controls.some((control) => control.kind === "select")).toBe(false);
});

test("the ordinary read doesn't touch Workday's own controls, so it's off until switched on", async ({ page }) => {
  await openWorkday(page);
  const { controls, step } = await read(page);
  expect(step).toBeNull();
  expect(controls.some((control) => control.kind === "select" || control.kind === "date")).toBe(false);
});

test("never reads a password, or Workday's field for robots", async ({ page }) => {
  await page.route("https://nvidia.example.com/**", (route) => route.fulfill({ contentType: "text/html", body: WORKDAY_SIGN_IN }));
  await page.goto("https://nvidia.example.com/apply/autofillWithResume");
  const result = await read(page);
  expect(result.controls.map((control) => control.label)).toEqual(["Email Address"]);
  expect(JSON.stringify(result)).not.toContain("hunter2");
});

/** A typed location search. Its suggestions appear as the box fills, with the
 * wrong town first, as they did in production for a bare "NYC". */
const placeSearch = (places: string[]) => `<!doctype html><html><body>
<label for="city">Location (City)</label><input id="city" name="city" type="text" autocomplete="off">
<ul role="listbox" id="suggestions" hidden>
${places.map((place) => `<li role="option" data-place="${place}">${place}</li>`).join("")}
</ul>
<script>
const city = document.getElementById("city");
const list = document.getElementById("suggestions");
city.addEventListener("input", () => { list.hidden = city.value.trim() === ""; });
list.querySelectorAll("[role=option]").forEach((option) => option.addEventListener("click", () => {
  window.picked = option.dataset.place;
  city.value = option.dataset.place;
  list.hidden = true;
}));
</script></body></html>`;

test("picks the place a short form names, not the first suggestion with the same start", async ({ page }) => {
  await page.route("https://boards.example.com/**", (route) => route.fulfill({ contentType: "text/html",
    body: placeSearch(["Nycklebyn, Vastra Gotaland, Sweden", "Nychum, Queensland, Australia", "New York, New York, United States"]) }));
  await page.goto("https://boards.example.com/jobs/1");
  const { controls } = await read(page);
  const city = controls.find((control) => control.label === "Location (City)")!;
  const { outcomes } = await fill(page, { steps: [{ ref: city.ref, kind: city.kind, value: "NYC", pick: true, place: true }], resume: null });
  expect(outcomes[city.ref]).toBe("filled");
  expect(await page.evaluate("window.picked")).toBe("New York, New York, United States");
});

test("leaves a place search alone when no suggestion is the place", async ({ page }) => {
  await page.route("https://boards.example.com/**", (route) => route.fulfill({ contentType: "text/html",
    body: placeSearch(["Nycklebyn, Vastra Gotaland, Sweden", "Nychum, Queensland, Australia", "Nychalakh, Sakha, Russia"]) }));
  await page.goto("https://boards.example.com/jobs/2");
  const { controls } = await read(page);
  const city = controls.find((control) => control.label === "Location (City)")!;
  const { outcomes } = await fill(page, { steps: [{ ref: city.ref, kind: city.kind, value: "NYC", pick: true, place: true }], resume: null });
  expect(outcomes[city.ref]).toBe("no_match");
  // The typed city is cleared too, so read-back can't take it for a pick.
  expect(await page.evaluate("window.picked ?? null")).toBeNull();
  expect(await page.locator("#city").inputValue()).toBe("");
});

test("matches places the same way read-back does", async ({ page }) => {
  test.setTimeout(120_000);
  await page.route("https://boards.example.com/**", (route) => {
    const index = Number(new URL(route.request().url()).pathname.split("/").pop());
    const item = PLACE_MATCH_CASES[index]!;
    return route.fulfill({ contentType: "text/html", body: placeSearch([item.label]) });
  });
  for (const [index, item] of PLACE_MATCH_CASES.entries()) {
    await page.goto(`https://boards.example.com/case/${index}`);
    const { controls } = await read(page);
    const city = controls.find((control) => control.label === "Location (City)")!;
    const { outcomes } = await fill(page, { steps: [{ ref: city.ref, kind: city.kind, value: item.wanted, pick: true, place: true }], resume: null });
    const where = `${item.wanted} vs ${item.label}`;
    expect(outcomes[city.ref], where).toBe(item.matches ? "filled" : "no_match");
    expect(await page.evaluate("window.picked ?? null"), where).toBe(item.matches ? item.label : null);
    expect(await page.locator("#city").inputValue(), where).toBe(item.matches ? item.label : "");
  }
});
