import { Link } from "@tanstack/react-router";
import { companySlug } from "@pinkslip/domain/public-jobs";
import type { Company } from "@pinkslip/core/api";
import { useCompanies, useSession, useSetCompanyFollowed } from "@pinkslip/data";
import { Button, CompanyLogo, SettingsGroup, SettingsRow, toast, UNDO_TOAST_DURATION } from "../../ui";

interface Followed {
  name: string;
  slug: string;
  website: string;
  ids: string[];
}

/** Sources under one name are one company here, as on its page. */
function followedCompanies(companies: readonly Company[]): Followed[] {
  const byName = new Map<string, Followed>();
  for (const company of companies) {
    if (!company.following) continue;
    const slug = companySlug(company.name);
    const known = byName.get(slug);
    if (known) known.ids.push(company.id);
    else byName.set(slug, { name: company.name, slug, website: company.website, ids: [company.id] });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Following in Job preferences, where the app keeps it beside your search:
 * the companies you follow, each with Unfollow. Following narrows Jobs and
 * alerts; it never brings in jobs outside your search.
 */
export function FollowingGroup() {
  const open = Boolean(useSession().data?.me?.features?.following_enabled);
  const companies = useCompanies(open);
  const setFollowed = useSetCompanyFollowed();
  if (!open || !companies.data) return null;
  const followed = followedCompanies(companies.data);

  const setAll = (company: Followed, following: boolean) => {
    void Promise.allSettled(company.ids.map((id) => setFollowed.mutateAsync({ id, following }))).then((results) => {
      if (results.some((result) => result.status === "rejected")) {
        toast.error(following ? `Couldn't follow ${company.name}. Try again.` : `Couldn't unfollow ${company.name}. Try again.`);
      } else if (!following) toast.show({
        message: `Unfollowed ${company.name}`, duration: UNDO_TOAST_DURATION,
        action: { label: "Undo", run: () => setAll(company, true) },
      });
    });
  };

  return <SettingsGroup title="Following" note={followed.length > 0 ? "Their new events and recruiters reach you." : undefined}>
    {followed.length === 0
      ? <SettingsRow label="Not following anyone" detail="Follow a company from its page." />
      : followed.map((company) => <SettingsRow key={company.slug}
        label={<Link to="/companies/$slug" params={{ slug: company.slug }}>{company.name}</Link>}
        leading={<CompanyLogo name={company.name} domain={company.website} />}>
        <Button size="small" variant="plain" onClick={() => setAll(company, false)}>Unfollow</Button>
      </SettingsRow>)}
  </SettingsGroup>;
}
