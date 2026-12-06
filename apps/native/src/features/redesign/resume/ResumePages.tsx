import type { DegreeType, ResumeProfile } from "@pinkslip/core/api";
import { formatResumeDate, hasResumeContent, monthInputValue } from "@pinkslip/core/resume-fields";
import { useSyncSendResume } from "@pinkslip/data";
import { createEmptyResumeProfile, normalizeResumeProfile, type OptionalSectionKind } from "@pinkslip/domain/resume-profile";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Pressable, TextInput, View } from "react-native";
import { ui } from "@pinkslip/tokens/native";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { Menu } from "../../../kit";
import { clearResumeFile, keepResumeFile, useLocalResumeFile, type LocalResumeFile } from "../../../platform/resume-file";
import {
  AddRow, BulletRows, Button, CompanyLogo, DangerRow, EmptyState, face, FieldGroup, Icon, InlineField, ListGroup, ListItem, MonthRow, ProgressBar,
  SHEET_GROUP_RADIUS, SheetHeader, SheetModal, SheetStep, SwitchRow, Text, TextField, toast, UNDO_TOAST_DURATION, useSheet,
} from "../../../ui";
import { openSignIn } from "../../account/sign-in-request";
import { useSessionAccess } from "../../jobs/useJobActions";
import { ResumeImportFailure, type ImportedResume, type ImportStep } from "../../resume/import";
import { useImportResume } from "../../resume/useImportResume";
import { Fold } from "../../../ui/Fold";
import { motionTrial, useMotionTrial } from "../../../ui/motion-trial";
import { YouPage } from "../you/Page";
import { endResumeSample, useResumeDraft, useTidyOnLeave } from "./draft";
import { addedLine, dateRange, PRESENT, shortSchool } from "./facts";

/**
 * The resume editors (owner, 2026-10-14, Paper "Resume and Answers
 * editors"): Resume lists its sections as rows (A); Experience, Education
 * and Projects list their entries (R1a) and open a page each (R2a, R5);
 * Contact (R4) and Skills (R6) are pages of their own. Every change saves as
 * you type. Entries keep date order, so there's no reordering.
 */

const newId = () => Crypto.randomUUID().slice(0, 8);
/** The pages open one another inside You. */
function go(href: Href) {
  router.push(href);
}

/** The editor waits for the resume, or says it didn't load. */
function Loaded({ title, children }: { title: string; children: (profile: ResumeProfile) => ReactNode }) {
  const draft = useResumeDraft();
  if (!draft.profile) {
    return <YouPage title={title}>
      {draft.failed ? <EmptyState title="Your resume didn't load" message="It's safe. Check your connection and try again."
        action={{ label: "Try again", variant: "secondary", onPress: draft.retry }} /> : null}
    </YouPage>;
  }
  return <>{children(draft.profile)}</>;
}

// Resume (A) ------------------------------------------------------------------

const optionalNames: Record<OptionalSectionKind, string> = {
  certifications: "Certifications", awards: "Awards and honors", leadership: "Leadership", publications: "Publications", volunteer: "Volunteering",
};

export function ResumePage() {
  return <Loaded title="Resume">{(profile) => <ResumeOverview profile={profile} />}</Loaded>;
}

