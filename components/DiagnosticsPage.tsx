import React, { useEffect, useState } from "react";

type DiagnosticCheck = {
  id: string;
  label: string;
  status: "online" | "warning" | "offline";
  ok?: boolean;
  message?: string;
  latency_ms?: number;
  details?: any;
};

type DiagnosticPayload = {
  status: "online" | "warning" | "offline";
  checked_at: string;
  target: { host: string; url: string; expected_ip: string };
  checks: DiagnosticCheck[];
};

const statusClass: Record<DiagnosticCheck["status"], string> = {
  online: "bg-emerald-50 text-emerald-700 border-emerald-100",
  warning: "bg-amber-50 text-amber-700 border-amber-100",
  offline: "bg-red-50 text-red-700 border-red-100",
};

export default function DiagnosticsPage() {
  const [payload, setPayload] = useState<DiagnosticPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/diagnostics?t=${Date.now()}`, { cache: "no-store" });
      const data = await response.json();
      setPayload(data);
      if (!response.ok && !data?.checks) setError(data?.error || `HTTP ${response.status}`);
    } catch (err: any) {
      setError(err?.message || "Diagnostics failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const summary = payload?.status || "warning";

  return (
    <div className="p-4 space-y-4">
      <section className="rounded-[2rem] bg-slate-950 p-5 text-white shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-cyan-300">Operations Agent</p>
            <h2 className="mt-2 text-2xl font-black tracking-tight">Live Diagnostics</h2>
            <p className="mt-2 text-xs font-bold text-white/55">SSL, DNS, backend, proxy, and print service checks.</p>
          </div>
          <span className={`rounded-full border px-3 py-1 text-[10px] font-black uppercase ${statusClass[summary]}`}>{summary}</span>
        </div>
        {payload?.target && (
          <div className="mt-4 rounded-2xl bg-white/10 p-3 text-xs font-bold text-white/70">
            <div>Host: {payload.target.host}</div>
            <div>Expected IP: {payload.target.expected_ip}</div>
            <div>Last Check: {payload.checked_at ? new Date(payload.checked_at).toLocaleString() : "-"}</div>
          </div>
        )}
      </section>

      <button onClick={load} disabled={loading} className="w-full rounded-2xl bg-blue-600 py-4 text-[11px] font-black uppercase tracking-[0.18em] text-white disabled:opacity-60">
        {loading ? "Checking..." : "Run Diagnostics Now"}
      </button>

      {error && <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</div>}

      <section className="space-y-3">
        {(payload?.checks || []).map((check) => (
          <article key={check.id} className="rounded-[1.5rem] border border-slate-100 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">{check.label}</h3>
                <p className="mt-1 text-xs font-bold text-slate-500">{check.message || "No details"}</p>
              </div>
              <span className={`rounded-full border px-3 py-1 text-[10px] font-black uppercase ${statusClass[check.status]}`}>{check.status}</span>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-500">
              <span>{check.latency_ms ?? 0} ms</span>
              <span>{check.ok === false ? "Needs attention" : "Connected"}</span>
            </div>
            {check.details && (
              <details className="mt-3">
                <summary className="cursor-pointer text-[11px] font-black uppercase tracking-[0.12em] text-slate-400">Technical Details</summary>
                <pre className="mt-2 max-h-52 overflow-auto rounded-2xl bg-slate-950 p-3 text-[10px] text-slate-100">{JSON.stringify(check.details, null, 2)}</pre>
              </details>
            )}
          </article>
        ))}
      </section>

      {!payload?.checks?.length && !loading && !error && (
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm font-bold text-amber-700">No diagnostic checks returned.</div>
      )}
    </div>
  );
}
