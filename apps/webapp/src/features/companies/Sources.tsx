import { useState } from "react";
import { Buildings, DotsThree, PencilSimple, Plus, Trash, WarningCircle } from "@phosphor-icons/react";
import {
  friendlyPollError, matchesSourceStatus as matchesStatus, SOURCE_STATUSES as STATUSES, sourceNeedsAttention as needsAttention, type SourceStatus as Status,
} from "@pinkslip/core/admin-format";
import type { Company } from "@pinkslip/core/api";
import {
  COMPANY_SOURCE_TYPES, companySourceInput, companySourceLabel, isPollableCompanySourceType,
  POLLABLE_COMPANY_SOURCE_TYPES, type PollableCompanySourceType,
} from "@pinkslip/domain/company-sources";
import {
  useCompanies, useCreateCompany, useDeleteCompany, usePollCompany, useToggleCompany, useUpdateCompany, useVerifySource,
} from "@pinkslip/data";
import { Alert, AlertDialog, Button, Dialog, Field, Input, Select as KitSelect, Stack, toast } from "../../kit";
import {
  Button as DeskButton, CompanyLogo, EmptyNote, IconButton, Menu, MenuItem, SearchField, Select, SettingsGroup, SettingsPage, Switch,
} from "../../ui";
import { PageFailure, PageLoading } from "../states/LoadStates";
import { COMPANY_PAGE_SIZE, CompanyName, matchesQuery } from "./Companies";
import styles from "./Companies.module.css";

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** `Companies.svelte` (admin mode): every source with its ATS, health and an
 * enable switch; add, edit (then a one-off poll to check the fix), remove,
 * and verify a slug before saving. */
export function Sources() {
  const companies = useCompanies();
  const toggle = useToggleCompany();
  const [query, setQuery] = useState("");
  const [ats, setAts] = useState<string>("all");
  const [status, setStatus] = useState<Status>("active");
  const [limit, setLimit] = useState(COMPANY_PAGE_SIZE);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [removing, setRemoving] = useState<Company | null>(null);

  const all = companies.data ?? [];
  const shown = all.filter((company) => (ats === "all" || company.ats_type === ats) && matchesStatus(company, status) && matchesQuery(company, query));
  const filter = (apply: () => void) => { apply(); setLimit(COMPANY_PAGE_SIZE); };
  const attention = all.filter(needsAttention).length;

  return <SettingsPage title="Sources" aside={<DeskButton variant="primary" size="small" icon={Plus} onClick={() => setAdding(true)}>Add source</DeskButton>}>
    {companies.data && <div className={styles.summary} aria-label="Source status">
      <span><strong>{all.filter((company) => company.enabled).length}</strong> active</span>
      {attention > 0 && <span className={styles.attention}><strong>{attention}</strong> need attention</span>}
      <span>{all.length} total</span>
    </div>}
    <div className={styles.find}>
      <SearchField look="compact" aria-label="Search sources" placeholder="Search sources" value={query}
        onChange={(event) => filter(() => setQuery(event.target.value))} onClear={() => filter(() => setQuery(""))} />
      <Select label="Source" value={ats} onChange={(next) => filter(() => setAts(next))} options={[
        { value: "all", label: "All sources" },
        ...COMPANY_SOURCE_TYPES.map((type) => ({ value: type as string, label: companySourceLabel(type) })),
      ]} />
      <Select<Status> label="Status" value={status} onChange={(next) => filter(() => setStatus(next))}
        options={STATUSES.map((option) => ({ value: option.value, label: option.label }))} />
    </div>

    {companies.isPending ? <PageLoading label="Loading sources" />
      : companies.isError && !companies.data
        ? <PageFailure title="Sources didn't load" onRetry={() => void companies.refetch()} retrying={companies.isFetching} />
      : shown.length === 0 ? <EmptyNote icon={Buildings} title="No sources found" message="Adjust the filters or add a source." />
      : <>
        <SettingsGroup list action={<span className={styles.count}>{shown.length} shown</span>}>
          {shown.slice(0, limit).map((company) => <li key={company.id} className={styles.item}>
            <SourceRow company={company}
              onToggle={(enabled) => toggle.mutate({ id: company.id, enabled }, { onError: () => toast.error("Couldn't update that source. Try again.") })}
              onEdit={() => setEditing(company)} onRemove={() => setRemoving(company)} />
          </li>)}
        </SettingsGroup>
        {shown.length > limit && <div className={styles.more}>
          <DeskButton size="small" onClick={() => setLimit(limit + COMPANY_PAGE_SIZE)}>Show {Math.min(COMPANY_PAGE_SIZE, shown.length - limit)} more</DeskButton>
        </div>}
      </>}

    <Dialog open={adding} onOpenChange={setAdding} title="Add a source" size="sm">
      {adding && <AddSourceForm onDone={() => setAdding(false)} />}
    </Dialog>
    <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null); }} title="Edit source" size="sm">
      {editing && <EditSourceForm key={editing.id} company={editing} onDone={() => setEditing(null)} />}
    </Dialog>
    <RemoveSource company={removing} onClose={() => setRemoving(null)} />
  </SettingsPage>;
}