function ResumeOverview({ profile }: { profile: ResumeProfile }) {
  const draft = useResumeDraft();
  const file = useLocalResumeFile();
  const sendResume = useSyncSendResume();
  const importResume = useImportResume();
  const { signedIn } = useSessionAccess();
  const [step, setStep] = useState<ImportStep | null>(null);
  const [found, setFound] = useState<ImportedResume | null>(null);
  const [finished, setFinished] = useState(false);
  const cancel = useRef<AbortController | null>(null);
  // Leaving the kit's sample returns the editors to your own resume.
  useEffect(() => () => endResumeSample(), []);
  const count = (items: unknown[]) => items.length > 0 ? String(items.length) : "Add";
  const skills = profile.skills.reduce((total, group) => total + group.items.split(",").filter((item) => item.trim()).length, 0);
  const others = profile.optionalSections.reduce((total, section) => total + section.items.length, 0);
  const school = profile.education.length === 1 ? shortSchool(profile.education[0]!.institution) || "1" : count(profile.education);
  const empty = !profile.contact.name && profile.experience.length === 0 && profile.education.length === 0 && profile.projects.length === 0 && skills === 0;

  const runImport = async () => {
    // Importing reads the PDF on Pinkslip's servers, for accounts only: a
    // guest signs in first instead of picking a file only to be told so
    // (owner, 2026-11-07).
    if (!signedIn) {
      openSignIn({ title: "Sign in to import a PDF" });
      return;
    }
    const signal = (cancel.current = new AbortController()).signal;
    try {
      const result = await importResume(setStep, signal);
      // The bar fills to the end before what it found comes in, so you see
      // it finish (flow run 5.9; Kit → Motion fixes).
      if (result && motionTrial("pdfSettle")) {
        setFinished(true);
        await new Promise((resolve) => setTimeout(resolve, IMPORT_FINISH_MS));
      }
      if (result && !signal.aborted) setFound(result);
      setFinished(false);
      setStep(null);
    } catch (error) {
      setFinished(false);
      setStep(null);
      toast.error(error instanceof ResumeImportFailure ? error.message : "Couldn't read that PDF. Try another file.");
    }
  };
  const clear = () => Alert.alert("Clear your resume?", "This removes every section. Applications you've sent keep theirs.", [
    { text: "Cancel", style: "cancel" },
    { text: "Clear resume", style: "destructive", onPress: () => {
      draft.replace(createEmptyResumeProfile());
      clearResumeFile();
      void sendResume.clear().catch(() => toast.error("Couldn't remove the PDF from applications. Try again."));
    } },
  ]);

  // With nothing in it yet, importing is the fast way in, so it comes first.
  const fresh = empty && !file;
  const importButton = <View style={styles.slot}>
    <Button fullWidth onPress={() => void runImport()}>{fresh ? "Import a PDF" : "Import a new PDF"}</Button>
  </View>;

  return <YouPage title="Resume">
    {file ? <YourPdf file={file} /> : null}
    {fresh ? importButton : null}
    <ListGroup surface="fill">
      <ListItem title="Contact" value={profile.contact.name || "Add"} accessory="chevron" onPress={() => go("/you/resume-contact")} />
      <ListItem title="Experience" value={count(profile.experience)} accessory="chevron" onPress={() => go("/you/resume-experience")} />
      <ListItem title="Education" value={school} accessory="chevron" onPress={() => go("/you/resume-education")} />
      <ListItem title="Projects" value={count(profile.projects)} accessory="chevron" onPress={() => go("/you/resume-projects")} />
      <ListItem title="Skills" value={skills > 0 ? String(skills) : "Add"} accessory="chevron" onPress={() => go("/you/resume-skills")} />
      <ListItem title="Certifications and awards" value={others > 0 ? String(others) : "Add"} accessory="chevron" onPress={() => go("/you/resume-more")} />
    </ListGroup>
    {draft.phase === "error" ? <View style={styles.saveFailed}>
      <Text role="subhead" tone="bad">Your last change didn't save.</Text>
      <Pressable onPress={() => draft.update((current) => current)} accessibilityRole="button" hitSlop={8}>
        <Text role="subhead" weight="medium">Try again</Text>
      </Pressable>
    </View> : null}
    {fresh ? null : importButton}
    {empty ? null : <DangerRow label="Clear resume" onPress={clear} />}
    <ImportSheet step={step} found={found} finished={finished} onClosed={() => { cancel.current?.abort(); setStep(null); setFound(null); }} onUse={(accepted) => {
      draft.replace(withImport(profile, accepted.profile));
      void keepResumeFile(accepted.sourceFile)
        .then(async (kept) => sendResume.replace(await new File(kept.uri).arrayBuffer(), kept.name))
        .catch(() => toast.error("Couldn't keep the PDF for applications."));
    }} />
  </YouPage>;
}

/** The lines on the card's little first page: a heading, then text. */
/** The bar's last stretch (ProgressBar's finish), before what it found. */
const IMPORT_FINISH_MS = 200;
const PAGE_LINES = [18, 26, 22, 26, 14, 24];

/**
 * Your PDF, above the sections (owner, 2026-11-04: nothing in Resume said a
 * PDF was there; Paper "Resume file · Nov 4", F1): its first page, its name
 * and when it was added. It opens full screen. The page stays white in dark
 * mode, as a document does.
 */
function YourPdf({ file }: { file: LocalResumeFile }) {
  const added = addedLine(file.savedAt);
  return <View style={styles.pdfSlot}>
    <Pressable onPress={() => go("/you/resume-file" as Href)} accessibilityRole="button" accessibilityLabel={`${file.name}, ${added}`}
      accessibilityHint="Opens it" style={({ pressed }) => [styles.pdfCard, pressed && styles.pdfPressed]}>
      <View style={styles.pdfPage} accessible={false}>
        {PAGE_LINES.map((width, index) => <View key={index} style={[styles.pdfLine, index === 0 && styles.pdfHeading, { width }]} />)}
      </View>
      <View style={styles.pdfWords}>
        <Text lines={1}>{file.name}</Text>
        <Text role="subhead" tone="ink-3" lines={1}>{added}</Text>
      </View>
      <Icon name="disclosure" size={12} tone="ink-4" />
    </Pressable>
  </View>;
}

/** An import replaces the sections it found; contact fills in only where
 * yours is empty (R7). */
function withImport(current: ResumeProfile, imported: Partial<ResumeProfile>): ResumeProfile {
  const next = structuredClone(current);
  if (imported.contact) {
    for (const key of Object.keys(next.contact) as (keyof ResumeProfile["contact"])[]) {
      const value = imported.contact[key]?.trim();
      if (value && !next.contact[key].trim()) next.contact[key] = value;
    }
  }
  if (imported.experience?.length) next.experience = imported.experience;
  if (imported.education?.length) next.education = normalizeResumeProfile({ ...next, education: imported.education }).education;
  if (imported.projects?.length) next.projects = imported.projects;
  if (imported.skills?.length) next.skills = imported.skills;
  if (imported.optionalSections?.length) next.optionalSections = imported.optionalSections;
  return next;
}

