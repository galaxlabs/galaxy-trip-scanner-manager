import React, { useEffect, useState } from "react";
import { FrappeClient } from "../services/frappe";
import { getOfflineQueueCount, syncOfflineQueue } from "../services/offlineQueue";

type HealthState = "checking" | "online" | "offline";

export default function BackendHealthAgent() {
  const [state, setState] = useState<HealthState>("checking");
  const [detail, setDetail] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    const check = async () => {
      try {
        getOfflineQueueCount().then((count) => {
          if (!cancelled) setPendingCount(count);
        }).catch(() => {});
        const response = await fetch(`/api/health?t=${Date.now()}`, { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (response.ok && payload?.ok) {
          setState("online");
          setDetail(`${payload.latency_ms || 0} ms`);
          const count = await getOfflineQueueCount().catch(() => 0);
          if (!cancelled) setPendingCount(count);
          if (count > 0 && !syncing) {
            setSyncing(true);
            try {
              const result = await syncOfflineQueue(FrappeClient.saveDoc.bind(FrappeClient));
              if (!cancelled) {
                setPendingCount(await getOfflineQueueCount().catch(() => 0));
                if (result.synced > 0) setDetail(`Synced ${result.synced} offline record(s)`);
              }
            } finally {
              if (!cancelled) setSyncing(false);
            }
          }
        } else {
          setState("offline");
          setDetail(payload?.error || payload?.response?.exception || `HTTP ${response.status}`);
        }
      } catch (error: any) {
        if (cancelled) return;
        setState("offline");
        setDetail(error?.message || "Health check failed");
      }
    };

    const refreshQueueCount = () => {
      getOfflineQueueCount().then((count) => {
        if (!cancelled) setPendingCount(count);
      }).catch(() => {});
    };

    check();
    timer = window.setInterval(check, 60000);
    window.addEventListener("offline-queue-changed", refreshQueueCount);
    window.addEventListener("offline-sync-requested", check);
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      window.removeEventListener("offline-queue-changed", refreshQueueCount);
      window.removeEventListener("offline-sync-requested", check);
    };
  }, [syncing]);

  if (state !== "offline" && pendingCount === 0) return null;

  return (
    <div className={`fixed left-3 right-3 bottom-3 z-[80] rounded-2xl border px-4 py-3 shadow-lg md:left-auto md:w-[420px] ${state === "offline" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-blue-200 bg-blue-50 text-blue-900"}`}>
      <div className="text-xs font-black uppercase tracking-[0.18em]">{state === "offline" ? "Backend Offline Mode" : "Offline Sync Agent"}</div>
      <div className="mt-1 text-sm font-semibold">
        {state === "offline"
            ? "Frappe is not reachable. Trips and inspections can be saved locally for automatic sync."
          : syncing
            ? "Syncing locally saved records to Frappe."
            : `${pendingCount} locally saved record(s) waiting to sync.`}
      </div>
      {detail && <div className="mt-1 text-xs opacity-80">{detail}</div>}
    </div>
  );
}
