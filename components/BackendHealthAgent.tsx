import React, { useEffect, useState } from "react";

type HealthState = "checking" | "online" | "offline";

export default function BackendHealthAgent() {
  const [state, setState] = useState<HealthState>("checking");
  const [detail, setDetail] = useState("");

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    const check = async () => {
      try {
        const response = await fetch(`/api/health?t=${Date.now()}`, { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (response.ok && payload?.ok) {
          setState("online");
          setDetail(`${payload.latency_ms || 0} ms`);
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

    check();
    timer = window.setInterval(check, 60000);
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, []);

  if (state !== "offline") return null;

  return (
    <div className="fixed left-3 right-3 bottom-3 z-[80] rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 shadow-lg md:left-auto md:w-[420px]">
      <div className="text-xs font-black uppercase tracking-[0.18em]">Backend Offline Mode</div>
      <div className="mt-1 text-sm font-semibold">
        Frappe is not reachable. Existing screen data can still be printed with the local template.
      </div>
      {detail && <div className="mt-1 text-xs opacity-80">{detail}</div>}
    </div>
  );
}