/** L3 then R7 in one sheet: reading the PDF, then what it found. iOS shows
 * one modal at a time, so a second sheet opened as the first left never
 * appeared and the import seemed to do nothing (owner, 2026-10-19). Closing
 * it while it reads cancels the import. */
function ImportSheet({ step, found, finished, onClosed, onUse }: {
  step: ImportStep | null; found: ImportedResume | null; finished: boolean; onClosed: () => void; onUse: (found: ImportedResume) => void;
}) {
  return <SheetModal open={step !== null || found !== null} onClosed={onClosed}>
    {found ? <UseThisResumeStep found={found} onUse={onUse} /> : step ? <ImportingStep step={step} finished={finished} /> : null}
  </SheetModal>;
}

/** L3: what the import is doing, a bar that fills by real steps, and Cancel.
 * Never a time estimate. */
function ImportingStep({ step, finished }: { step: ImportStep; finished: boolean }) {
  const sheet = useSheet();
  return <SheetStep id="importing">
    <View style={styles.lead}>
      <SheetHeader title={`Reading ${step.name}`} />
      <Text tone="ink-2">{step.step === "reading" ? "Finding your experience and skills." : "It's a scan, so reading it page by page."}</Text>
    </View>
    <ProgressBar share={finished ? 1 : step.step === "reading" ? 0.45 : 0.75} />
    <Button variant="text" fullWidth onPress={sheet.close}>Cancel</Button>
  </SheetStep>;
}

/** R7: what was found, before it replaces anything. */
function UseThisResumeStep({ found, onUse }: { found: ImportedResume; onUse: (found: ImportedResume) => void }) {
  const sheet = useSheet();
  const { profile } = found;
  const rows: [string, string][] = [];
  if (profile.experience?.length) rows.push(["Experience", String(profile.experience.length)]);
  if (profile.education?.length) rows.push(["Education", profile.education.length === 1 ? shortSchool(profile.education[0]!.institution ?? "") : String(profile.education.length)]);
  if (profile.projects?.length) rows.push(["Projects", String(profile.projects.length)]);
  const skills = profile.skills?.reduce((total, group) => total + group.items.split(",").filter((item) => item.trim()).length, 0) ?? 0;
  if (skills) rows.push(["Skills", String(skills)]);
  return <SheetStep id="use-this">
    <View style={styles.lead}>
      <SheetHeader title="Use this resume?" />
      <Text tone="ink-2">{`What's in ${found.sourceFile.name} replaces those sections. Contact fills in only where yours is empty.`}</Text>
    </View>
    {rows.length > 0 ? <View style={styles.sheetGroup}>
      {rows.map(([title, value], index) => <View key={title} style={[styles.sheetRow, index > 0 && styles.sheetRule]}>
        <Text flex>{title}</Text>
        <Text tone="ink-3">{value}</Text>
      </View>)}
    </View> : null}
    <View style={styles.answers}>
      <Button variant="primary" fullWidth onPress={() => {
        if (found.isCurrent()) onUse(found);
        sheet.close();
      }}>Use this resume</Button>
      <Button variant="text" fullWidth onPress={sheet.close}>Keep mine</Button>
    </View>
  </SheetStep>;
}

// Contact (R4) ----------------------------------------------------------------

export function ContactPage() {
  return <Loaded title="Contact">{(profile) => <ContactForm contact={profile.contact} />}</Loaded>;
}

function ContactForm({ contact }: { contact: ResumeProfile["contact"] }) {
  const { update } = useResumeDraft();
  const set = (key: keyof ResumeProfile["contact"]) => (value: string) => update((profile) => ({ ...profile, contact: { ...profile.contact, [key]: value } }));
  return <YouPage title="Contact">
    <FieldGroup>
      <TextField label="Name" value={contact.name} onChangeText={set("name")} autoCapitalize="words" textContentType="name" />
      <TextField label="Email" value={contact.email} onChangeText={set("email")} keyboardType="email-address" textContentType="emailAddress" />
      <TextField label="Phone" value={contact.phone} onChangeText={set("phone")} keyboardType="phone-pad" textContentType="telephoneNumber" />
      <TextField label="City" value={contact.location} onChangeText={set("location")} autoCapitalize="words" />
    </FieldGroup>
    <FieldGroup label="Links">
      <TextField label="LinkedIn" value={contact.linkedin} onChangeText={set("linkedin")} keyboardType="url" />
      <TextField label="GitHub" value={contact.github} onChangeText={set("github")} keyboardType="url" />
      <TextField label="Website" value={contact.website} onChangeText={set("website")} keyboardType="url" />
    </FieldGroup>
  </YouPage>;
}

// Lists (R1a) -----------------------------------------------------------------

