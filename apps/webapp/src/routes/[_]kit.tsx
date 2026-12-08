import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ApplySend } from "@pinkslip/core/api";
import { liveRunStep } from "@pinkslip/core/send-facts";
import {
  ArrowSquareOut, BookmarksSimple, Bell, BookmarkSimple, Buildings, CaretRight, CheckCircle, DotsThree, DotsThreeVertical, EyeSlash,
  MagnifyingGlass, PaperPlaneTilt, Trash, WifiSlash, X,
} from "@phosphor-icons/react";
import {
  Alert, AlertDialog, ApplyButton, type ApplyState, Badge, Button, ButtonLink, type ButtonVariant, Checkbox, Dialog, Disclosure, EmptyNote, Field, Fieldset, Form,
  Heading, Icon, IconButton, type IconSize, InfoTip, Inline, Input, LivePill, type LivePillView, Menu, MenuChoice, MenuField, MenuItem, MenuSeparator,
  MultiToggleGroup, Popover, Progress, type SavePhase, SaveStatus, SearchInput, SelectCheck, SelectInput, Separator, Sheet, Skeleton,
  Spinner, Stack, Surface, Switch, TabPanel, Tabs, Text, Textarea, type TextRole, type TextTone, toast, ToggleGroup, Tooltip,
  UNDO_TOAST_DURATION, VisuallyHidden,
} from "../ui";
import styles from "../styles/Kit.module.css";
import { InlineFailure, PageFailure, PageLoading } from "../features/states/LoadStates";
import { JobList } from "../features/jobs/JobList";
import { demoJobs } from "../features/jobs/demo-jobs";
import { pillOf } from "../features/jobs/LiveSendsPill";
import { SPLIT_QUERY, useMediaQuery } from "../features/split/media";

export const Route = createFileRoute("/_kit")({
  ssr: false,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({ meta: [{ title: "Kit · Pinkslip" }] }),
  component: Kit,
});

type Mode = "dark" | "light";

