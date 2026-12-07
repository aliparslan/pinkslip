import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { devicePushStatus } from "../../platform/push";

/** Device push state, rechecked when the app comes back (from Settings). */
export function useDevicePush() {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof devicePushStatus>> | null>(null);
  const refresh = useCallback(() => devicePushStatus().then((next) => { setStatus(next); return next; }), []);
  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") void refresh(); });
    return () => subscription.remove();
  }, [refresh]);
  return { status, setStatus, refresh };
}
