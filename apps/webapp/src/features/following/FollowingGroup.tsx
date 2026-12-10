import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { companySlug } from "@pinkslip/domain/public-jobs";
import type { Company } from "@pinkslip/core/api";
import { useCompanies, useSession, useSetCompanyFollowed } from "@pinkslip/data";
import { Button, CompanyLogo, SearchField, SettingsGroup, SettingsRow, toast, UNDO_TOAST_DURATION } from "../../ui";

interface Followed {
  name: string;
  slug: string;
  website: string;
  ids: string[];
}

/** Sources under one name are one company here, as on its page. */
function byCompany(companies: readonly Company[]): Array<Followed & { following: boolean }> {
  const byName = new Map<string, Followed & { following: boolean }>();
  for (const company of companies) {
    if (!company.enabled) continue;
    const slug = companySlug(company.name);
    const known = byName.get(slug);
    if (known) {
      known.ids.push(company.id);
      known.following ||= Boolean(company.following);
    } else byName.set(slug, { name: company.name, slug, website: company.website, ids: [company.id], following: Boolean(company.following) });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The first few companies whose name starts with, then contains, the words;
 * shorter names first, so "ra" finds Ramp before Radix Trading. */
function matching(companies: readonly Followed[], query: string): Followed[] {
  const words = query.trim().toLowerCase();
  if (!words) return [];
  const starts = companies.filter((company) => company.name.toLowerCase().startsWith(words))
    .sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
  const contains = companies.filter((company) => !starts.includes(company) && company.name.toLowerCase().includes(words));
  return [...starts, ...contains].slice(0, 5);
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
  const [query, setQuery] = useState("");
  if (!open || !companies.data) return null;
  const all = byCompany(companies.data);
  const followed = all.filter((company) => company.following);
  const found = matching(all.filter((company) => !company.following), query);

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

  // `#following`: Jobs' "Edit who you follow" lands here.
  return <div id="following"><SettingsGroup title="Following" note={followed.length > 0 ? "Their new events and recruiters reach you." : "You can also follow one from its page."}>
    {followed.map((company) => <SettingsRow key={company.slug}
      label={<Link to="/companies/$slug" params={{ slug: company.slug }}>{company.name}</Link>}
      leading={<CompanyLogo name={company.name} domain={company.website} />}>
      <Button size="small" variant="plain" onClick={() => setAll(company, false)}>Unfollow</Button>
    </SettingsRow>)}
    <SettingsRow layout="stack">
      <SearchField look="compact" placeholder="Follow a company" aria-label="Find a company to follow" value={query}
        onChange={(event) => setQuery(event.target.value)} onClear={() => setQuery("")} />
    </SettingsRow>
    {query.trim() && found.length === 0 && <SettingsRow label="No company by that name" detail="Ask for it from Companies." />}
    {found.map((company) => <SettingsRow key={company.slug} label={company.name}
      leading={<CompanyLogo name={company.name} domain={company.website} />}>
      <Button size="small" onClick={() => { setAll(company, true); setQuery(""); }}>Follow</Button>
    </SettingsRow>)}
  </SettingsGroup></div>;
}