function Kit() {
  const [mode, setMode] = useState<Mode>("dark");
  const [contrast, setContrast] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.mode = mode;
    if (contrast) document.documentElement.dataset.iosContrast = "more";
    else delete document.documentElement.dataset.iosContrast;
  }, [mode, contrast]);

  return <Stack gap="10">
    <Stack gap="2">
      <Heading level={1} variant="root">Kit</Heading>
      <Text as="p" role="desk" tone="ink-3">Every kit component in each state. Development only.</Text>
      <Inline gap="4" wrap>
        <label className={styles.control}>
          Mode
          <select value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
        <label className={styles.control}>
          <input type="checkbox" checked={contrast} onChange={(event) => setContrast(event.target.checked)} />
          Increased contrast
        </label>
      </Inline>
    </Stack>

    <Section title="Headings">
      <Heading level={2} variant="root">Jobs</Heading>
      <Heading level={2} variant="screen">Job preferences</Heading>
      <Heading level={2} variant="display-lg">Display large</Heading>
      <Heading level={2} variant="display-md">Frontend Engineer, New Grad</Heading>
      <Heading level={2} variant="display-sm">No saved jobs yet</Heading>
      <Heading level={2} variant="section">Search</Heading>
    </Section>

    <Section title="Text">
      {(["desk", "deskMeta"] satisfies TextRole[]).map((role) =>
        <Text as="p" role={role} key={role}>Role {role}: early-career roles from company career pages</Text>)}
      <Separator />
      {(["ink", "ink-2", "ink-3", "accent", "good", "bad"] satisfies TextTone[]).map((tone) =>
        <Text as="p" role="desk" key={tone} tone={tone}>Tone {tone}</Text>)}
      <Separator />
      <Text as="p" role="desk" weight="regular">Regular 400</Text>
      <Text as="p" role="desk" weight="medium">Medium 500</Text>
      <Text as="p" role="deskMeta" weight="medium" tone="ink-3">Section label role</Text>
      <Text as="p" role="deskMeta" weight="medium" tone="ink-2">Field label role</Text>
      <div className={styles.narrow}>
        <Text as="p" role="desk" lines={1}>Truncated: Senior Staff Software Engineer, Distributed Systems Infrastructure</Text>
      </div>
    </Section>

    <Section title="Icons">
      <Inline gap="4" wrap>
        {([13, 14, 16, 18, 20, 22, 24] satisfies IconSize[]).map((size) =>
          <Icon key={size} icon={Bell} size={size} weight="bold" />)}
      </Inline>
      <Inline gap="4">
        <Icon icon={BookmarkSimple} size={20} weight="regular" />
        <Icon icon={BookmarkSimple} size={20} weight="bold" />
        <Icon icon={BookmarkSimple} size={20} weight="fill" label="Saved" />
        <Text role="desk" as="span" tone="accent"><Icon icon={MagnifyingGlass} size={18} weight="bold" /></Text>
      </Inline>
      {/* An icon takes the weight of the words beside it. */}
      <Inline gap="6" wrap>
        <Inline gap="2"><Icon icon={Bell} size={16} /><Text role="deskMeta" as="span">Regular beside regular words</Text></Inline>
        <Inline gap="2"><Icon icon={Bell} size={16} weight="bold" /><Text role="deskMeta" as="span" weight="medium">Bold beside medium words</Text></Inline>
      </Inline>
    </Section>

    <Section title="Layout">
      <Inline justify="between">
        <Text as="p" role="desk">Split row (justify between)</Text>
        <Icon icon={CaretRight} size={16} weight="bold" />
      </Inline>
      <Inline gap="2" wrap>
        {["Internship", "New grad", "Early career", "Remote", "Hybrid", "On-site"].map((label) =>
          <Badge key={label}>{label}</Badge>)}
      </Inline>
      <Stack gap="2">
        <Text as="p" role="deskMeta" tone="ink-3">Stack gap 2</Text>
        <Text as="p" role="deskMeta" tone="ink-3">Stack gap 2</Text>
      </Stack>
    </Section>

    <Section title="Surfaces">
      <Surface variant="list" bleedOnPhone as="ul">
        {[["Job preferences", "Software engineering · New York"], ["Job alerts", "Daily digest"], ["Companies", "48 followed"]].map(([title, detail], index) =>
          <li key={title}>
            {index > 0 && <Separator />}
            <Inline justify="between" className={styles.row}>
              <Inline gap="3">
                <Icon icon={Buildings} size={20} weight="bold" />
                <Stack gap="1">
                  <Text as="p" role="desk" weight="medium">{title}</Text>
                  <Text as="p" role="deskMeta" tone="ink-3">{detail}</Text>
                </Stack>
              </Inline>
              <Text role="desk" as="span" tone="ink-3"><Icon icon={CaretRight} size={16} weight="bold" /></Text>
            </Inline>
          </li>)}
      </Surface>
      <Surface variant="card">
        <Stack gap="2">
          <Heading level={3} variant="section">Card</Heading>
          <Text as="p" role="desk" tone="ink-2">Padded content card for forms and summaries.</Text>
        </Stack>
      </Surface>
    </Section>

    <Section title="Loading">
      <Inline gap="4">
        <Spinner size={14} />
        <Spinner size={16} />
        <Spinner size={20} />
        <Text role="desk" as="span" tone="ink-3"><Spinner size={28} label="Loading jobs" /></Text>
      </Inline>
      <Stack gap="2">
        <Skeleton width="40%" height="var(--ui-type-body-size)" />
        <Skeleton width="80%" height="var(--ui-type-long-text-size)" />
        <Skeleton width="60%" height="var(--ui-type-body-size)" />
      </Stack>
    </Section>

    <Actions />
    <ApplyToolbar />
    <LivePills />
    <Inputs />
    <Choices />
    <Overlays />
    <Hints />
    <Feedback />
    <Disclosures />

    <Section title="Job rows">
      <div className={styles.bleed}>
        <JobList jobs={demoJobs(4)} viewed={new Set(["demo-3"])} label="Demo jobs" actions={{
          onSave: () => toast.success("Job saved"),
          onToggleRead: () => undefined,
          onHide: () => toast.success("Job hidden (demo)"),
        }} />
      </div>
      <Text as="p" role="deskMeta" tone="ink-3">300 virtualized rows: /_kit-list.</Text>
    </Section>

    <Section title="Empty and failure states">
      <Surface variant="card">
        <EmptyNote icon={BookmarksSimple} title="No saved jobs yet" message="Save jobs from the feed to keep them here.">
          <ButtonLink variant="primary" size="small" render={(props) => <Link to="/jobs" {...props} />}>Browse jobs</ButtonLink>
        </EmptyNote>
      </Surface>
      <Surface variant="list">
        <EmptyNote title="No matches" message="Try fewer filters." />
      </Surface>
      <InlineFailure onRetry={() => toast.success("Retrying (demo)")} />
      <Surface variant="card">
        <PageFailure onRetry={() => toast.success("Retrying (demo)")} />
      </Surface>
      <Surface variant="card"><PageLoading /></Surface>
      <Text as="p" role="deskMeta" tone="ink-3">Page-level states: open /does-not-exist (404) or /_kit-error (route error with retry).</Text>
    </Section>

    <Section title="Assistive text">
      <Text as="p" role="desk">Visible text<VisuallyHidden> with a hidden suffix for screen readers</VisuallyHidden>.</Text>
    </Section>
  </Stack>;
}

