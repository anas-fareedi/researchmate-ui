import { useCallback, useEffect, useRef, useState } from "react";
import { getHealth } from "@/lib/api";

export type BackendStatus = "checking" | "online" | "offline";

/** Polls the research backend /health endpoint so the UI can show real status. */
export function useBackendHealth(intervalMs = 60_000) {
  const [status, setStatus] = useState<BackendStatus>("checking");
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [detail, setDetail] = useState<string>("");
  const mounted = useRef(true);

  const check = useCallback(async () => {
    setStatus((s) => (s === "checking" ? s : "checking"));
    try {
      const res = await getHealth();
      if (!mounted.current) return;
      setStatus("online");
      setDetail(res?.status ?? "ok");
    } catch (e) {
      if (!mounted.current) return;
      setStatus("offline");
      setDetail((e as Error).message);
    } finally {
      if (mounted.current) setLastChecked(new Date());
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    check();
    const id = window.setInterval(check, intervalMs);
    return () => {
      mounted.current = false;
      window.clearInterval(id);
    };
  }, [check, intervalMs]);

  return { status, detail, lastChecked, check };
}
