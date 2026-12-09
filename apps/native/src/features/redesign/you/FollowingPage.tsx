import { useCompanies, useSetCompanyFollowed } from "@pinkslip/data";
import { CompanyListView, type ListedCompany } from "./CompanyList";

export interface FollowingViewProps {
  companies: readonly ListedCompany[] | undefined;
  failed?: boolean;
  onRetry?: () => void;
  onUnfollow: (company: ListedCompany) => Promise<void>;
}

/** Following (owner, 2026-12-09), beside Hidden companies in Your search:
 * the companies you follow, each with Unfollow. Following narrows; it never
 * brings in jobs outside your search. */
export function FollowingView({ companies, failed, onRetry, onUnfollow }: FollowingViewProps) {
  return <CompanyListView title="Following" companies={companies} failed={failed} onRetry={onRetry}
    empty={{ title: "Not following anyone", message: "Follow a company from its page." }}
    footnote="Their new events and recruiters reach you."
    action={{ label: "Unfollow", failed: (name) => `Couldn't unfollow ${name}. Try again.`, run: onUnfollow }} />;
}

/** Following on the live account. */
export function FollowingPage() {
  const companies = useCompanies();
  const setFollowed = useSetCompanyFollowed();
  const following = companies.data?.filter((company) => Boolean(company.following));
  return <FollowingView companies={following} failed={companies.isError} onRetry={() => void companies.refetch()}
    onUnfollow={async (company) => {
      await setFollowed.mutateAsync({ id: company.id, following: false });
    }} />;
}