/** An entry in Experience, Education or Projects: the logo's letter, the
 * name, where, and when. */
function EntryRow({ initial, title, line, when, onPress }: { initial: string; title: string; line?: string; when?: string; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.entry, pressed && styles.entryPressed]}>
    <View style={styles.entryLogo}><CompanyLogo name={initial || "?"} /></View>
    <View style={styles.entryText}>
      <View style={styles.entryLines}>
        <Text weight="medium" lines={2}>{title}</Text>
        {line ? <Text role="subhead" tone="ink-2" lines={1}>{line}</Text> : null}
        {when ? <Text role="subhead" tone="ink-3">{when}</Text> : null}
      </View>
      <Icon name="disclosure" size={12} tone="ink-4" />
    </View>
  </Pressable>;
}

/** The entries with something in them. A new one is in the resume from the
 * moment its page opens, and an empty one is dropped as you leave it, so the
 * list under the page leaves it out meanwhile (owner, 2026-11-07: "Untitled
 * role" showed as the page slid in, and again after backing out). */
function filled<T>(items: T[]): T[] {
  return items.filter((item) => hasResumeContent(item));
}

/** Newest first, by when it started (an ongoing one first of all). */
function byDate<T>(items: T[], start: (item: T) => string, end: (item: T) => string): T[] {
  const key = (item: T) => PRESENT.test(end(item).trim()) ? "9999-99" : monthInputValue(start(item)) || "0000-00";
  return [...items].sort((a, b) => key(b).localeCompare(key(a)));
}

export function ExperienceListPage() {
  return <Loaded title="Experience">{(profile) => {
    const add = () => go({ pathname: "/you/resume-role", params: { id: "new" } });
    return <YouPage title="Experience" bar={<Button fullWidth icon="add" onPress={add}>Add experience</Button>}>
      {filled(profile.experience).length === 0
        ? <EmptyState title="No experience yet" message="Jobs, internships, clubs: anything you'd put on a resume." />
        : <View>{byDate(filled(profile.experience), (entry) => entry.startDate, (entry) => entry.endDate).map((entry) =>
          <EntryRow key={entry.id} initial={entry.company} title={entry.title || "Untitled role"}
            line={[entry.company, entry.location].filter((part) => part.trim()).join(" · ")} when={dateRange(entry.startDate, entry.endDate)}
            onPress={() => go({ pathname: "/you/resume-role", params: { id: entry.id } })} />)}</View>}
    </YouPage>;
  }}</Loaded>;
}

export function EducationListPage() {
  return <Loaded title="Education">{(profile) => {
    const add = () => go({ pathname: "/you/resume-school", params: { id: "new" } });
    return <YouPage title="Education" bar={<Button fullWidth icon="add" onPress={add}>Add a school</Button>}>
      {filled(profile.education).length === 0
        ? <EmptyState title="No schools yet" message="Where you studied, with your degree." />
        : <View>{byDate(filled(profile.education), (entry) => entry.startDate, (entry) => entry.endDate).map((entry) => {
          const credential = entry.credentials[0];
          const degree = [credential?.degreeType ? degreeShort[credential.degreeType] : "", credential?.fieldsOfStudy.filter(Boolean).join(" and ")].filter(Boolean).join(", ");
          return <EntryRow key={entry.id} initial={entry.institution} title={entry.institution || "Untitled school"} line={degree}
            when={dateRange(entry.startDate, entry.endDate)} onPress={() => go({ pathname: "/you/resume-school", params: { id: entry.id } })} />;
        })}</View>}
    </YouPage>;
  }}</Loaded>;
}

export function ProjectListPage() {
  return <Loaded title="Projects">{(profile) => {
    const add = () => go({ pathname: "/you/resume-project", params: { id: "new" } });
    return <YouPage title="Projects" bar={<Button fullWidth icon="add" onPress={add}>Add a project</Button>}>
      {filled(profile.projects).length === 0
        ? <EmptyState title="No projects yet" message="Things you built on your own or with a team." />
        : <View>{byDate(filled(profile.projects), (entry) => entry.date ?? "", () => "").map((entry) =>
          <EntryRow key={entry.id} initial={entry.name} title={entry.name || "Untitled project"} line={entry.role}
            when={formatResumeDate(entry.date ?? "")} onPress={() => go({ pathname: "/you/resume-project", params: { id: entry.id } })} />)}</View>}
    </YouPage>;
  }}</Loaded>;
}

// A record's page -------------------------------------------------------------

type Collection = "experience" | "education" | "projects";