function SourceRow({ company, onToggle, onEdit, onRemove }: {
  company: Company;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const failing = needsAttention(company);
  return <div className={styles.row}>
    <CompanyLogo name={company.name} domain={company.website} size="card" />
    <span className={styles.copy}>
      <CompanyName company={company} />
      <span className={styles.meta}>
        <span>{companySourceLabel(company.ats_type)}</span>
        <span className={styles.slug} title={company.ats_slug}>{company.ats_slug}</span>
        {company.quarantined_at ? <span className={styles.bad}>Paused</span>
          : company.last_poll_status === "error" ? <span className={styles.bad}>Error</span> : null}
      </span>
      {failing && company.last_poll_error && <span className={styles.error} title={company.last_poll_error}>
        <WarningCircle size={14} weight="fill" aria-hidden />
        <span className={styles.errorText}>
          {friendlyPollError(company.last_poll_error)}{company.quarantined_at ? ` · since ${shortDate(company.quarantined_at)}` : ""}
        </span>
      </span>}
    </span>
    <span className={styles.actions}>
      <Switch label={`Enable ${company.name}`} checked={Boolean(company.enabled)} onCheckedChange={onToggle} />
      <Menu align="end" label={`More actions for ${company.name}`}
        trigger={<IconButton icon={DotsThree} label={`More actions for ${company.name}`} look="quiet" />}>
        <MenuItem icon={PencilSimple} onSelect={onEdit}>Edit source</MenuItem>
        <MenuItem icon={Trash} tone="danger" onSelect={onRemove}>Remove source</MenuItem>
      </Menu>
    </span>
  </div>;
}

/** "Verify": asks the API to read the board and reports what it found. */
function useVerification() {
  const verify = useVerifySource();
  const [result, setResult] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const run = (atsType: PollableCompanySourceType, slug: string) => {
    setResult(null);
    verify.mutate({ ats_type: atsType, ats_slug: slug.trim() }, {
      onSuccess: (outcome) => setResult(outcome.ok
        ? { tone: "success", message: `${outcome.total_jobs ?? 0} jobs found${outcome.sample_jobs?.[0]?.title ? ` · ${outcome.sample_jobs[0].title}` : ""}` }
        : { tone: "error", message: outcome.error ?? "Verification failed" }),
      onError: () => setResult({ tone: "error", message: "Couldn't verify that source. Try again." }),
    });
  };
  const notice = result && <Alert tone={result.tone} size="compact">{result.message}</Alert>;
  return { run, pending: verify.isPending, notice, reset: () => setResult(null) };
}

function SourceFields({ atsType, slug, onAtsType, onSlug, legacy }: {
  atsType: string;
  slug: string;
  onAtsType: (value: PollableCompanySourceType) => void;
  onSlug: (value: string) => void;
  legacy?: boolean;
}) {
  const input = companySourceInput(atsType);
  return <div className={styles.pair}>
    <Field label="ATS" error={legacy ? "Choose a supported ATS to migrate this source." : undefined}>
      <KitSelect value={atsType} onChange={(event) => onAtsType(event.target.value as PollableCompanySourceType)}>
        {legacy && <option value={atsType} disabled>{companySourceLabel(atsType)} (legacy)</option>}
        {POLLABLE_COMPANY_SOURCE_TYPES.map((type) => <option key={type} value={type}>{companySourceLabel(type)}</option>)}
      </KitSelect>
    </Field>
    <Field label={input.label}>
      <Input type={input.type} value={slug} placeholder={input.placeholder} onChange={(event) => onSlug(event.target.value)} />
    </Field>
  </div>;
}

function AddSourceForm({ onDone }: { onDone: () => void }) {
  const create = useCreateCompany();
  const verification = useVerification();
  const [name, setName] = useState("");
  const [atsType, setAtsType] = useState<PollableCompanySourceType>("greenhouse");
  const [slug, setSlug] = useState("");
  const [website, setWebsite] = useState("");
  const ready = name.trim() !== "" && slug.trim() !== "";
  const submit = () => create.mutate({ name: name.trim(), ats_type: atsType, ats_slug: slug.trim(), website: website.trim() || undefined }, {
    onSuccess: (created) => { toast.success(`${created.name} added`); onDone(); },
    onError: () => toast.error("Couldn't add that source. Try again."),
  });
  return <Stack gap="4">
    <Field label="Company name">
      <Input value={name} placeholder="Stripe" onChange={(event) => setName(event.target.value)} />
    </Field>
    <SourceFields atsType={atsType} slug={slug} onAtsType={(value) => { setAtsType(value); verification.reset(); }}
      onSlug={(value) => { setSlug(value); verification.reset(); }} />
    <Field label="Website" optional>
      <Input type="url" value={website} placeholder="https://stripe.com" onChange={(event) => setWebsite(event.target.value)} />
    </Field>
    {verification.notice}
    <div className={styles.pair}>
      <Button variant="secondary" disabled={!slug.trim()} pending={verification.pending} onClick={() => verification.run(atsType, slug)}>Verify</Button>
      <Button variant="primary" disabled={!ready} pending={create.isPending} onClick={submit}>Add source</Button>
    </div>
  </Stack>;
}

function EditSourceForm({ company, onDone }: { company: Company; onDone: () => void }) {
  const update = useUpdateCompany();
  const poll = usePollCompany();
  const verification = useVerification();
  const [name, setName] = useState(company.name);
  const [atsType, setAtsType] = useState<string>(company.ats_type);
  const [slug, setSlug] = useState(company.ats_slug);
  const legacy = !isPollableCompanySourceType(atsType);
  const ready = name.trim() !== "" && slug.trim() !== "" && !legacy;

  const save = () => {
    if (!isPollableCompanySourceType(atsType)) return;
    const label = name.trim();
    update.mutate({ id: company.id, name: label, ats_type: atsType, ats_slug: slug.trim() }, {
      onSuccess: () => {
        onDone();
        const key = `company-poll-${company.id}`;
        toast.show({ message: `${label} saved · checking source`, tone: "info", duration: null, dedupeKey: key });
        poll.mutate(company.id, {
          onSuccess: (result) => result.last_poll_status === "error"
            ? toast.error(`${label} is still failing`, { duration: null, dedupeKey: key })
            : toast.success(`${label} fixed${result.new_jobs ? ` · ${result.new_jobs} new jobs` : ""}`, { dedupeKey: key }),
          onError: () => toast.error(`Couldn't check ${label}`, { dedupeKey: key }),
        });
      },
      onError: () => toast.error("Couldn't save that source. Try again."),
    });
  };

  return <Stack gap="4">
    <Field label="Name">
      <Input value={name} onChange={(event) => setName(event.target.value)} />
    </Field>
    <SourceFields atsType={atsType} slug={slug} legacy={legacy}
      onAtsType={(value) => { setAtsType(value); verification.reset(); }} onSlug={(value) => { setSlug(value); verification.reset(); }} />
    {verification.notice}
    <div className={styles.pair}>
      <Button variant="secondary" disabled={!slug.trim() || legacy} pending={verification.pending}
        onClick={() => isPollableCompanySourceType(atsType) && verification.run(atsType, slug)}>Verify</Button>
      <Button variant="primary" disabled={!ready} pending={update.isPending} onClick={save}>Save</Button>
    </div>
  </Stack>;
}

function RemoveSource({ company, onClose }: { company: Company | null; onClose: () => void }) {
  const remove = useDeleteCompany();
  return <AlertDialog open={company !== null} onOpenChange={(open) => { if (!open) onClose(); }} tone="danger"
    title={company ? `Remove ${company.name}?` : "Remove source?"}
    description="Its jobs stop updating. Turning the source off keeps it for later instead."
    confirmLabel="Remove" pending={remove.isPending}
    onConfirm={() => company && remove.mutate(company.id, {
      onSuccess: () => { toast.success(`${company.name} removed`); onClose(); },
      onError: () => toast.error("Couldn't remove that source. Try again."),
    })} />;
}