const buttonVariants: ButtonVariant[] = ["primary", "secondary", "danger"];

function Actions() {
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  return <Section title="Actions">
    <Inline gap="2" wrap>
      <Button variant="primary">Large</Button>
      <Button variant="primary" size="medium">Medium</Button>
      <Button variant="secondary" size="medium" icon={PaperPlaneTilt}>Medium with an icon</Button>
    </Inline>
    <Inline gap="2" wrap>
      {buttonVariants.map((variant) => <Button size="small" key={variant} variant={variant}>{variant}</Button>)}
    </Inline>
    <Inline gap="2" wrap>
      {buttonVariants.map((variant) => <Button key={variant} variant={variant} size="compact">{variant}</Button>)}
    </Inline>
    <Inline gap="2" wrap>
      <Button size="small" variant="primary" icon={PaperPlaneTilt}>Send email</Button>
      <Button size="small" variant="secondary" disabled>Disabled</Button>
      <Button size="small" variant="primary" pending={pending} onClick={() => {
        setPending(true);
        window.setTimeout(() => setPending(false), 1500);
      }}>{pending ? "Saving…" : "Save (pending 1.5s)"}</Button>
      <ButtonLink size="small" icon={ArrowSquareOut} render={(props) => <Link to="/jobs" {...props} />}>Link button</ButtonLink>
    </Inline>
    <Button variant="secondary" size="compact" fullWidth>Full-width compact (.btn-action)</Button>
    <Inline gap="2">
      <IconButton look="quiet" icon={DotsThree} label="More" />
      <IconButton look="quiet" icon={BookmarkSimple} label="Save job" on={saved} onClick={() => setSaved(!saved)} />
      <IconButton icon={X} label="Close" look="soft" />
      <IconButton look="quiet" icon={DotsThree} label="More (small)" size="small" />
      <IconButton look="quiet" icon={Bell} label="Disabled" disabled />
    </Inline>
  </Section>;
}

const applyStates: ApplyState[] = [
  { kind: "apply", company: "Acme" },
  { kind: "applyForMe" },
  { kind: "queued", ahead: 0 },
  { kind: "opening" },
  { kind: "applying", filled: 5, of: 17 },
  { kind: "sending", company: "Acme" },
  { kind: "needsYou", questions: 1 },
  { kind: "checked" },
  { kind: "sent", company: "Acme", date: "Dec 6" },
  { kind: "applied", date: "Dec 6" },
];

/** A made-up send, step by step, for the toolbar button's motion. */
function useDemoSend() {
  const [state, setState] = useState<ApplyState>({ kind: "applyForMe" });
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);
  const play = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    const at = (ms: number, next: ApplyState) => timers.current.push(window.setTimeout(() => setState(next), ms));
    setState({ kind: "opening" });
    let ms = 900;
    for (let filled = 1; filled <= 17; filled++) at(ms += filled === 6 || filled === 14 ? 1200 : 420, { kind: "applying", filled, of: 17 });
    at(ms += 700, { kind: "sending", company: "Acme" });
    at(ms += 1600, { kind: "applied", date: "Dec 6" });
  };
  return { state, play, reset: () => setState({ kind: "applyForMe" }) };
}