/** The record a page edits; "new" adds a blank one on arrival. */
function useRecord<K extends Collection>(collection: K, blank: () => ResumeProfile[K][number]) {
  const { id: param } = useLocalSearchParams<{ id?: string }>();
  const draft = useResumeDraft();
  const [id] = useState(() => (param && param !== "new" ? param : newId()));
  const created = useRef(param === "new");
  useEffect(() => {
    if (!created.current || !draft.profile) return;
    if ((draft.profile[collection] as { id: string }[]).some((entry) => entry.id === id)) return;
    draft.update((profile) => ({ ...profile, [collection]: [...profile[collection], { ...blank(), id }] }));
  }, [draft.profile, collection, id]);
  useTidyOnLeave();
  const record = (draft.profile?.[collection] as { id: string }[] | undefined)?.find((entry) => entry.id === id) as ResumeProfile[K][number] | undefined;
  const change = (patch: Partial<ResumeProfile[K][number]>) => draft.update((profile) => ({
    ...profile, [collection]: (profile[collection] as { id: string }[]).map((entry) => entry.id === id ? { ...entry, ...patch } : entry),
  }));
  /** Removes it and goes back, with Undo. */
  const remove = (label: string) => {
    const before = draft.profile;
    if (!before) return;
    draft.update((profile) => ({ ...profile, [collection]: (profile[collection] as { id: string }[]).filter((entry) => entry.id !== id) }));
    router.back();
    toast.show({ message: `${label} deleted`, icon: "remove", duration: UNDO_TOAST_DURATION, action: { label: "Undo", run: () => draft.update(() => before) } });
  };
  return { record, change, remove, isNew: created.current, ready: Boolean(draft.profile) };
}

/** Which date wheel is open; one at a time. */
function useOpenWheel() {
  const [open, setOpen] = useState<string | null>(null);
  return { isOpen: (key: string) => open === key, toggle: (key: string) => setOpen((current) => current === key ? null : key) };
}

export function RolePage() {
  const { record, change, remove, isNew } = useRecord("experience", () => ({ id: "", company: "", title: "", location: "", startDate: "", endDate: "", bullets: [] }));
  const wheel = useOpenWheel();
  const smooth = useMotionTrial("wheel");
  if (!record) return <YouPage title={isNew ? "New role" : "Role"}>{null}</YouPage>;
  const current = PRESENT.test(record.endDate.trim());
  return <YouPage title={isNew ? "New role" : "Role"}>
    <FieldGroup>
      <TextField label="Title" value={record.title} onChangeText={(title) => change({ title })} autoCapitalize="words" autoFocus={isNew} />
      <TextField label="Company" value={record.company} onChangeText={(company) => change({ company })} autoCapitalize="words" />
      <TextField label="Location" value={record.location} onChangeText={(location) => change({ location })} autoCapitalize="words" />
    </FieldGroup>
    <FieldGroup>
      <MonthRow label="Started" value={monthInputValue(record.startDate)} onChange={(startDate) => change({ startDate })} open={wheel.isOpen("start")} onToggle={() => wheel.toggle("start")} />
      {/* Folds away while you work here, and back (flow run 5.2). */}
      <Fold shown={!current} animate={smooth}>
        <MonthRow label="Ended" value={monthInputValue(record.endDate)} onChange={(endDate) => change({ endDate })} open={wheel.isOpen("end")} onToggle={() => wheel.toggle("end")} />
      </Fold>
      <SwitchRow label="I work here now" value={current} onChange={(on) => change({ endDate: on ? "Present" : "" })} />
    </FieldGroup>
    <FieldGroup label="What you did">
      <BulletRows items={record.bullets} onChange={(bullets) => change({ bullets })} />
    </FieldGroup>
    {isNew ? null : <DangerRow label="Delete experience" onPress={() => remove("Experience")} />}
  </YouPage>;
}

const degreeShort: Record<DegreeType, string> = {
  high_school: "High school", associate: "Associate's", bachelor: "Bachelor's", master: "Master's",
  doctorate: "Doctorate", professional: "Professional", certificate: "Certificate", other: "Other",
};

