import { useState } from "react";
import { Bell } from "@phosphor-icons/react";
import {
  useApi, useNotificationSettings, usePreferences, usePushSettings, useUpdateNotificationSettings, useUpdatePreferences, useUpdatePushSettings,
} from "@pinkslip/data";
import { Button, SettingsGroup, SettingsPage, SettingsRow, Switch, toast } from "../../ui";
import { PageFailure, PageLoading } from "../states/LoadStates";
import { enablePush, usePushStatus, type PushStatus } from "./push";

const statusLabel: Record<PushStatus, { text: string }> = {
  enabled: { text: "On" },
  disabled: { text: "Off" },
  promptable: { text: "Off" },
  denied: { text: "Blocked" },
  "requires-install": { text: "Add to Home Screen first" },
  unsupported: { text: "Not available in this browser" },
};

export function Alerts() {
  const api = useApi();
  const settings = usePushSettings();
  const preferences = usePreferences();
  const updateSettings = useUpdatePushSettings();
  const updatePreferences = useUpdatePreferences();
  const { status, setStatus, refresh } = usePushStatus();
  const [enabling, setEnabling] = useState(false);
  const [registrationFailed, setRegistrationFailed] = useState(false);
  const [testing, setTesting] = useState<number | null>(null);
  const [on, setOn] = useState<boolean | null>(null);
  const alertsOn = on ?? settings.data?.enabled ?? false;
  const kinds = useNotificationSettings().data?.kinds;
  const updateKinds = useUpdateNotificationSettings();
  const [onlyChoice, setOnlyChoice] = useState<boolean | null>(null);
  const [newsChoice, setNewsChoice] = useState<boolean | null>(null);

  if (settings.isPending) return <PageLoading label="Loading alerts" />;
  if (settings.isError) return <PageFailure title="Alerts didn't load" onRetry={() => void settings.refetch()} retrying={settings.isFetching} />;

  const setAlerts = (enabled: boolean) => {
    setOn(enabled);
    updateSettings.mutate(enabled, {
      onError: () => {
        setOn(!enabled);
        toast.error("Couldn't update alerts. Try again.");
      },
    });
    const profile = preferences.data?.search_profile;
    if (profile) updatePreferences.mutate({ search_profile: { ...profile, notifications_enabled: enabled } });
  };

  const enableDevice = async () => {
    setEnabling(true);
    try {
      const result = await enablePush(api);
      setStatus(result);
      setRegistrationFailed(false);
      if (result === "enabled" && !alertsOn) setAlerts(true);
    } catch {
      setRegistrationFailed((await refresh()) !== "unsupported");
      toast.error("Notifications are allowed, but this device couldn't register. Try again.");
    } finally {
      setEnabling(false);
    }
  };

  const sendTest = (delay: number) => {
    setTesting(delay);
    api.push.test(delay).then(
      (result) => toast.success(result.sent > 0
        ? delay > 0 ? "Test notification on its way." : "Test notification sent."
        : "No registered device received the test."),
      () => toast.error("Couldn't send a test. Try again."),
    ).finally(() => setTesting(null));
  };

  // Following (the app's Alerts): each is listed only where following is open.
  const followingOnly = kinds?.new_jobs.following_only;
  const followingNews = kinds?.following?.enabled;
  const setFollowing = (change: "only" | "news", value: boolean) => {
    const choose = change === "only" ? setOnlyChoice : setNewsChoice;
    choose(value);
    updateKinds.mutate({ kinds: change === "only" ? { new_jobs: { following_only: value } } : { following: { enabled: value } } }, {
      onSettled: () => choose(null),
      onError: () => toast.error("Couldn't update alerts. Try again."),
    });
  };

  const device = registrationFailed ? { text: "Needs setup" } : status ? statusLabel[status] : null;
  const canEnable = registrationFailed || status === "promptable" || status === "disabled";

  return <SettingsPage title="Alerts">
    <SettingsGroup>
      <SettingsRow label="Job alerts">
        <Switch label="Job alerts" checked={alertsOn} onCheckedChange={setAlerts} />
      </SettingsRow>
      {alertsOn && followingOnly !== undefined && <SettingsRow label="Only companies I follow">
        <Switch label="Only companies I follow" checked={onlyChoice ?? followingOnly} onCheckedChange={(value) => setFollowing("only", value)} />
      </SettingsRow>}
    </SettingsGroup>
    {followingNews !== undefined && <SettingsGroup>
      <SettingsRow label="Events and recruiters" detail="From companies I follow">
        <Switch label="Events and recruiters" checked={newsChoice ?? followingNews} onCheckedChange={(value) => setFollowing("news", value)} />
      </SettingsRow>
    </SettingsGroup>}
    <SettingsGroup note={status === "requires-install" ? "Add Pinkslip to your Home Screen: on iPhone, tap Share, then Add to Home Screen. Open Pinkslip from there to turn on alerts."
      : status === "denied" ? "Notifications are blocked for this site. Allow them in your browser’s site settings, then come back." : undefined}>
      <SettingsRow label="This device" detail={device?.text}>
        {canEnable && <Button size="small" icon={Bell} disabled={enabling} onClick={() => void enableDevice()}>
          {registrationFailed ? "Retry" : "Turn on"}
        </Button>}
      </SettingsRow>
      {status === "enabled" && !registrationFailed && <SettingsRow label="Send a test">
        <Button size="small" disabled={testing !== null} onClick={() => sendTest(0)}>Now</Button>
        <Button size="small" disabled={testing !== null} onClick={() => sendTest(5)}>In 5 seconds</Button>
      </SettingsRow>}
    </SettingsGroup>
  </SettingsPage>;
}