function ApplyToolbar() {
  const demo = useDemoSend();
  return <Section title="Apply button in a toolbar (moving)">
    <Inline gap="2" wrap>
      {applyStates.map((state) => <ApplyButton key={state.kind} size="small" animated state={state} saved={false}
        onSave={state.kind === "apply" || state.kind === "applyForMe" ? () => undefined : undefined}
        onPress={() => undefined} onApplyMyself={() => undefined} />)}
    </Inline>
    <Inline gap="2" justify="end">
      <IconButton look="quiet" icon={DotsThree} label="More job actions" />
      <ApplyButton size="small" animated state={demo.state} saved={false} onSave={() => undefined}
        onPress={demo.state.kind === "applyForMe" ? demo.play : demo.state.kind === "applied" ? demo.reset : undefined}
        onApplyMyself={() => undefined} />
    </Inline>
  </Section>;
}

/** Where a made-up send is: waiting, opening its form, so many of its nine
 * fields filled, sending, waiting on a code, stopped on a question, sent. */
type PillStep = "queued" | "opening" | "sending" | "code" | "asks" | "sent" | number;
const pillNames = ["Acme", "Brex", "Coda", "Deel", "Etsy", "Figma", "Gusto", "Hims", "Intuit", "Jasper", "Kayak", "Lyft"];
const PILL_STATUS: Record<Exclude<PillStep, number>, ApplySend["status"]> = {
  queued: "queued", opening: "running", sending: "submitting", code: "code_needed", asks: "needs_you", sent: "submitted",
};

function pillSend(step: PillStep, index: number): ApplySend {
  const filled = typeof step === "number" ? step : step === "asks" ? 3 : null;
  return {
    id: `pill-${index}`, job_id: `pill-job-${index}`, company: pillNames[index] ?? "Acme", title: null, ats: "greenhouse", url: "", dry_run: false,
    status: typeof step === "number" ? "running" : PILL_STATUS[step], detail: null, sent: [], form_shot: false, proof_shot: false,
    needs: step === "asks" ? [{ ref: "visa", label: "Will you need sponsorship?", kind: "text" }] : [],
    confirmation_text: null, confirmation_url: null, progress: filled === null ? null : { filled, of: 9 }, created_at: "", finished_at: null,
  };
}

/** The pill for made-up sends, through the words the real one uses. Domains
 * are left out so it never fetches a logo. */
function pillView(steps: PillStep[]): LivePillView | null {
  const items = steps.map((step, index) => liveRunStep(pillSend(step, index)));
  const over = steps.every((step) => step === "sent");
  return pillOf({ run: over ? null : items, done: over ? { words: "", items } : null, domainOf: () => null, open: () => undefined })?.view ?? null;
}

const twelve = (running: number, stops: Record<number, PillStep> = {}): PillStep[] =>
  pillNames.map((_, index) => stops[index] ?? (index < running ? "sent" : index === running ? 4 : "queued"));
const pillStates: PillStep[][] = [
  [4], ["asks"], ["code"], ["sent"],
  ["sent", 4, "queued"], ["sent", "asks", 6], ["sent", "asks", "sent"], ["sent", "sent", "sent"],
  twelve(5), twelve(5, { 1: "asks", 3: "asks" }), twelve(12, { 1: "asks", 3: "asks" }), twelve(5, { 5: "code" }),
];

/** A made-up run, send by send; the ones in `stops` stop on a question and
 * the run goes on. Answer sends the first that waits. */
