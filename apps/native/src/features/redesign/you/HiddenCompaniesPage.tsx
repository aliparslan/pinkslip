import { useCompanies, useSetCompanyHidden } from "@pinkslip/data";
import { toast } from "../../../ui";
import { CompanyListView, type ListedCompany } from "./CompanyList";

export type HiddenCompany = ListedCompany;

export interface HiddenCompaniesViewProps {
  companies: readonly HiddenCompany[] | undefined;
  failed?: boolean;
  onRetry?: () => void;
  onShow: (company: HiddenCompany) => Promise<void>;
}

/** Hidden companies (Paper "You · Oct 14", owner 2026-10-14), reached from
 * Your search: each with Show, which brings its jobs back. */
export function HiddenCompaniesView({ companies, failed, onRetry, onShow }: HiddenCompaniesViewProps) {
  return <CompanyListView title="Hidden companies" companies={companies} failed={failed} onRetry={onRetry}
    empty={{ title: "None hidden", message: "Companies you hide show up here." }}
    footnote="Their jobs stay out of Jobs, alerts and auto-apply."
    action={{ label: "Show", failed: (name) => `Couldn't show ${name}. Try again.`, run: onShow }} />;
}

/** Hidden companies on the live account. */
export function HiddenCompaniesPage() {
  const companies = useCompanies();
  const setHidden = useSetCompanyHidden();
  const hidden = companies.data?.filter((company) => Boolean(company.blocked));
  return <HiddenCompaniesView companies={hidden} failed={companies.isError} onRetry={() => void companies.refetch()}
    onShow={async (company) => {
      await setHidden.mutateAsync({ id: company.id, hidden: false });
      toast.success(`${company.name} is back in Jobs`);
    }} />;
}
