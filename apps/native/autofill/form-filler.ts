import type { FillStep } from "@pinkslip/domain/application-form";

export type { FillStep };

/**
 * Fills and submits a form that `readForm` has read, on any site. Each step
 * names a control by the data-pinkslip-ref the reader stamped on it.
 *
 * `fillForm` and `submitForm` run inside the employer's page, so each must stay
 * self-contained: no imports and no references outside the function.
 */

export interface FillRequest {
  steps: FillStep[];
  resume: { name: string; base64: string } | null;
}

export type FillOutcome = "filled" | "missing" | "no_match" | "failed";

export interface FillReport {
  outcomes: Record<string, FillOutcome>;
}

/** `code`: the page asks for a code it emailed (Greenhouse's security code). */
export type SubmitStatus = "submitted" | "captcha" | "invalid" | "no_button" | "code" | "unknown";

export interface SubmitReport {
  status: SubmitStatus;
  /** Labels of fields the page flagged, when it refused the submission. */
  errors: string[];
  url: string;
}

export async function fillForm(request: FillRequest): Promise<FillReport> {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const norm = (value: string | null | undefined) =>
    (value ?? "").replace(/\s+/g, " ").replace(/\s*[*✱]\s*$/, "").trim().toLowerCase();
  const values = (step: FillStep) => (Array.isArray(step.value) ? step.value : [step.value]);
  const find = (ref: string) => document.querySelector(`[data-pinkslip-ref="${CSS.escape(ref)}"]`);

  // React tracks the native value setter, so set through it and announce the
  // change. Searches must not blur: they clear unconfirmed text on blur.
  const setValue = (element: HTMLInputElement | HTMLTextAreaElement, value: string, blur = true) => {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    if (!blur) return;
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    element.dispatchEvent(new FocusEvent("blur"));
  };

  const press = (element: Element) => {
    element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    (element as HTMLElement).click();
  };

  /** Best option for a wanted answer: exact, then prefix either way, then
   * contains, then the most shared words ("Bachelor's" ~ "Bachelor's Degree"). */
  const bestMatch = <T>(options: T[], text: (option: T) => string, wanted: string): T | undefined => {
    const target = norm(wanted);
    const labelled = options.map((option) => [option, norm(text(option))] as const);
    const direct = labelled.find(([, label]) => label === target)
      ?? labelled.find(([, label]) => label.startsWith(target) || target.startsWith(label))
      ?? labelled.find(([, label]) => label.includes(target));
    if (direct) return direct[0];
    const words = (value: string) => new Set(value.replace(/[^a-z0-9 ]/g, " ").split(" ").filter((word) => word.length > 2 && !["the", "and", "of", "at"].includes(word)));
    const wantedWords = words(target);
    let best: T | undefined;
    let bestScore = 0;
    for (const [option, label] of labelled) {
      const shared = [...words(label)].filter((word) => wantedWords.has(word)).length;
      const score = wantedWords.size > 0 ? shared / wantedWords.size : 0;
      if (score > bestScore) {
        best = option;
        bestScore = score;
      }
    }
    return bestScore >= 0.6 ? best : undefined;
  };

  const optionText = (input: HTMLInputElement) =>
    (input.labels?.[0] ?? input.closest("label"))?.textContent ?? input.value;

  /** Short forms people type for a city, so a place is picked by the city it
   * names: "NYC" is New York, never Nycklebyn. The same rule lives in
   * worker/apply/read-back.ts; shared/place-match-cases.ts and the tests run
   * the same table through both copies. */
  const PLACE_ALIASES: Record<string, string> = {
    nyc: "New York", "new york city": "New York", sf: "San Francisco", "san fran": "San Francisco",
    la: "Los Angeles", dc: "Washington", philly: "Philadelphia", atx: "Austin",
  };
  const COUNTRY_ALIASES: Record<string, string> = {
    us: "united states", "u.s.": "united states", usa: "united states", "u.s.a.": "united states",
    america: "united states", "united states": "united states", "united states of america": "united states",
    uk: "united kingdom", "u.k.": "united kingdom", "great britain": "united kingdom", "united kingdom": "united kingdom",
    canada: "canada", mexico: "mexico", ireland: "ireland", australia: "australia", "new zealand": "new zealand",
    france: "france", germany: "germany", spain: "spain", italy: "italy", netherlands: "netherlands",
    sweden: "sweden", norway: "norway", denmark: "denmark", india: "india", china: "china", japan: "japan",
    "south korea": "south korea", brazil: "brazil", singapore: "singapore", switzerland: "switzerland",
  };
  const STATE_NAMES: Record<string, string> = {
    AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
    CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
    HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas",
    KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts",
    MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
    NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico",
    NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
    OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
    TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington",
    WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  };
  const STATE_CODES = new Map(Object.entries(STATE_NAMES).map(([code, name]) => [name.toLowerCase(), code] as const));
  /** A region the tables know: a US state or a country. Anything else (a
   * Canadian province, an Australian state) is neutral, not a contradiction. */
  const recognisedRegion = (part: string): { kind: "state" | "country"; name: string } | null => {
    if (STATE_NAMES[part.toUpperCase()]) return { kind: "state", name: STATE_NAMES[part.toUpperCase()]!.toLowerCase() };
    if (STATE_CODES.has(part)) return { kind: "state", name: part };
    const country = COUNTRY_ALIASES[part];
    return country ? { kind: "country", name: country } : null;
  };
  const expandCity = (part: string) => norm(PLACE_ALIASES[norm(part)] ?? part);
  /** "NYC, NY" → "New York, NY", and "Austin TX" → "Austin, TX", so the site
   * searches for the city itself. */
  const placeParts = (value: string): string[] => {
    const trimmed = value.trim();
    if (trimmed.includes(",")) return trimmed.split(",").map((part) => norm(part)).filter(Boolean);
    const words = trimmed.split(/\s+/).filter(Boolean);
    const last = words[words.length - 1] ?? "";
    const lastTwo = words.slice(-2).join(" ");
    if (words.length > 2 && COUNTRY_ALIASES[norm(lastTwo)]) {
      return [norm(words.slice(0, -2).join(" ")), norm(lastTwo)];
    }
    if (words.length > 1 && (recognisedRegion(norm(last)) || /^[A-Z]{2,3}$/.test(last))) {
      return [norm(words.slice(0, -1).join(" ")), norm(last)];
    }
    return [norm(trimmed)];
  };
  const expandPlace = (value: string) => {
    const parts = placeParts(value);
    if (parts.length === 0) return value.trim();
    const city = PLACE_ALIASES[parts[0]!] ?? parts[0]!;
    return [city, ...parts.slice(1)].join(", ");
  };
  /** Whether a suggestion is this place: the city (or its short form) must be
   * the same whole word, not merely the start of the name, and the state or
   * country after the city mustn't name somewhere else. A province the tables
   * don't know doesn't contradict the answer. */
  const placeMatch = (wanted: string, label: string): boolean => {
    const want = placeParts(wanted);
    const have = placeParts(label);
    if (want.length === 0 || have.length === 0) return false;
    if (expandCity(want[0]!) !== expandCity(have[0]!)) return false;
    const regions = have.slice(1)
      .map((part) => recognisedRegion(part))
      .filter((region): region is NonNullable<ReturnType<typeof recognisedRegion>> => Boolean(region));
    for (const part of want.slice(1)) {
      const region = recognisedRegion(part);
      // A region the tables don't know is neutral, and so is a label that
      // names no region at all: the city alone decides.
      if (!region || regions.length === 0) continue;
      if (region.kind === "state") {
        if (regions.some((entry) => entry.kind === "state" && entry.name === region.name)) continue;
        if (regions.some((entry) => entry.kind === "state")) return false;
        if (regions.some((entry) => entry.kind === "country" && entry.name !== "united states")) return false;
        continue;
      }
      if (regions.some((entry) => entry.kind === "country" && entry.name === region.name)) continue;
      if (regions.some((entry) => entry.kind === "country")) return false;
    }
    return true;
  };

  const reactSelect = (input: Element) => {
    const key = Object.keys(input).find((name) => name.startsWith("__reactFiber"));
    let fiber = key ? (input as unknown as Record<string, { stateNode?: unknown; return?: unknown }>)[key] : null;
    while (fiber) {
      const instance = fiber.stateNode as {
        selectOption?: (option: unknown) => void;
        props?: {
          options?: unknown[];
          getOptionLabel?: (option: unknown) => string;
          loadOptions?: (search: string, loaded: unknown[], additional: unknown) => Promise<{ options?: unknown[] } | undefined>;
          additional?: unknown;
        };
      } | null;
      if (instance && typeof instance.selectOption === "function" && instance.props) return instance;
      fiber = fiber.return as typeof fiber;
    }
    return null;
  };
  const selectLabel = (select: NonNullable<ReturnType<typeof reactSelect>>, option: unknown) =>
    select.props?.getOptionLabel?.(option) ?? String((option as { label?: unknown }).label ?? "");

  /** Types into a search box and picks the suggestion that matches. A place
   * search is typed in its full form and matched by city, not by a prefix. */
  const typeAndPick = async (input: HTMLInputElement, wanted: string, place: boolean): Promise<boolean> => {
    const typed = place ? expandPlace(wanted) : wanted;
    const matchIn = <T>(options: T[], text: (option: T) => string) => place
      ? options.find((option) => placeMatch(wanted, text(option)))
      : bestMatch(options, text, wanted);
    // A paginated search (Greenhouse's school and degree) loads options only
    // through its loader, so ask it directly with the full text, then the first word.
    const searching = reactSelect(input);
    if (searching?.props?.loadOptions) {
      const queries = place
        ? [typed, typed.split(",")[0]!.trim()]
        : [wanted, wanted.split(/[\s,']/)[0]];
      for (const query of [...new Set(queries)]) {
        const result = await searching.props.loadOptions(query, [], searching.props.additional ?? { page: 1 }).catch(() => undefined);
        const options = result?.options ?? [];
        const match = matchIn(options, (option) => selectLabel(searching, option));
        if (match) {
          searching.selectOption?.(match);
          return true;
        }
      }
    }
    setValue(input, typed, false);
    const firstWord = norm(typed.split(",")[0]);
    for (let attempt = 0; attempt < 16; attempt += 1) {
      await wait(250);
      const select = reactSelect(input);
      if (select?.props?.options?.length) {
        const options = select.props.options;
        const match = matchIn(options, (option) => selectLabel(select, option))
          ?? (place ? undefined : options.find((option) => norm(selectLabel(select, option)).includes(firstWord)));
        if (match) {
          select.selectOption?.(match);
          return true;
        }
        continue;
      }
      const suggestions = [...document.querySelectorAll("[role='option'], [class*='suggestion' i] li, .dropdown-results li, [class*='autocomplete' i] li")]
        .filter((option) => !option.id.startsWith("iti-") && (option as HTMLElement).offsetParent !== null);
      const match = matchIn(suggestions, (option) => option.textContent ?? "")
        ?? (place ? undefined : suggestions.find((option) => norm(option.textContent).includes(firstWord)));
      if (match) {
        press(match);
        return true;
      }
    }
    return false;
  };

  // Bring each question into view as it fills, so the user can follow along.
  const reveal = async (element: Element) => {
    const target = (element as HTMLElement).offsetParent === null
      ? element.closest("[class*='field' i], [data-field-path], fieldset, li") ?? element.parentElement ?? element
      : element;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    await wait(180);
  };

  /** Workday's dropdown: a button whose list exists only while it's open. */
  const pickFromList = async (button: HTMLElement, wanted: string): Promise<FillOutcome> => {
    if (norm(button.textContent) === norm(wanted)) return "filled";
    button.click();
    let list: HTMLElement | null = null;
    for (let attempt = 0; attempt < 40 && !list; attempt += 1) {
      await wait(50);
      const opened = document.getElementById(button.getAttribute("aria-controls") ?? "");
      if (opened?.querySelector("[role='option']")) list = opened;
    }
    if (!list) return "failed";
    // "Select One" has no value of its own.
    const options = [...list.querySelectorAll("[role='option']")].filter((option) => option.getAttribute("data-value") !== "");
    const option = bestMatch(options, (candidate) => candidate.textContent ?? "", wanted);
    if (option) {
      (option as HTMLElement).click();
      return "filled";
    }
    (document.activeElement ?? list).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
    return "no_match";
  };

  /** Workday's menu, flat or with levels ("Job Board › LinkedIn"). A row
   * with a chevron opens the next level, and rows answer only a full press,
   * not a click. */
  const workdayMenu = async (input: HTMLInputElement, wanted: string[], skills = false): Promise<FillOutcome> => {
    const fire = (target: Element, type: string) => target.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: 1 }));
    const tap = (target: Element) => {
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) fire(target, type);
    };
    const rows = () => [...(document.querySelector("[data-automation-id='activeListContainer']")?.querySelectorAll("[role='option']") ?? [])];
    const name = (row: Element) => (row.querySelector("[data-automation-id='promptOption']")?.getAttribute("data-automation-label") ?? row.textContent ?? "").replace(/\s+/g, " ").trim();
    const shown = () => rows().map(name).join("|");
    const until = async (test: () => boolean, ms = 2000) => {
      for (let waited = 0; waited < ms && !test(); waited += 50) await wait(50);
      return test();
    };
    const field = input.closest("[data-automation-id^='formField']") ?? input.parentElement;
    const chosen = () => [...(field?.querySelectorAll("[data-automation-id='selectedItemList'] [role='option']") ?? [])].map((item) => norm(item.textContent));
    /** What was picked for each answer: the nearest row when the exact one isn't listed. */
    const picked = new Map<string, string>();
    const has = (value: string) => chosen().includes(norm(picked.get(value) ?? value.split(" › ").at(-1)));
    const back = async () => {
      const button = document.querySelector("[data-automation-id='multiSelectHeader'] [data-automation-id='backButton']");
      if (!button) return false;
      const before = shown();
      tap(button);
      return until(() => rows().length > 0 && shown() !== before);
    };
    /** A list showing only "No Items." lists nothing until it's searched (Blue Origin's School). */
    const unsearched = () => rows().every((row) => /^no items\.?$/i.test(name(row)));
    const sameName = (value: string) => norm(value).replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").replace(/^\s*the\s+/, "").replace(/\s+/g, " ").trim();
    const searchBox = () => document.querySelector<HTMLInputElement>("[data-automation-id='responsiveMonikerPrompt'] input[data-automation-id='searchBox']") ?? input;
    /** Types the answer into the menu's own search box and presses Enter, then
     * keeps only a row of the same name: "The" and punctuation aside, without a
     * campus the resume adds, or that name's "- Main Campus" (University of
     * Virginia), and a skill with a note in brackets ("JavaScript (Programming
     * Language)") or ".js" ("React.js"). A branch campus or a near name stays
     * the person's. Workday takes a lone result by itself on Enter, so a wrong
     * one is removed again.
     * Returns the row to press, or the name Workday already took. */
    const search = async (answer: string): Promise<Element | string | undefined> => {
      const base = answer.split(/\s+[-–—]\s+|,\s*|\s+\(/)[0]!.trim();
      const names = new Set([answer, base].map(sameName));
      const exact = (label: string) => names.has(sameName(label));
      const main = (label: string) => names.has(sameName(label).replace(/ main campus$/, ""));
      const noted = (label: string) => skills && names.has(sameName(label.replace(/\s*\([^)]*\)\s*$/, "").replace(/\.js$/i, "")));
      for (const term of new Set([answer, base, base.replace(/^the\s+/i, "")])) {
        if (rows().length === 0) {
          input.focus();
          input.click();
          if (!(await until(() => rows().length > 0))) break;
        }
        const box = searchBox();
        const before = shown();
        const had = chosen().length;
        box.focus();
        setValue(box, term, false);
        for (const type of ["keydown", "keyup"]) box.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
        await until(() => chosen().length > had || (shown() !== before && !unsearched()), 4000);
        if (chosen().length > had) {
          const item = [...(field?.querySelectorAll("[data-automation-id='selectedItemList'] [role='option']") ?? [])].at(-1);
          const label = (item?.querySelector("[data-automation-id='promptOption']")?.getAttribute("data-automation-label") ?? item?.textContent ?? "").trim();
          if (main(label) || noted(label)) return label;
          const remove = item?.querySelector("[data-automation-id='DELETE_charm']");
          if (!remove) return undefined;
          tap(remove);
          await until(() => chosen().length === had, 1500);
          continue;
        }
        const hit = [exact, main, noted].map((test) => rows().find((row) => test(name(row)))).find(Boolean);
        if (hit) return hit;
      }
      const box = searchBox();
      if (box.value) setValue(box, "", false);
      return undefined;
    };
    const close = async () => {
      // On a phone the menu fills the screen and only its own close button shuts it.
      const shut = document.querySelector("[role='dialog'] [data-automation-id='responsiveMonikerPrompt'] [data-automation-id='icon']");
      if (shut) tap(shut);
      else (document.activeElement ?? input).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
      input.blur();
      await until(() => rows().length === 0, 1000);
    };
    for (const value of wanted) {
      if (has(value)) continue;
      input.focus();
      input.click();
      if (!(await until(() => rows().length > 0))) break;
      for (let level = 0; level < 4 && (await back()); level += 1);
      const path = value.split(" › ");
      for (const [index, part] of path.entries()) {
        let row = rows().find((candidate) => norm(name(candidate)) === norm(part));
        if (!row && path.length === 1 && (skills || unsearched())) {
          const found = await search(part);
          if (typeof found === "string") {
            picked.set(value, found);
            break;
          }
          row = found;
        } else if (!row && path.length === 1) {
          // A long list draws only the rows in view and its search box is
          // hidden on a phone, so scroll it through (249 phone codes).
          const list = document.querySelector("[data-automation-id='activeListContainer']") as HTMLElement | null;
          const seen = new Set<string>();
          const scrollTo = async (found: (label: string) => boolean) => {
            for (let top = 0; list && top < list.scrollHeight; top += Math.max(200, list.clientHeight * 0.8)) {
              list.scrollTop = top;
              list.dispatchEvent(new Event("scroll"));
              await wait(80);
              for (const candidate of rows()) seen.add(name(candidate));
              const hit = rows().find((candidate) => found(name(candidate)));
              if (hit) return hit;
            }
            return undefined;
          };
          row = await scrollTo((label) => norm(label) === norm(part));
          // No "Computer Science" on Adobe's list: "Computer and Information Science" is nearest.
          const nearest = row ? undefined : bestMatch([...seen], (label) => label, part);
          if (nearest) row = await scrollTo((label) => label === nearest);
        }
        if (!row) break;
        if (index === path.length - 1) picked.set(value, name(row));
        const before = shown();
        tap(row.querySelector("[data-automation-id='promptLeafNode']") ?? row);
        if (index < path.length - 1 && !(await until(() => rows().length > 0 && shown() !== before))) break;
      }
      await until(() => has(value), 1500);
      await close();
    }
    if (rows().length > 0) await close();
    // Workday's skills list doesn't hold every resume's names.
    return (skills ? wanted.some(has) : wanted.every(has)) ? "filled" : "no_match";
  };

  /** Workday's sign-up "I agree" is ticked by the account step, never here.
   * The terms box on its Voluntary Disclosures page is filled like any
   * acknowledgement (owner, 2026-12-07); Submit stays the person's. */
  const leftToThePerson = (element: Element) => element.getAttribute("data-automation-id") === "createAccountCheckbox";

  const fillStep = async (step: FillStep): Promise<FillOutcome> => {
    const element = find(step.ref);
    if (!element) return "missing";
    if (leftToThePerson(element)) return "no_match";
    await reveal(element);
    const wanted = values(step);

    switch (step.kind) {
      case "file": {
        if (!request.resume || !(element instanceof HTMLInputElement)) return "missing";
        if (element.files && element.files.length > 0) return "filled";
        const bytes = Uint8Array.from(atob(request.resume.base64), (character) => character.charCodeAt(0));
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes], request.resume.name, { type: "application/pdf" }));
        element.files = transfer.files;
        element.dispatchEvent(new Event("input", { bubbles: true }));
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return "filled";
      }
      case "select": {
        if (element.getAttribute("aria-haspopup") === "listbox") return pickFromList(element as HTMLElement, wanted[0]);
        if (!(element instanceof HTMLSelectElement)) return "failed";
        const option = bestMatch([...element.options].filter((candidate) => candidate.value !== ""), (candidate) => candidate.textContent ?? "", wanted[0]);
        if (!option) return "no_match";
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(element, option.value);
        element.dispatchEvent(new Event("input", { bubbles: true }));
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return "filled";
      }
      case "combobox": {
        const input = element as HTMLInputElement;
        if (input.getAttribute("data-uxi-widget-type") === "selectinput") return workdayMenu(input, wanted, Boolean(step.skills));
        const select = reactSelect(input);
        if (select?.props?.options?.length && !step.pick) {
          let any = false;
          for (const value of wanted) {
            const option = bestMatch(select.props.options, (candidate) => selectLabel(select, candidate), value);
            if (option) {
              select.selectOption?.(option);
              any = true;
              await wait(60);
            }
          }
          return any ? "filled" : "no_match";
        }
        if (await typeAndPick(input, wanted[0], Boolean(step.place))) return "filled";
        // Typed text isn't an answer. Leave the search empty and closed: an
        // open list can hide the rest of the form from the next read.
        setValue(input, "", false);
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        input.blur();
        return "no_match";
      }
      case "radio":
      case "checkboxes": {
        const inputs = [...element.querySelectorAll<HTMLInputElement>(step.kind === "radio" ? "input[type=radio]" : "input[type=checkbox]")];
        let any = false;
        for (const value of wanted) {
          const input = bestMatch(inputs, optionText, value);
          if (input) {
            if (!input.checked) input.click();
            any = true;
          }
        }
        return any ? "filled" : "no_match";
      }
      case "checkbox": {
        const input = element as HTMLInputElement;
        if (!input.checked) input.click();
        return "filled";
      }
      case "buttons": {
        const buttons = [...element.querySelectorAll("button")];
        const button = bestMatch(buttons, (candidate) => candidate.textContent ?? "", wanted[0]);
        if (!button) return "no_match";
        if (button.getAttribute("aria-pressed") !== "true") press(button);
        return "filled";
      }
      default: {
        const input = element as HTMLInputElement | HTMLTextAreaElement;
        // Workday's month box forgets its value unless it has focus when set,
        // and a month committed before its year moves into the year box
        // ("07" became 2007), so the year's own step commits both.
        if (/-dateSection(Month|Year|Day)-input$/.test(input.id)) {
          input.focus();
          const year = document.getElementById(input.id.replace(/Section(Month|Day)-input$/, "SectionYear-input")) as HTMLInputElement | null;
          if (/Section(Month|Day)-input$/.test(input.id) && year && !year.value) {
            setValue(input, wanted[0], false);
            return "filled";
          }
        }
        if (input.value.trim() && norm(input.value) === norm(wanted.join(", "))) return "filled";
        if (step.pick && input instanceof HTMLInputElement) {
          if (await typeAndPick(input, wanted[0], Boolean(step.place))) return "filled";
          // A place that matched no suggestion is not an answer, and a typed
          // short form could mean a town anywhere. Clear it so read-back
          // doesn't take the typed city for a picked one. Anything else was
          // plain text after all.
          if (step.place) {
            setValue(input, "", false);
            return "no_match";
          }
          setValue(input, wanted[0]);
          return "filled";
        }
        setValue(input, wanted.join(", "));
        return "filled";
      }
    }
  };

  const outcomes: Record<string, FillOutcome> = {};
  for (const step of request.steps) {
    try {
      outcomes[step.ref] = await fillStep(step);
    } catch {
      outcomes[step.ref] = "failed";
    }
  }
  return { outcomes };
}

