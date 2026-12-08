/**
 * Workday's Create Account and Sign In pages. Runs inside the employer's page,
 * so it stays self-contained: no imports and no references outside the
 * function. The "I agree" box is ticked too: the person looks the form over
 * and presses Submit themself (owner, 2026-12-07).
 */

export type AccountRequest =
  | { do: "look" }
  /** Email, password and (on Create Account) the password again. */
  | { do: "fill"; email: string; password: string }
  /** Ticks Workday's "I agree" box, when the page has one. */
  | { do: "agree" }
  /** Create Account, pressed only once the box is ticked. */
  | { do: "create" }
  | { do: "signIn" }
  /** NVIDIA's first page offers Google, LinkedIn or email: email. */
  | { do: "withEmail" }
  /** What the person typed into Sign In, kept only once they say so. */
  | { do: "typed" }
  /** From Sign In to Create Account, and back. */
  | { do: "toCreate" }
  | { do: "toSignIn" };

export interface AccountPage {
  /** `verify`: Workday asks the person to confirm their email first.
   * `choose`: a sign-in with Google, LinkedIn or email (NVIDIA). */
  page: "create" | "signIn" | "choose" | "verify" | "none";
  /** The application itself is showing (its steps, or Apply Manually), so
   * whoever was signing in got in. Forgot Password isn't this. */
  applying: boolean;
  agreed: boolean;
  /** The email box already holds this (lowercased). */
  email: string;
  /** What Workday said went wrong, when it did. */
  error: string;
  pressed: boolean;
  /** With `typed`: the email and password last typed into Sign In. */
  typed?: { email: string; password: string };
}

export async function workdayAccount(request: AccountRequest): Promise<AccountPage> {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const byId = (id: string) => document.querySelector<HTMLElement>(`[data-automation-id='${id}']`);
  const shown = (element: Element | null): element is HTMLElement =>
    element instanceof HTMLElement && (element.offsetParent !== null || element.getClientRects().length > 0);

  const page = (): AccountPage["page"] => {
    if (shown(byId("createAccountSubmitButton")) || shown(byId("verifyPassword"))) return "create";
    if (shown(byId("signInSubmitButton"))) return "signIn";
    if (shown(byId("SignInWithEmailButton"))) return "choose";
    const text = (document.querySelector("main") ?? document.body).innerText.slice(0, 4000);
    if (/verif(y|ication)|activat|confirm/i.test(text) && /e-?mail/i.test(text) && !document.querySelector("form input:not([type=hidden])")) return "verify";
    return "none";
  };
  const agreed = () => {
    const box = byId("createAccountCheckbox");
    // eBay's Create Account has no box to tick.
    if (!box) return true;
    return box instanceof HTMLInputElement ? box.checked : box.getAttribute("aria-checked") === "true";
  };
  const error = () => [...document.querySelectorAll<HTMLElement>("[data-automation-id='errorMessage'], [data-automation-id*='error' i][role='alert'], [role='alert']")]
    .filter(shown).map((element) => element.innerText.trim()).filter(Boolean).join(" ").slice(0, 300);
  const applying = () => ["progressBar", "applyManually", "autofillWithResume"]
    .some((id) => shown(document.querySelector(`[data-automation-id^='${id}']`)));
  const look = (pressed = false): AccountPage => ({
    page: page(),
    applying: applying(),
    agreed: agreed(),
    email: ((byId("email") as HTMLInputElement | null)?.value ?? "").trim().toLowerCase(),
    error: error(),
    pressed,
  });

  // React tracks the native setter, so set through it and announce the change.
  const setValue = (input: HTMLInputElement, value: string) => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    input.dispatchEvent(new FocusEvent("blur"));
  };
  // Workday lays a click catcher over its buttons; the press goes to it when
  // there is one.
  const press = async (id: string) => {
    const button = byId(id);
    if (!shown(button)) return false;
    const label = (button.getAttribute("aria-label") ?? button.textContent ?? "").trim();
    const catcher = [...(button.parentElement?.querySelectorAll<HTMLElement>("[data-automation-id='click_filter']") ?? [])]
      .find((element) => shown(element) && (!label || (element.getAttribute("aria-label") ?? "").trim() === label));
    const target = catcher ?? button;
    target.scrollIntoView({ block: "center" });
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
    }
    target.click();
    await wait(1500);
    return true;
  };

  switch (request.do) {
    case "look":
      return look();
    case "fill": {
      const email = byId("email");
      const password = byId("password");
      const again = byId("verifyPassword");
      if (email instanceof HTMLInputElement) setValue(email, request.email);
      if (password instanceof HTMLInputElement && request.password) setValue(password, request.password);
      if (again instanceof HTMLInputElement && request.password) setValue(again, request.password);
      await wait(300);
      return look();
    }
    case "agree": {
      const box = byId("createAccountCheckbox");
      if (box && !agreed()) {
        box.scrollIntoView({ block: "center" });
        box.click();
        await wait(300);
      }
      return look();
    }
    case "create":
      return look(agreed() && await press("createAccountSubmitButton"));
    case "signIn":
      return look(await press("signInSubmitButton"));
    case "typed": {
      // Every key is caught as it's typed, as Workday may empty the boxes on Sign In.
      const store = window as unknown as { pinkslipTyped?: { email: string; password: string } };
      const kept = (store.pinkslipTyped ??= { email: "", password: "" });
      for (const id of ["email", "password"] as const) {
        const input = byId(id);
        if (!(input instanceof HTMLInputElement)) continue;
        if (input.value) kept[id] = input.value;
        if (input.dataset.pinkslipTyped) continue;
        input.dataset.pinkslipTyped = "on";
        input.addEventListener("input", () => { if (input.value) kept[id] = input.value; });
      }
      return { ...look(), typed: { ...kept } };
    }
    case "withEmail": {
      const button = byId("SignInWithEmailButton");
      if (!shown(button)) return look();
      button.click();
      await wait(1500);
      return look(true);
    }
    case "toCreate":
    case "toSignIn": {
      const link = byId(request.do === "toCreate" ? "createAccountLink" : "signInLink");
      if (!shown(link)) return look();
      link.click();
      await wait(1500);
      return look(true);
    }
  }
}
