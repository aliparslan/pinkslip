import { usePublicCompany } from "@pinkslip/data";
import { PageFailure, PageLoading } from "../states/LoadStates";
import { CompanyPage } from "./CompanyPage";

/** The company's page as the list beside a job (features/split). */
export function CompanyList({ slug, selectedId, onOrderChange }: { slug: string; selectedId?: string; onOrderChange?: (ids: string[]) => void }) {
  const company = usePublicCompany(slug);
  if (company.data) return <CompanyPage data={company.data} selectedId={selectedId} onOrderChange={onOrderChange} />;
  if (company.isError) return <PageFailure title="This company didn't load" onRetry={() => void company.refetch()} retrying={company.isFetching} />;
  if (company.data === null) return null;
  return <PageLoading label="Loading company" />;
}
