import { useMemo, useState } from "react";
import { ArrowUUpLeft, Buildings, EyeSlash, Flag, Plus } from "@phosphor-icons/react";
import type { Company } from "@pinkslip/core/api";
import { companyCareersUrl } from "@pinkslip/domain/company-sources";
import { useCompanies, useReportCompany, useRequestCompany, useSetCompanyHidden } from "@pinkslip/data";
import {
  Button as KitButton, Dialog, EmptyState, Field, Input, Stack, Textarea, toast, UNDO_TOAST_DURATION,
} from "../../kit";
import { Button, CompanyLogo, IconButton, SearchField, Segmented, SettingsGroup, SettingsPage, SettingsRow } from "../../ui";
import { PageFailure, PageLoading } from "../states/LoadStates";
import styles from "./Companies.module.css";

export const COMPANY_PAGE_SIZE = 40;

type View = "all" | "hidden";

export const enabled = (company: Company) => Boolean(company.enabled);

/** Name or ATS slug contains the query. */
export function matchesQuery(company: Company, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle === "" || company.name.toLowerCase().includes(needle) || company.ats_slug.toLowerCase().includes(needle);
}

/** The company name, linked to its careers page when the source has one. */
export function CompanyName({ company }: { company: Company }) {
  const url = companyCareersUrl(company.ats_type, company.ats_slug);
  return url
    ? <a className={styles.name} href={url} target="_blank" rel="noopener noreferrer">{company.name}</a>
    : <span className={styles.name}>{company.name}</span>;
}

/** `Companies.svelte` (user mode): every company Pinkslip follows, with Hide
 * (Undo) and Report on each, and the hidden ones under their own tab with
 * Restore. A search with no exact match offers to request that company.
 * `desk` is the rail's page: a toolbar with the title and the list in the
 * reading column, as Tracker has, rather than the phone's screen with Back. */
export function Companies({ desk = false }: { desk?: boolean }) {
  const companies = useCompanies();
  const setHidden = useSetCompanyHidden();
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(COMPANY_PAGE_SIZE);
  const [reporting, setReporting] = useState<Company | null>(null);
  const [requesting, setRequesting] = useState<string | null>(null);

  const followed = useMemo(() => (companies.data ?? []).filter(enabled), [companies.data]);
  const hiddenCount = followed.filter((company) => company.blocked).length;
  const shown = followed.filter((company) => Boolean(company.blocked) === (view === "hidden") && matchesQuery(company, query));
  const candidate = query.trim();
  const offerRequest = view === "all" && candidate.length >= 2
    && !(companies.data ?? []).some((company) => company.name.trim().toLowerCase() === candidate.toLowerCase());

  const search = (value: string) => { setQuery(value); setLimit(COMPANY_PAGE_SIZE); };
  const hide = (company: Company, hidden: boolean) => setHidden.mutate({ id: company.id, hidden }, {
    onSuccess: () => {
      if (!hidden) return;
      toast.show({
        message: `${company.name} hidden from jobs`, duration: UNDO_TOAST_DURATION,
        action: { label: "Undo", run: () => setHidden.mutate({ id: company.id, hidden: false }) },
      });
    },
    onError: () => toast.error(hidden ? "Couldn't hide that company. Try again." : "Couldn't restore that company. Try again."),
  });

  const content = <>
    <div className={styles.find}>
      <SearchField look="compact" aria-label="Search companies" placeholder="Search companies" value={query}
        onChange={(event) => search(event.target.value)} onClear={() => search("")} />
      <Segmented label="Companies" value={view} onChange={(next) => { setView(next); setLimit(COMPANY_PAGE_SIZE); }} options={[
        { value: "all", label: "All" },
        { value: "hidden", label: hiddenCount ? `Hidden ${hiddenCount}` : "Hidden" },
      ]} />
    </div>

    {companies.isPending ? <PageLoading label="Loading companies" />
      : companies.isError && !companies.data
        ? <PageFailure title="Companies didn't load" onRetry={() => void companies.refetch()} retrying={companies.isFetching} />
      : shown.length === 0 && !offerRequest
        ? <EmptyState icon={view === "hidden" ? EyeSlash : Buildings} title={view === "hidden" ? "No hidden companies" : "No companies found"}
          message={view === "hidden" ? "Companies you hide from jobs show up here." : "Try a different name."} />
      : <>
        <SettingsGroup list>
          {shown.slice(0, limit).map((company) => <SettingsRow key={company.id} as="li"
            leading={<CompanyLogo name={company.name} domain={company.website} size="card" />}
            label={<CompanyName company={company} />}>
            {company.blocked
              ? <Button size="small" icon={ArrowUUpLeft} aria-label={`Restore ${company.name}`} onClick={() => hide(company, false)}>Restore</Button>
              : <>
                <IconButton look="quiet" icon={Flag} label={`Report a problem with ${company.name}`} onClick={() => setReporting(company)} />
                <IconButton look="quiet" icon={EyeSlash} label={`Hide ${company.name}`} onClick={() => hide(company, true)} />
              </>}
          </SettingsRow>)}
          {offerRequest && <SettingsRow as="li" tone="plain" label={`Request “${candidate}”`}
            detail="Not seeing it? Pinkslip will look into adding it." onClick={() => setRequesting(candidate)}>
            <Plus size={16} weight="bold" aria-hidden />
          </SettingsRow>}
        </SettingsGroup>
        {shown.length > limit && <div className={styles.more}>
          <Button size="small" onClick={() => setLimit(limit + COMPANY_PAGE_SIZE)}>
            Show {Math.min(COMPANY_PAGE_SIZE, shown.length - limit)} more
          </Button>
        </div>}
      </>}

    <ReportCompanyDialog company={reporting} onClose={() => setReporting(null)} />
    <RequestCompanyDialog name={requesting} onClose={() => setRequesting(null)} />
  </>;

  if (!desk) return <SettingsPage title="Companies">{content}</SettingsPage>;
  return <div className={styles.desk}>
    <div className={styles.bar}><h1 className={styles.title}>Companies</h1></div>
    <div className={styles.column}>{content}</div>
  </div>;
}