function useDemoRun() {
  const [steps, setSteps] = useState<PillStep[] | null>(null);
  const timers = useRef<number[]>([]);
  const clear = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };
  useEffect(() => clear, []);
  const set = (index: number, step: PillStep) => setSteps((was) => was && was.map((old, at) => (at === index ? step : old)));
  const over = steps?.every((step) => step === "sent") ?? false;
  // Its last words stay as long as the real pill's, then it leaves.
  useEffect(() => {
    if (!over) return;
    const leave = window.setTimeout(() => setSteps(null), 4000);
    return () => window.clearTimeout(leave);
  }, [over]);
  const play = (count: number, stops: number[] = []) => {
    clear();
    let ms = 0;
    const at = (wait: number, index: number, step: PillStep) => timers.current.push(window.setTimeout(() => set(index, step), ms += wait));
    setSteps(Array.from({ length: count }, () => "queued"));
    for (let index = 0; index < count; index++) {
      at(300, index, "opening");
      at(400, index, 3);
      if (stops.includes(index)) { at(400, index, "asks"); continue; }
      at(360, index, 6);
      at(360, index, 9);
      at(360, index, "sending");
      at(500, index, "sent");
    }
  };
  const answer = () => {
    const index = steps?.indexOf("asks") ?? -1;
    if (index < 0) return;
    clear();
    set(index, "sending");
    timers.current.push(window.setTimeout(() => set(index, "sent"), 700));
  };
  return { view: steps && pillView(steps), play, answer };
}

/** As on the site, desktop only: at a phone's width the Jobs line does this. */
function LivePills() {
  const run = useDemoRun();
  const desktop = useMediaQuery(SPLIT_QUERY);
  if (!desktop) return null;
  return <Section title="Live pill (desktop; press one with several to open its tray)">
    {pillStates.map((steps, index) => <LivePill key={index} view={pillView(steps)}
      onOpen={() => undefined} onAction={() => undefined} onOpenSend={() => undefined} />)}
    <Inline gap="2" wrap>
      <Button size="small" variant="secondary" onClick={() => run.play(1)}>Play one</Button>
      <Button size="small" variant="secondary" onClick={() => run.play(3, [1])}>Play three, one stops</Button>
      <Button size="small" variant="secondary" onClick={() => run.play(12, [1, 4])}>Play twelve, two stop</Button>
    </Inline>
    <div className={styles.pillStage}>
      <LivePill view={run.view} onOpen={() => undefined} onAction={run.answer} onOpenSend={() => undefined} />
    </div>
  </Section>;
}

function Inputs() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [education, setEducation] = useState("bachelors");
  return <Section title="Inputs">
    <SearchInput aria-label="Search jobs or companies" placeholder="Search" />
    <Form aria-label="Kit form" onSubmit={() => setSubmitted(email.includes("@") ? null : "Enter a valid email address.")}>
      <Field label="Email" error={submitted}>
        <Input type="email" placeholder="you@school.edu" value={email} onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Field label="Portfolio" optional>
        <Input type="url" placeholder="https://" />
      </Field>
      <Field label="Years of experience">
        <Input type="number" min={0} max={40} step={1} defaultValue={0} />
      </Field>
      <Field label="Highest completed education">
        <SelectInput value={education} onChange={(event) => setEducation(event.target.value)}>
          <option value="high_school">High school</option>
          <option value="bachelors">Bachelor's</option>
          <option value="masters">Master's</option>
          <option value="doctorate">Doctorate</option>
        </SelectInput>
      </Field>
      <Field label="Cover note" optional>
        <Textarea placeholder="A few lines about why this role" />
      </Field>
      <Field label="Disabled" disabled>
        <Input defaultValue="Can't edit this" />
      </Field>
      <Inline gap="2">
        <Button size="small" type="submit" variant="primary">Submit (empty email shows the error)</Button>
      </Inline>
    </Form>
    <Fieldset legend="Fieldset legend">
      <Field label="First name"><Input autoComplete="given-name" /></Field>
      <Field label="Last name"><Input autoComplete="family-name" /></Field>
    </Fieldset>
    <Alert tone="error">Couldn't save your changes. Try again.</Alert>
    <Alert tone="success">Resume uploaded.</Alert>
    <Alert tone="warning">Your session expires soon.</Alert>
    <Alert tone="warning" size="compact" icon={WifiSlash}>You're offline. Changes and new results return when you're back online.</Alert>
  </Section>;
}

const feedFilters = ["All", "Saved", "Applied", "Hidden"] as const;
const phases: SavePhase[] = ["clean", "dirty", "saving", "saved", "error"];

