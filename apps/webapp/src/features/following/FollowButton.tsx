import { Link } from "@tanstack/react-router";
import { Check, Plus } from "@phosphor-icons/react";
import { useSession, useSetCompanyFollowed } from "@pinkslip/data";
import { Button, ButtonLink, toast } from "../../ui";
import { useSessionAccess } from "../jobs/useJobActions";

export interface FollowButtonProps {
  /** Every source under the company's name: following follows them all. */
  ids: readonly string[];
  name: string;
  following: boolean;
}

/**
 * Follow on a company's page (the app's CompanyPage.tsx `FollowButton`).
 * Following narrows Jobs and alerts to the companies you follow. It needs an
 * account, so a visitor or guest is sent to sign in.
 */
export function FollowButton({ ids, name, following }: FollowButtonProps) {
  const session = useSession();
  const open = Boolean(session.data?.me?.features?.following_enabled);
  const { state } = useSessionAccess();
  const setFollowed = useSetCompanyFollowed();

  // Until the session is known, a plain Follow, not "Soon" or a sign-in link.
  if (session.isPending || state === undefined) return <Button size="small" icon={Plus} disabled>Follow</Button>;
  if (state !== "authenticated") {
    return <ButtonLink size="small" icon={Plus} render={(props) => <Link to="/settings/account" {...props} />}>Follow</ButtonLink>;
  }
  if (!open || ids.length === 0) return <Button size="small" icon={Plus} disabled>Follow · Soon</Button>;

  const toggle = () => {
    const next = !following;
    void Promise.allSettled(ids.map((id) => setFollowed.mutateAsync({ id, following: next }))).then((results) => {
      if (results.some((result) => result.status === "rejected")) {
        toast.error(next ? `Couldn't follow ${name}. Try again.` : `Couldn't unfollow ${name}. Try again.`);
      }
    });
  };
  return following
    ? <Button size="small" icon={Check} onClick={toggle}>Following</Button>
    : <Button size="small" variant="primary" icon={Plus} onClick={toggle}>Follow</Button>;
}