export function SchoolPage() {
  const { record, change, remove, isNew } = useRecord("education", () => ({
    id: "", institution: "", credentials: [{ id: newId(), fieldsOfStudy: [""] }], minors: [], location: "", startDate: "", endDate: "", gpa: "",
  }));
  const wheel = useOpenWheel();
  const [secondMajor, setSecondMajor] = useState(false);
  if (!record) return <YouPage title="School">{null}</YouPage>;
  const credential = record.credentials[0] ?? { id: newId(), fieldsOfStudy: [] };
  const fields = credential.fieldsOfStudy;
  const setCredential = (patch: Partial<typeof credential>) => change({ credentials: [{ ...credential, ...patch }, ...record.credentials.slice(1)] });
  const setField = (index: number) => (value: string) => {
    const next = [...fields];
    next[index] = value;
    setCredential({ fieldsOfStudy: next });
  };
  const showSecond = secondMajor || (fields[1]?.trim().length ?? 0) > 0;
  return <YouPage title="School">
    <FieldGroup>
      <TextField label="School" value={record.institution} onChangeText={(institution) => change({ institution })} autoCapitalize="words" autoFocus={isNew} />
      <TextField label="City" value={record.location} onChangeText={(location) => change({ location })} autoCapitalize="words" />
    </FieldGroup>
    <FieldGroup>
      <PickRow label="Degree" value={credential.degreeType ? degreeShort[credential.degreeType] : "Choose"}
        options={(Object.keys(degreeShort) as DegreeType[]).map((type) => ({ id: type, title: degreeShort[type], checked: credential.degreeType === type, onSelect: () => setCredential({ degreeType: type }) }))} />
      <TextField label="Major" value={fields[0] ?? ""} onChangeText={setField(0)} autoCapitalize="words" />
      {showSecond
        ? <TextField label="Second major" value={fields[1] ?? ""} onChangeText={setField(1)} autoCapitalize="words" autoFocus={secondMajor && !fields[1]} />
        : <AddRow label="Add a second major" onPress={() => setSecondMajor(true)} />}
      <TextField label="Minor" value={record.minors[0] ?? ""} onChangeText={(minor) => change({ minors: minor ? [minor, ...record.minors.slice(1)] : record.minors.slice(1) })} autoCapitalize="words" />
    </FieldGroup>
    <FieldGroup>
      <MonthRow label="Started" value={monthInputValue(record.startDate)} onChange={(startDate) => change({ startDate })} open={wheel.isOpen("start")} onToggle={() => wheel.toggle("start")} />
      <MonthRow label="Graduating" value={monthInputValue(record.endDate)} onChange={(endDate) => change({ endDate })} open={wheel.isOpen("end")} onToggle={() => wheel.toggle("end")} />
      <InlineField label="GPA" value={record.gpa ?? ""} onChangeText={(gpa) => change({ gpa })} keyboardType="decimal-pad" />
    </FieldGroup>
    {isNew ? null : <DangerRow label="Delete school" onPress={() => remove("School")} />}
  </YouPage>;
}

export function ProjectPage() {
  const { record, change, remove, isNew } = useRecord("projects", () => ({ id: "", name: "", role: "", url: "", date: "", bullets: [] }));
  const wheel = useOpenWheel();
  if (!record) return <YouPage title="Project">{null}</YouPage>;
  return <YouPage title={isNew ? "New project" : "Project"}>
    <FieldGroup>
      <TextField label="Name" value={record.name} onChangeText={(name) => change({ name })} autoCapitalize="words" autoFocus={isNew} />
      <TextField label="Your role" value={record.role ?? ""} onChangeText={(role) => change({ role })} autoCapitalize="words" />
      <TextField label="Link" value={record.url} onChangeText={(url) => change({ url })} keyboardType="url" />
    </FieldGroup>
    <FieldGroup>
      <MonthRow label="When" value={monthInputValue(record.date ?? "")} onChange={(date) => change({ date })} open={wheel.isOpen("date")} onToggle={() => wheel.toggle("date")} />
    </FieldGroup>
    <FieldGroup label="What you did">
      <BulletRows items={record.bullets} onChange={(bullets) => change({ bullets })} />
    </FieldGroup>
    {isNew ? null : <DangerRow label="Delete project" onPress={() => remove("Project")} />}
  </YouPage>;
}

/** A row whose value opens the iPhone's menu in place (Degree). */
function PickRow({ label, value, options }: { label: string; value: string; options: { id: string; title: string; checked: boolean; onSelect: () => void }[] }) {
  return <View style={styles.pickRow}>
    <Text flex>{label}</Text>
    <Menu title="" items={options}>
      <View style={styles.pickValue} accessibilityRole="button" accessibilityLabel={`${label}, ${value}`}>
        <Text tone="ink-3">{value}</Text>
        <Icon name="pick" size={12} tone="ink-4" />
      </View>
    </Menu>
  </View>;
}

// Skills (R6) and Certifications and awards -----------------------------------

const splitItems = (items: string) => items.split(",").map((item) => item.trim()).filter(Boolean);

/** Tags: filled, since they aren't filters (owner, 2026-10-15, Q9). Tapping
 * one offers to remove it. */
/** A chip's height on one line, and the Add chip's dashed line. */
const TAG_HEIGHT = 32;
const TAG_LINE = 1.5;