function ReportCompanyDialog({ company, onClose }: { company: Company | null; onClose: () => void }) {
  const report = useReportCompany();
  const [notes, setNotes] = useState("");
  return <Dialog open={company !== null} onOpenChange={(open) => { if (!open) onClose(); }} size="sm" busy={report.isPending}
    title={company ? `Report ${company.name}` : "Report"}>
    <Stack gap="4">
      <Field label="What's wrong?" optional>
        <Textarea value={notes} maxLength={1000} placeholder="Jobs are missing or out of date" onChange={(event) => setNotes(event.target.value)} />
      </Field>
      <KitButton variant="primary" fullWidth pending={report.isPending} onClick={() => company && report.mutate({ companyId: company.id, notes: notes.trim() }, {
        onSuccess: () => { toast.success(`Report sent for ${company.name}`); setNotes(""); onClose(); },
        onError: () => toast.error("Couldn't send that report. Try again."),
      })}>Send report</KitButton>
    </Stack>
  </Dialog>;
}

function RequestCompanyDialog({ name, onClose }: { name: string | null; onClose: () => void }) {
  return <Dialog open={name !== null} onOpenChange={(open) => { if (!open) onClose(); }} size="sm" title="Request a company">
    {name !== null && <RequestCompanyForm key={name} initialName={name} onClose={onClose} />}
  </Dialog>;
}

function RequestCompanyForm({ initialName, onClose }: { initialName: string; onClose: () => void }) {
  const request = useRequestCompany();
  const [name, setName] = useState(initialName);
  const [careersUrl, setCareersUrl] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    if (!name.trim()) { setError("Add the company's name."); return; }
    request.mutate({ name: name.trim(), careersUrl: careersUrl.trim(), details: details.trim() }, {
      onSuccess: (result) => {
        toast.success(result.duplicate ? "You've already requested that company" : "Company request sent");
        onClose();
      },
      onError: () => toast.error("Couldn't send that request. Try again."),
    });
  };
  return <Stack gap="4">
    <Field label="Company" error={error}>
      <Input value={name} maxLength={120} onChange={(event) => { setName(event.target.value); setError(null); }} />
    </Field>
    <Field label="Careers page" optional>
      <Input type="url" value={careersUrl} placeholder="https://" onChange={(event) => setCareersUrl(event.target.value)} />
    </Field>
    <Field label="Notes" optional>
      <Textarea value={details} maxLength={1000} onChange={(event) => setDetails(event.target.value)} />
    </Field>
    <KitButton variant="primary" fullWidth pending={request.isPending} onClick={submit}>Send request</KitButton>
  </Stack>;
}
