import { useEffect, useState } from 'react';
import { FrappeClient } from '../services/frappe';

const CATEGORIES = ['Fuel', 'Repair & Maintenance', 'Toll', 'Food', 'Parking', 'Other'];

type ExpenseRow = {
  name: string;
  expense_date: string;
  category: string;
  vehicle?: string;
  supplier?: string;
  reference_no?: string;
  amount: number;
  vat_amount: number;
  status: string;
  document?: string;
};

type Form = {
  category: string;
  expense_date: string;
  supplier: string;
  reference_no: string;
  amount: string;
  vat_amount: string;
  notes: string;
};

const todayKey = () => new Date().toISOString().slice(0, 10);
const money = (v: number) => `SAR ${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Shrinks photos so the upload stays under the proxy's body limit.
function fileToPayload(file: File): Promise<{ mime: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      if (file.type === 'application/pdf') {
        return resolve({ mime: 'application/pdf', data: String(reader.result || '') });
      }
      const img = new Image();
      img.onerror = () => reject(new Error(`Could not read ${file.name}`));
      img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Browser cannot process images'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.85) });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export default function DriverExpensesPage() {
  const [file, setFile] = useState<File | null>(null);
  const [payload, setPayload] = useState<{ mime: string; data: string } | null>(null);
  const [fromScan, setFromScan] = useState(false);
  const [form, setForm] = useState<Form>({ category: CATEGORIES[0], expense_date: todayKey(), supplier: '', reference_no: '', amount: '', vat_amount: '', notes: '' });
  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadRows = async () => {
    try {
      const res: any = await FrappeClient.fetch('tms.api.driver_expense.my_expenses', { limit: 50 }, { method: 'POST' });
      setRows(res?.message?.rows || []);
      if (res?.message?.message) setError(res.message.message);
    } catch (err: any) {
      setError(String(err?.message || err));
    }
  };

  useEffect(() => { loadRows(); }, []);

  const pickFile = async (picked: File | null) => {
    setFile(picked);
    setPayload(null);
    setFromScan(false);
    setMessage('');
    setError('');
    if (!picked) return;
    setBusy(true);
    try {
      const p = await fileToPayload(picked);
      setPayload(p);
      // Read the receipt to pre-fill the form; the driver still checks and saves.
      const res: any = await FrappeClient.fetch('tms.api.driver_expense.scan_expense', { files: [{ name: picked.name, mime: p.mime, data: p.data }] }, { method: 'POST' });
      const r = res?.message?.reading || {};
      setForm((prev) => ({
        ...prev,
        category: CATEGORIES.includes(r.category) ? r.category : prev.category,
        expense_date: r.expense_date || prev.expense_date,
        supplier: r.supplier || prev.supplier,
        reference_no: r.reference_no || prev.reference_no,
        amount: r.amount ? String(r.amount) : prev.amount,
        vat_amount: r.vat_amount ? String(r.vat_amount) : prev.vat_amount,
      }));
      setFromScan(true);
      setMessage('Receipt read. Check the amounts, then save.');
    } catch (err: any) {
      setError(`Could not read the receipt. Enter the details manually. (${String(err?.message || err)})`);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res: any = await FrappeClient.fetch(
        'tms.api.driver_expense.submit_expense',
        {
          payload: {
            ...form,
            amount: Number(form.amount || 0),
            vat_amount: Number(form.vat_amount || 0),
            from_scan: fromScan,
            file: payload || undefined,
          },
        },
        { method: 'POST' }
      );
      setMessage(`Saved: ${res?.message?.expense || ''}`);
      setFile(null);
      setPayload(null);
      setFromScan(false);
      setForm({ category: CATEGORIES[0], expense_date: todayKey(), supplier: '', reference_no: '', amount: '', vat_amount: '', notes: '' });
      await loadRows();
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800';

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-5">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">1. Upload the bill or invoice</p>
        <p className="mt-1 text-xs font-bold text-slate-500">Fuel, repair, toll or any other vehicle expense. The details are read automatically.</p>
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={(e) => pickFile(e.target.files?.[0] || null)} className="mt-3 block w-full text-sm" />
        {file && <p className="mt-2 text-xs font-bold text-slate-500">{file.name}</p>}
      </div>

      <div className="space-y-4 rounded-3xl border border-slate-100 bg-white p-5">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">2. Check and save</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Category</span>
            <select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Date</span><input type="date" className={input} value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></label>
          <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Total amount (SAR)</span><input type="number" min="0" step="0.01" className={input} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
          <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">VAT (SAR)</span><input type="number" min="0" step="0.01" className={input} value={form.vat_amount} onChange={(e) => setForm({ ...form, vat_amount: e.target.value })} /></label>
          <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Supplier</span><input className={input} value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></label>
          <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Invoice / receipt no.</span><input className={input} value={form.reference_no} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} /></label>
        </div>
        <button type="button" onClick={save} disabled={busy || !form.amount || Number(form.amount) <= 0} className="w-full rounded-2xl bg-blue-600 py-4 text-[11px] font-black uppercase tracking-widest text-white disabled:opacity-50">
          {busy ? 'Working…' : 'Save expense'}
        </button>
        {message && <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-black text-emerald-800">{message}</p>}
        {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}
      </div>

      <div className="overflow-x-auto rounded-3xl border border-slate-100 bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-900 text-[10px] font-black uppercase tracking-widest text-white">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Vehicle</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Receipt</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-[11px] font-black uppercase tracking-widest text-slate-300">No expenses yet</td></tr>}
            {rows.map((r, i) => (
              <tr key={r.name} className={i % 2 ? 'bg-slate-50' : 'bg-white'}>
                <td className="px-4 py-3 font-bold">{r.expense_date}</td>
                <td className="px-4 py-3 font-bold">{r.category}</td>
                <td className="px-4 py-3 text-xs font-bold text-slate-500">{r.supplier || '—'}</td>
                <td className="px-4 py-3 text-xs font-bold text-slate-500">{r.vehicle || '—'}</td>
                <td className="px-4 py-3 text-right font-black">{money(r.amount)}</td>
                <td className="px-4 py-3 text-[10px] font-black uppercase text-slate-600">{r.status}</td>
                <td className="px-4 py-3">{r.document ? <a className="text-xs font-black text-blue-700 underline" href={`/api/file?path=${encodeURIComponent(r.document)}`} target="_blank" rel="noreferrer">Open</a> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
