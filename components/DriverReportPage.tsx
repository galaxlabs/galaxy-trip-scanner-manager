import { useEffect, useState } from 'react';
import { FrappeClient } from '../services/FrappeClient';

type DriverRow = {
  driver: string;
  driver_name: string;
  vehicles: number;
  vehicle_list: string[];
  trips: number;
  invoices: number;
  net_total: number;
  vat_amount: number;
  grand_total: number;
};

type ReportTotals = {
  trips: number;
  invoices: number;
  net_total: number;
  vat_amount: number;
  grand_total: number;
};

const money = (value: number) =>
  `SAR ${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function DriverReportPage() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [rows, setRows] = useState<DriverRow[]>([]);
  const [totals, setTotals] = useState<ReportTotals | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res: any = await FrappeClient.fetch(
        'tms.api.admin_report.driver_summary',
        { from_date: fromDate || undefined, to_date: toDate || undefined },
        { method: 'POST' }
      );
      const data = res?.message || {};
      setRows(data.rows || []);
      setTotals(data.totals || null);
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // Load once on open; the filters apply when the user presses Apply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="space-y-1">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">From</span>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">To</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800" />
        </label>
        <button type="button" onClick={load} disabled={loading} className="col-span-2 self-end rounded-2xl bg-blue-600 py-3 text-[11px] font-black uppercase tracking-widest text-white disabled:opacity-50 md:col-span-2">
          {loading ? 'Loading…' : 'Apply'}
        </button>
      </div>

      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}

      {totals && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Trips" value={String(totals.trips)} />
          <Stat label="Invoices" value={String(totals.invoices)} />
          <Stat label="Net Total" value={money(totals.net_total)} />
          <Stat label="VAT Payable" value={money(totals.vat_amount)} tone="amber" />
          <Stat label="Grand Total" value={money(totals.grand_total)} />
        </div>
      )}

      <div className="overflow-x-auto rounded-3xl border border-slate-100 bg-white">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-slate-900 text-[10px] font-black uppercase tracking-widest text-white">
            <tr>
              <th className="px-4 py-3">Driver</th>
              <th className="px-4 py-3">Vehicles</th>
              <th className="px-4 py-3 text-right">Trips</th>
              <th className="px-4 py-3 text-right">Invoices</th>
              <th className="px-4 py-3 text-right">Net</th>
              <th className="px-4 py-3 text-right">VAT</th>
              <th className="px-4 py-3 text-right">Grand Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && !loading && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-[11px] font-black uppercase tracking-widest text-slate-300">No records for this period</td></tr>
            )}
            {rows.map((row, index) => (
              <tr key={row.driver} className={index % 2 ? 'bg-slate-50' : 'bg-white'}>
                <td className="px-4 py-3 font-black text-slate-900">{row.driver_name || row.driver}</td>
                <td className="px-4 py-3 text-xs font-bold text-slate-500">
                  <span className="font-black text-slate-800">{row.vehicles}</span>
                  {row.vehicle_list.length > 0 && <span className="ms-2">{row.vehicle_list.join(', ')}</span>}
                </td>
                <td className="px-4 py-3 text-right font-bold">{row.trips}</td>
                <td className="px-4 py-3 text-right font-bold">{row.invoices}</td>
                <td className="px-4 py-3 text-right font-bold">{money(row.net_total)}</td>
                <td className="px-4 py-3 text-right font-black text-amber-700">{money(row.vat_amount)}</td>
                <td className="px-4 py-3 text-right font-black">{money(row.grand_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'amber' }) {
  return (
    <div className={`rounded-2xl border px-4 py-3 ${tone === 'amber' ? 'border-amber-200 bg-amber-50' : 'border-slate-100 bg-white'}`}>
      <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{label}</p>
      <p className={`mt-1 text-sm font-black ${tone === 'amber' ? 'text-amber-800' : 'text-slate-900'}`}>{value}</p>
    </div>
  );
}