/** Presses the form's submit button and waits to see what the page says. */
export async function submitForm(): Promise<SubmitReport> {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const shown = (element: Element) => (element as HTMLElement).offsetParent !== null;
  const text = (element: Element | null | undefined) => (element?.textContent ?? "").replace(/\s+/g, " ").trim();

  const scope = document.querySelector("form") ?? document.body;
  const candidates = [...scope.querySelectorAll<HTMLElement>("button, input[type=submit]")].filter(shown);
  const label = (candidate: HTMLElement) => text(candidate) || (candidate as HTMLInputElement).value || "";
  // The button that says it sends, first: Ashby has no <form>, and its first
  // submit-type button is the resume's "Upload file", which is what every
  // Ashby Submit pressed until 2026-12-06.
  const button = candidates.find((candidate) => /^(submit|submit application|apply|apply now|send application)$/i.test(label(candidate)))
    ?? candidates.find((candidate) => (candidate as HTMLButtonElement).type === "submit" && !/upload|attach|browse|replace|remove/i.test(label(candidate)));
  if (!button) return { status: "no_button", errors: [], url: location.href };

  const startUrl = location.href;
  button.click();

  const SUCCESS = /(thank you|thanks) for (applying|your application|your interest)|application (was |has been )?(successfully )?(submitted|received)|we('ve| have) received your application/i;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await wait(500);
    // Ashby's own box for a sent application, whatever words it holds.
    if (document.querySelector(".ashby-application-form-success-container")
      || SUCCESS.test(document.body.innerText) || (location.href !== startUrl && /confirm|thank|success/i.test(location.href))) {
      return { status: "submitted", errors: [], url: location.href };
    }
    // Ashby's own box for one it wouldn't take: its invisible captcha said no,
    // or something else went wrong. Either way nothing was sent.
    const refused = document.querySelector(".ashby-application-form-failure-container");
    if (refused) {
      return /captcha|robot/i.test(text(refused))
        ? { status: "captcha", errors: [], url: location.href }
        : { status: "invalid", errors: [text(refused)], url: location.href };
    }
    // Google keeps its challenge frame on the page from the start, hidden far
    // above the screen and tall enough to pass for a real one. Only a
    // challenge the person could see counts (owner, 2026-11-08: every Ashby
    // send read as a captcha half a second after Submit, and stopped there).
    const challenge = [...document.querySelectorAll("iframe")].find((frame) => {
      if (!/recaptcha\/(api2|enterprise)\/bframe|hcaptcha/.test(frame.src)) return false;
      const box = frame.getBoundingClientRect();
      return getComputedStyle(frame).visibility === "visible" && box.width > 100 && box.height > 100 && box.bottom > 0;
    });
    if (challenge) return { status: "captcha", errors: [], url: location.href };
    // Greenhouse asks for the code it just emailed: said at once rather than
    // after the whole wait, so the code can go in while it's fresh (owner,
    // 2026-11-08: it took 10 to 15 seconds after the email to ask).
    const asksCode = /(verification|security|confirmation|one.?time|access) code|enter (the|your) code|code (was|has been|we) sent/i.test(document.body.innerText);
    if (asksCode && [...document.querySelectorAll("input")].some((field) => shown(field) && !field.value
      && (field.maxLength === 1 || /code|otp|security|verif|one-time/i.test([field.name, field.id, field.getAttribute("aria-label"), field.getAttribute("autocomplete")].join(" "))))) {
      return { status: "code", errors: [], url: location.href };
    }
    const invalid = [...document.querySelectorAll("[aria-invalid='true']")].filter(shown);
    if (invalid.length > 0 && attempt >= 2) {
      const errors = invalid.map((field) =>
        text(document.querySelector(`label[for="${CSS.escape(field.id)}"]`)) || field.getAttribute("aria-label") || field.id);
      return { status: "invalid", errors, url: location.href };
    }
  }
  return { status: "unknown", errors: [], url: location.href };
}

/** Bodies for the native browser's run(), which returns their JSON. */
export function fillScript(request: FillRequest): string {
  return `return JSON.stringify(await (${fillForm.toString()})(${JSON.stringify(request)}));`;
}

export function submitScript(): string {
  return `return JSON.stringify(await (${submitForm.toString()})());`;
}

/** Presses Workday's Save and Continue. Never Submit: on the last page the
 * bottom button says Submit, and that one stays the person's. Runs in the
 * page, self-contained. */
export async function nextWorkdayPage(): Promise<"pressed" | "last" | "none"> {
  const button = document.querySelector<HTMLElement>("[data-automation-id='pageFooterNextButton']");
  if (!button || button.getClientRects().length === 0) return "none";
  if (/\bsubmit\b/i.test(button.textContent ?? "")) return "last";
  button.scrollIntoView({ block: "center" });
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
    button.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
  }
  button.click();
  return "pressed";
}
