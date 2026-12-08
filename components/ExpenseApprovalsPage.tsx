import { useEffect, useState } from 'react';
import { FrappeClient } from '../services/FrappeClient';

type Expense = {
  name: string;
  driver: string;
  driver_name: string;
  vehicle?: string;
  expense_date: string;
  category: string;
  supplier?: string;
  reference_no?: string;
  amount: number;
  vat_amount: number;
  status: string;
  document?: string;
  notes?: string;
};

type Totals = { count: number; amount: number; vat: number };

const FILTERS = ['Submitted', 'Approved', 'Rejected', 'All'] as const;
const money = (v: number) => `SAR ${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ExpenseApprovalsPage() {
  const [status, setStatus] = useState<(typeof FILTERS)[number]>('Submitted');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [rows, setRows] = useState<Expense[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = async (nextStatus = status) => {
    setError('');
    try {
      const res: any = await FrappeClient.fetch(
        'tms.api.expense_admin.list_expenses',
        { status: nextStatus, from_date: fromDate || undefined, to_date: toDate || undefined, limit: 300 },
        { method: 'POST' }
      );
      setRows(res?.message?.rows || []);
      setTotals(res?.message?.totals || null);
    } catch (err: any) {
      setError(String(err?.message || err));
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const decide = async (row: Expense, next: 'Approved' | 'Rejected') => {
    setBusy(row.name);
    setError('');
    try {
      await FrappeClient.fetch('tms.api.expense_admin.set_expense_status', { name: row.name, status: next }, { method: 'POST' });
      // Remove it from the current list straight away when it no longer matches the filter.
      setRows((prev) => (status === 'All' ? prev.map((r) => (r.name === row.name ? { ...r, status: next } : r)) : prev.filter((r) => r.name !== row.name)));
      setTotals((t) => (t ? { ...t, count: Math.max(0, t.count - (status === 'All' ? 0 : 1)) } : t));
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setBusy(null);
    }
  };

  const input = 'w-full rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f} type="button" onClick={() => { setStatus(f); load(f); }} className={`rounded-2xl px-4 py-3 text-[10px] font-black uppercase tracking-widest ${status === f ? 'bg-blue-600 text-white' : 'bg-slate-50 text-slate-500'}`}>
            {f === 'Submitted' ? 'Waiting' : f}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="space-y-1"><span className="text-[10px] font-black uppercase tracking-widest text-slate-400">From</span><input type="date" className={input} value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label>
        <label className="space-y-1"><span className="text-[10px] font-black uppercase tracking-widest text-slate-400">To</span><input type="date" className={input} value={toDate} onChange={(e) => setToDate(e.target.value)} /></label>
        <button type="button" onClick={() => load()} className="col-span-2 self-end rounded-2xl bg-slate-900 py-3 text-[11px] font-black uppercase tracking-widest text-white md:col-span-2">Apply</button>
      </div>

      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}

      {totals && (
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-slate-100 bg-white px-4 py-3"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Expenses</p><p className="mt-1 text-sm font-black">{totals.count}</p></div>
          <div className="rounded-2xl border border-slate-100 bg-white px-4 py-3"><p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Total</p><p className="mt-1 text-sm font-black">{money(totals.amount)}</p></div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3"><p className="text-[9px] font-black uppercase tracking-widest text-amber-700">VAT</p><p className="mt-1 text-sm font-black text-amber-800">{money(totals.vat)}</p></div>
        </div>
      )}

      <div className="overflow-x-auto rounded-3xl border border-slate-100 bg-white">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="bg-slate-900 text-[10px] font-black uppercase tracking-widest text-white">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Driver</th>
              <th className="px-4 py-3">Vehicle</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Supplier / Invoice</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3 text-right">VAT</th>
              <th className="px-4 py-3">Receipt</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-[11px] font-black uppercase tracking-widest text-slate-300">Nothing to show</td></tr>}
            {rows.map((r, i) => (
              <tr key={r.name} className={i % 2 ? 'bg-slate-50' : 'bg-white'}>
                <td className="px-4 py-3 font-bold">{r.expense_date}</td>
                <td className="px-4 py-3 font-black text-slate-900">{r.driver_name || r.driver}</td>
                <td className="px-4 py-3 text-xs font-bold text-slate-500">{r.vehicle || '—'}</td>
                <td className="px-4 py-3 font-bold">{r.category}</td>
                <td className="px-4 py-3 text-xs font-bold text-slate-500">{r.supplier || '—'}{r.reference_no ? ` · ${r.reference_no}` : ''}</td>
                <td className="px-4 py-3 text-right font-black">{money(r.amount)}</td>
                <td className="px-4 py-3 text-right font-bold text-amber-700">{money(r.vat_amount)}</td>
                <td className="px-4 py-3">{r.document ? <a className="text-xs font-black text-blue-700 underline" href={`/api/file?path=${encodeURIComponent(r.document)}`} target="_blank" rel="noreferrer">Open</a> : '—'}</td>
                <td className="px-4 py-3">
                  {r.status === 'Submitted' ? (
                    <div className="flex gap-2">
                      <button type="button" disabled={busy === r.name} onClick={() => decide(r, 'Approved')} className="rounded-xl bg-emerald-700 px-3 py-2 text-[10px] font-black uppercase text-white disabled:opacity-50">Approve</button>
                      <button type="button" disabled={busy === r.name} onClick={() => decide(r, 'Rejected')} className="rounded-xl bg-red-700 px-3 py-2 text-[10px] font-black uppercase text-white disabled:opacity-50">Reject</button>
                    </div>
                  ) : (
                    <span className={`text-[10px] font-black uppercase ${r.status === 'Approved' ? 'text-emerald-700' : 'text-red-700'}`}>{r.status}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