function Choices() {
  const [filter, setFilter] = useState<(typeof feedFilters)[number]>("All");
  const [view, setView] = useState<"open" | "reviewed">("open");
  const [current, setCurrent] = useState(true);
  const [anywhere, setAnywhere] = useState(false);
  const [alerts, setAlerts] = useState(true);
  const [phase, setPhase] = useState<SavePhase>("saved");
  const [stages, setStages] = useState<string[]>(["internship", "new_grad"]);
  const [relocate, setRelocate] = useState<"yes" | "no" | undefined>(undefined);
  return <Section title="Choices">
    <ToggleGroup label="Open to relocation (tap again to clear)" value={relocate} onValueChange={setRelocate} onClear={() => setRelocate(undefined)}
      options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
    <MultiToggleGroup label="Career stage" value={stages} onValueChange={setStages} min={1}
      options={[{ value: "internship", label: "Internships" }, { value: "new_grad", label: "New grad" }, { value: "early_career", label: "Early career" }]} />
    <ToggleGroup label="Feed filter" value={filter} onValueChange={setFilter}
      options={feedFilters.map((value) => ({ value, label: value }))} />
    <ToggleGroup label="Disagreement filter" variant="segmented" value={view} onValueChange={setView}
      options={[{ value: "open", label: "To review 4" }, { value: "reviewed", label: "Reviewed 12" }]} />
    <Inline gap="4" wrap>
      <Checkbox checked={current} onCheckedChange={setCurrent}>Current role</Checkbox>
      <Checkbox checked={false} onCheckedChange={() => {}} disabled>Disabled</Checkbox>
      <Inline gap="2"><SelectCheck checked /><SelectCheck checked={false} /><Text role="deskMeta" as="span" tone="ink-3">Menu check boxes</Text></Inline>
    </Inline>
    <Inline justify="between">
      <Text as="p" role="desk">Open to anywhere</Text>
      <Switch label="Open to anywhere" checked={anywhere} onCheckedChange={setAnywhere} />
    </Inline>
    <Inline justify="between">
      <Text as="p" role="desk">Job alerts</Text>
      <Switch label="Job alerts" checked={alerts} onCheckedChange={setAlerts} />
    </Inline>
    <Inline justify="between">
      <Text as="p" role="desk" tone="ink-3">Disabled</Text>
      <Switch label="Disabled switch" checked disabled onCheckedChange={() => {}} />
    </Inline>
    <Inline gap="4" wrap>
      <ToggleGroup label="Save phase" variant="segmented" value={phase} onValueChange={setPhase}
        options={phases.map((value) => ({ value, label: value }))} />
      <SaveStatus phase={phase} errorMessage="Network error" onRetry={() => setPhase("saving")} />
    </Inline>
  </Section>;
}

const workModes = ["Remote", "Hybrid", "On-site"] as const;