function Tag({ label, onRemove }: { label: string; onRemove: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityHint="Removes it" onPress={() => Alert.alert(label, undefined, [
    { text: "Cancel", style: "cancel" },
    { text: "Remove", style: "destructive", onPress: onRemove },
  ])} style={({ pressed }) => [styles.tag, pressed && styles.entryPressed]}>
    <View style={styles.tagLabel}><Text role="subhead">{label}</Text></View>
  </Pressable>;
}

/** The dashed Add chip (owner, 2026-10-14): 1.5 ink-4, 5 on and 4 off. Tap
 * it and you type inside it, next to its plus (owner, 2026-11-08). Return adds what you typed
 * and leaves it open for the next, and closes it when it's empty; leaving it
 * adds what's there and closes. */
function AddTag({ onAdd }: { onAdd: (text: string) => void }) {
  const { theme } = useUnistyles();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const commit = () => {
    if (text.trim()) onAdd(text);
    setText("");
  };
  if (typing) {
    return <View style={[styles.tag, styles.addTag]}>
      <Icon name="add" size={14} tone="ink-3" />
      <View style={styles.tagField}>
        {/* The word, or what's typed, sets the field's width: the chip looks
            the same until you type, then grows with each letter. It's the
            kit's own line, so "Add" sits level with the chips beside it. */}
        <View style={text ? styles.tagSizer : undefined} accessibilityElementsHidden>
          <Text role="subhead" tone="ink-3" lines={1}>{text || "Add"}</Text>
        </View>
        {/* intentional: a field inside the chip, which no kit field is */}
        <TextInput value={text} onChangeText={setText} autoFocus submitBehavior="submit" returnKeyType="done" accessibilityLabel="Add"
          selectionColor={theme.ui.color.accent}
          onSubmitEditing={() => (text.trim() ? commit() : setTyping(false))} onBlur={() => { commit(); setTyping(false); }} style={[styles.tagInput, face.text]} />
      </View>
    </View>;
  }
  return <Pressable accessibilityRole="button" accessibilityLabel="Add" onPress={() => setTyping(true)} style={({ pressed }) => [styles.tag, styles.addTag, pressed && styles.entryPressed]}>
    <Icon name="add" size={14} tone="ink-3" />
    <Text role="subhead" tone="ink-3">Add</Text>
  </Pressable>;
}

function TagGroup({ title, tags, onAdd, onRemove, onDelete }: {
  title: string; tags: string[]; onAdd: (text: string) => void; onRemove: (index: number) => void;
  /** Takes the whole group away (Skills). */
  onDelete?: () => void;
}) {
  return <View style={styles.tagGroup}>
    <View style={styles.tagGroupHead}>
      <Text role="footnote" weight="medium" tone="ink-2">{title}</Text>
      {/* intentional: a small mark on the label's line, which no kit button is */}
      {onDelete ? <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${title}`} onPress={onDelete} hitSlop={14}>
        <Icon name="close" size={14} tone="ink-3" />
      </Pressable> : null}
    </View>
    <View style={styles.tags}>
      {tags.map((tag, index) => <Tag key={`${tag}-${index}`} label={tag} onRemove={() => onRemove(index)} />)}
      <AddTag onAdd={onAdd} />
    </View>
  </View>;
}

export function SkillsPage() {
  return <Loaded title="Skills">{(profile) => <Skills skills={profile.skills} />}</Loaded>;
}

function Skills({ skills }: { skills: ResumeProfile["skills"] }) {
  const { update } = useResumeDraft();
  const setGroup = (index: number, items: string[]) => update((profile) => ({
    ...profile, skills: profile.skills.map((group, at) => at === index ? { ...group, items: items.join(", ") } : group),
  }));
  const addTo = (index: number, text: string) => {
    const added = splitItems(text);
    if (added.length) setGroup(index, [...splitItems(skills[index]?.items ?? ""), ...added]);
  };
  const deleteGroup = (index: number) => {
    const before = skills;
    const name = skills[index]?.category || "Skills";
    update((profile) => ({ ...profile, skills: profile.skills.filter((_, at) => at !== index) }));
    toast.show({ message: `${name} deleted`, icon: "remove", duration: UNDO_TOAST_DURATION, action: { label: "Undo", run: () => update((profile) => ({ ...profile, skills: before })) } });
  };
  const addGroup = () => Alert.prompt("Name the group", "Languages, Frameworks, Tools…", (name) => {
    const category = name?.trim();
    if (category) update((profile) => ({ ...profile, skills: [...profile.skills, { category, items: "" }] }));
  });
  return <YouPage title="Skills" barStaysDown bar={<Button fullWidth icon="add" onPress={addGroup}>Add a group</Button>}>
    {skills.length === 0 ? <EmptyState title="No skills yet" message="Group them: languages, frameworks, tools." /> : null}
    {skills.map((group, index) => <TagGroup key={index} title={group.category || "Skills"} tags={splitItems(group.items)}
      onAdd={(text) => addTo(index, text)} onDelete={() => deleteGroup(index)}
      onRemove={(at) => setGroup(index, splitItems(group.items).filter((_, position) => position !== at))} />)}
  </YouPage>;
}

const MORE_KINDS: OptionalSectionKind[] = ["certifications", "awards", "leadership", "publications", "volunteer"];

export function MorePage() {
  return <Loaded title="Certifications and awards">{(profile) => <More sections={profile.optionalSections} />}</Loaded>;
}

/** Certifications and awards follow Skills: a group per kind, each item a tag. */
function More({ sections }: { sections: ResumeProfile["optionalSections"] }) {
  const { update } = useResumeDraft();
  const shown = MORE_KINDS.filter((kind) => kind === "certifications" || kind === "awards" || sections.some((section) => section.kind === kind));
  const itemsOf = (kind: OptionalSectionKind) => sections.find((section) => section.kind === kind)?.items ?? [];
  const setItems = (kind: OptionalSectionKind, items: { category: string; items: string }[]) => update((profile) => {
    const rest = profile.optionalSections.filter((section) => section.kind !== kind);
    return { ...profile, optionalSections: items.length ? [...rest, { kind, items }] : rest };
  });
  const addItem = (kind: OptionalSectionKind, text: string | undefined) => {
    const title = text?.trim();
    if (title) setItems(kind, [...itemsOf(kind), { category: title, items: "" }]);
  };
  const add = (kind: OptionalSectionKind) => Alert.prompt(`Add to ${optionalNames[kind]}`, undefined, (text) => addItem(kind, text));
  const others = MORE_KINDS.filter((kind) => !shown.includes(kind));
  const addGroup = () => Alert.alert("Add a group", undefined, [
    ...others.map((kind) => ({ text: optionalNames[kind], onPress: () => add(kind) })),
    { text: "Cancel", style: "cancel" as const },
  ]);
  return <YouPage title="Certifications and awards" barStaysDown bar={others.length ? <Button fullWidth icon="add" onPress={addGroup}>Add a group</Button> : undefined}>
    {shown.map((kind) => <TagGroup key={kind} title={optionalNames[kind]} tags={itemsOf(kind).map((item) => item.category)}
      onAdd={(text) => addItem(kind, text)} onRemove={(at) => setItems(kind, itemsOf(kind).filter((_, position) => position !== at))} />)}
  </YouPage>;
}

const styles = StyleSheet.create((theme) => ({
  pdfSlot: { paddingHorizontal: theme.ui.space["4"] },
  pdfCard: {
    flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"], paddingVertical: theme.ui.space["3"], paddingHorizontal: theme.ui.space["4"],
    borderRadius: theme.ui.radius.md, borderCurve: "continuous", backgroundColor: theme.ui.color["bg-grouped"],
  },
  pdfPressed: { opacity: 0.6 },
  // A page's corner and proportions (US Letter), white in either theme.
  pdfPage: {
    width: 40, height: 52, borderRadius: 3, paddingVertical: 7, paddingHorizontal: 6, gap: 3,
    backgroundColor: ui.color.light["bg-grouped"], borderWidth: 1, borderColor: theme.ui.color.outline,
  },
  pdfLine: { height: 2, borderRadius: 1, backgroundColor: ui.color.light["ink-4"] },
  pdfHeading: { height: 3, backgroundColor: ui.color.light["ink-3"] },
  pdfWords: { flex: 1, gap: 2 },
  slot: { paddingHorizontal: theme.ui.size.gutter },
  saveFailed: { flexDirection: "row", gap: theme.ui.space["2"], paddingHorizontal: theme.ui.size.gutter + theme.ui.space["4"] },
  lead: { gap: theme.ui.space["2"] },
  answers: { gap: theme.ui.space["2"] },
  sheetGroup: { paddingHorizontal: theme.ui.space["4"], borderRadius: SHEET_GROUP_RADIUS, borderCurve: "continuous", backgroundColor: theme.ui.color["sheet-group"] },
  sheetRow: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"] },
  sheetRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.ui.color.separator },
  entry: { flexDirection: "row", alignItems: "flex-start" },
  entryPressed: { opacity: 0.6 },
  entryLogo: { width: theme.ui.size.keyline, paddingLeft: theme.ui.size.gutter, paddingTop: theme.ui.space["3"] },
  entryText: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"],
    paddingVertical: theme.ui.space["3"], paddingRight: theme.ui.size.gutter,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.ui.color.separator,
  },
  entryLines: { flex: 1, gap: 0 },
  pickRow: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"] },
  pickValue: { flexDirection: "row", alignItems: "center", gap: theme.ui.space["3"], minHeight: 44 },
  tagGroup: { gap: theme.ui.space["2"], paddingHorizontal: theme.ui.size.gutter },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: theme.ui.space["2"] },
  // One line is 32, a pill. A long one (an award's whole line) wraps inside
  // the chip, keeping a pill's corners (owner, 2026-11-08).
  tag: {
    minHeight: TAG_HEIGHT, maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: theme.ui.space["1"],
    paddingHorizontal: theme.ui.space["4"], paddingVertical: (TAG_HEIGHT - theme.ui.type.subhead.line) / 2,
    borderRadius: TAG_HEIGHT / 2, backgroundColor: theme.ui.color.fill,
  },
  tagLabel: { flexShrink: 1 },
  tagField: { flexShrink: 1 },
  tagSizer: { opacity: 0 },
  // Over its sizer, with 4 past the end so the caret has room there.
  tagInput: {
    position: "absolute", left: 0, right: -theme.ui.space["1"], top: 0, height: theme.ui.type.subhead.line,
    padding: 0, fontSize: theme.ui.type.subhead.size, letterSpacing: theme.ui.type.subhead.tracking, color: theme.ui.color.ink,
  },
  tagGroupHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  // The dashed line stands inside the 32.
  addTag: {
    backgroundColor: "transparent", borderWidth: TAG_LINE, borderStyle: "dashed", borderColor: theme.ui.color["ink-4"], paddingHorizontal: theme.ui.space["3"],
    paddingVertical: (TAG_HEIGHT - theme.ui.type.subhead.line) / 2 - TAG_LINE,
  },
}));