function Overlays() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState<"logout" | "delete" | null>(null);
  const [pending, setPending] = useState(false);
  const [modes, setModes] = useState<string[]>(["Remote"]);
  const [filter, setFilter] = useState("All");
  const runConfirm = () => {
    setPending(true);
    window.setTimeout(() => {
      setPending(false);
      setConfirm(null);
      toast.success(confirm === "delete" ? "Account deleted (demo)" : "Logged out (demo)");
    }, 1200);
  };
  return <Section title="Overlays">
    <Inline gap="2" wrap>
      <Button size="small" variant="secondary" onClick={() => setDialog(true)}>Open dialog</Button>
      <Button size="small" variant="secondary" onClick={() => setSheet(true)}>Open filter sheet</Button>
      <Button size="small" variant="secondary" onClick={() => setConfirm("logout")}>Log out…</Button>
      <Button size="small" variant="danger" onClick={() => setConfirm("delete")}>Delete account…</Button>
    </Inline>
    <Inline justify="between">
      <Text as="p" role="desk">Job row actions</Text>
      <Inline gap="1">
        <Menu label="Actions for Frontend Engineer at Stripe" trigger={<IconButton look="quiet" size="small" icon={DotsThreeVertical} label="Actions for Frontend Engineer at Stripe" />}>
          <MenuItem icon={BookmarkSimple} onSelect={() => toast.success("Saved")}>Save</MenuItem>
          <MenuItem icon={EyeSlash} onSelect={() => toast.show({ message: "Job hidden", action: { label: "Undo", run: () => { toast.show("Restored"); } }, duration: UNDO_TOAST_DURATION })}>Hide</MenuItem>
          <MenuSeparator />
          <MenuItem icon={Trash} tone="danger" onSelect={() => toast.error("Couldn't delete. Try again.")}>Delete</MenuItem>
          <MenuItem icon={CheckCircle} disabled onSelect={() => {}}>Disabled</MenuItem>
        </Menu>
        <Menu label="More job actions" trigger={<IconButton look="quiet" icon={DotsThree} label="More job actions" />}>
          <MenuItem onSelect={() => {}}>Report a problem</MenuItem>
        </Menu>
      </Inline>
    </Inline>
    <Text as="p" role="deskMeta" id="kit-work-mode" weight="medium" tone="ink-2">Work mode</Text>
    <Menu label="Work modes" fitTrigger trigger={<MenuField value={modes.join(", ")} placeholder="Choose work modes" labelledBy="kit-work-mode" />}>
      {workModes.map((mode) => {
        const on = modes.includes(mode);
        return <MenuChoice key={mode} on={on} keepOpen onSelect={() => setModes(on ? modes.filter((item) => item !== mode) : [...modes, mode])}>
          {mode}
        </MenuChoice>;
      })}
    </Menu>

    <Dialog open={dialog} onOpenChange={setDialog} title="Request a company" subtitle="We'll add its career page to the feed.">
      <Form aria-label="Request a company" onSubmit={() => setDialog(false)}>
        <Field label="Company name"><Input placeholder="Stripe" /></Field>
        <Field label="Careers page" optional><Input type="url" placeholder="https://" /></Field>
        <Button size="small" type="submit" variant="primary" fullWidth>Send request</Button>
      </Form>
    </Dialog>
    <Sheet open={sheet} onOpenChange={setSheet} title="Filters" closeLabel="Close filters" footer={<>
      <Button size="small" variant="secondary" onClick={() => setFilter("All")}>Reset</Button>
      <Button size="small" variant="primary" onClick={() => setSheet(false)}>Show 128 jobs</Button>
    </>}>
      <Text as="p" role="deskMeta" weight="medium" tone="ink-3">Listing</Text>
      <ToggleGroup label="Listing" value={filter} onValueChange={setFilter}
        options={["All", "Internship", "New grad", "Early career"].map((value) => ({ value, label: value }))} />
      {Array.from({ length: 8 }, (_, index) =>
        <Inline key={index} justify="between"><Text as="p" role="desk">Filter row {index + 1}</Text><Switch label={`Filter ${index + 1}`} checked={index % 2 === 0} onCheckedChange={() => {}} /></Inline>)}
    </Sheet>
    <AlertDialog
      open={confirm === "logout"}
      onOpenChange={(open) => !open && setConfirm(null)}
      title="Log out?"
      description="You'll be signed out on this device. Your account data stays saved."
      confirmLabel="Log out"
      pending={pending}
      onConfirm={runConfirm}
    />
    <AlertDialog
      open={confirm === "delete"}
      onOpenChange={(open) => !open && setConfirm(null)}
      title="Delete your account?"
      description="Your account and synced data will be permanently deleted. This cannot be undone."
      confirmLabel="Delete account"
      tone="danger"
      pending={pending}
      onConfirm={runConfirm}
    />
  </Section>;
}

function Hints() {
  const [saved, setSaved] = useState(false);
  return <Section title="Tooltips and popovers">
    <Text as="p" role="deskMeta" tone="ink-3">Tooltips show on hover or keyboard focus with a mouse; touch skips them.</Text>
    <Inline gap="2">
      <Tooltip content={saved ? "Unsave job" : "Save job"}><IconButton look="quiet" icon={BookmarkSimple} label={saved ? "Unsave job" : "Save job"} on={saved} onClick={() => setSaved(!saved)} /></Tooltip>
      <Tooltip content="Hide job"><IconButton look="quiet" icon={EyeSlash} label="Hide job" /></Tooltip>
      <Tooltip content="Open the posting"><IconButton icon={ArrowSquareOut} label="Open the posting" look="soft" /></Tooltip>
      <Tooltip content="Sends from your connected inbox"><Button variant="secondary" size="compact" icon={PaperPlaneTilt}>Send</Button></Tooltip>
    </Inline>
    <Inline gap="1">
      <Text role="desk" as="span">Match score 86</Text>
      <InfoTip label="About match scores" title="Match score">
        How closely the role fits your search preferences and resume. It doesn't affect which jobs you see.
      </InfoTip>
    </Inline>
    <Inline gap="2">
      <Popover title="Why this job?" trigger={<Button variant="secondary" size="compact">Why this job?</Button>}>
        New grad software role in Chicago, posted 2 days ago on the company's career page.
      </Popover>
      <Popover align="start" trigger={<Tooltip content="Popover from an icon button"><IconButton look="quiet" icon={DotsThree} label="Popover from an icon button" /></Tooltip>}>
        <Stack gap="2">
          <Text as="p" role="deskMeta">Popovers can hold controls.</Text>
          <Button variant="primary" size="compact">Do it</Button>
        </Stack>
      </Popover>
    </Inline>
  </Section>;
}

function Feedback() {
  const [step, setStep] = useState(2);
  return <Section title="Feedback">
    <Inline gap="2" wrap>
      <Button variant="secondary" size="compact" onClick={() => toast.show("Preferences updated")}>Info toast</Button>
      <Button variant="secondary" size="compact" onClick={() => toast.success("Resume uploaded")}>Success</Button>
      <Button variant="secondary" size="compact" onClick={() => toast.warning("Some jobs couldn't load")}>Warning</Button>
      <Button variant="secondary" size="compact" onClick={() => toast.error("Couldn't save. Check your connection.", { duration: null })}>Error (stays)</Button>
      <Button variant="secondary" size="compact" onClick={() => toast.show({ message: "Saving…", dedupeKey: "kit-save" })}>Deduped</Button>
    </Inline>
    <Stack gap="2">
      <Text as="p" role="deskMeta" tone="ink-3">Onboarding steps</Text>
      <Progress label="Setup progress" variant="steps" value={step} max={4} valueText={`Step ${step} of 4`} />
      <Inline gap="2">
        <Button size="compact" variant="secondary" onClick={() => setStep(Math.max(1, step - 1))}>Back</Button>
        <Button size="compact" variant="secondary" onClick={() => setStep(Math.min(4, step + 1))}>Next</Button>
      </Inline>
    </Stack>
    <Stack gap="2">
      <Text as="p" role="deskMeta" tone="ink-3">Usage meter</Text>
      <Progress label="Tailoring credits used" value={7} max={20} valueText="7 of 20 used" />
    </Stack>
  </Section>;
}

function Disclosures() {
  const [view, setView] = useState<"saved" | "applied">("saved");
  return <Section title="Tabs and disclosure">
    <Tabs label="Your jobs" value={view} onValueChange={setView} tabs={[
      { value: "saved", label: "Saved", icon: BookmarkSimple, count: 12 },
      { value: "applied", label: "Applied", icon: PaperPlaneTilt, count: 3 },
    ]}>
      <TabPanel value="saved"><Text as="p" role="desk" tone="ink-3">Saved jobs panel</Text></TabPanel>
      <TabPanel value="applied"><Text as="p" role="desk" tone="ink-3">Applied jobs panel</Text></TabPanel>
    </Tabs>
    <Disclosure summary="More options">
      <Field label="Minimum salary" optional><Input inputMode="numeric" placeholder="120" /></Field>
      <Checkbox checked onCheckedChange={() => {}}>Include unspecified experience</Checkbox>
    </Disclosure>
  </Section>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <Stack as="section" gap="4">
    <Text as="p" role="deskMeta" weight="medium" tone="ink-3">{title}</Text>
    <Stack gap="3">{children}</Stack>
  </Stack>;
}
