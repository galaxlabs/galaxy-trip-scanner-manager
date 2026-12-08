import React, { useEffect, useRef, useState } from 'react';
import { FrappeClient } from '../services/frappe';

type BillingModel = 'advance' | 'arrears';
type StatusFilter = 'Receipt Uploaded' | 'Pending' | 'Paid' | 'Rejected' | 'All';

interface SubscriptionRow {
  name: string;
  user?: string;
  staff?: string;
  driver?: string;
  vehicle?: string;
  company?: string;
  month?: number;
  year?: number;
  subscription_plan?: string;
  amount_due?: number;
  amount_paid?: number;
  currency?: string;
  status?: string;
  due_date?: string;
  grace_until?: string;
  receipt?: string;
  receipt_uploaded_on?: string;
  receipt_note?: string;
  receipt_ai_status?: string;
  receipt_ai_match_status?: string;
  receipt_ai_payment_date?: string;
  receipt_ai_payer_name?: string;
  receipt_ai_account_no?: string;
  receipt_ai_bank_name?: string;
  receipt_ai_payment_method?: string;
  receipt_ai_amount?: number;
  receipt_ai_reference?: string;
  receipt_auto_approved?: number;
  approved_by?: string;
  approved_on?: string;
  admin_note?: string;
}

interface AllocationDialogState {
  row: SubscriptionRow;
  mode: 'arrears' | 'advance';
}

const statusOptions: Array<{ value: StatusFilter; label: string }> = [
  { value: 'Receipt Uploaded', label: 'Action Required' },
  { value: 'Pending', label: 'Pending Dues' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'All', label: 'All Records' },
];

function receiptUrl(receipt?: string) {
  if (!receipt) return '';
  if (receipt.startsWith('/files/') || receipt.startsWith('/private/files/')) {
    return `/api/file?path=${encodeURIComponent(receipt)}`;
  }
  return receipt;
}

export default function SubscriptionAdminPage() {
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [billingModel, setBillingModel] = useState<BillingModel>('arrears');
  const [billingLabel, setBillingLabel] = useState('After Service Payment');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Receipt Uploaded');
  const [rows, setRows] = useState<SubscriptionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [error, setError] = useState('');
  const [uploadTarget, setUploadTarget] = useState<SubscriptionRow | null>(null);
  const [allocationDialog, setAllocationDialog] = useState<AllocationDialogState | null>(null);
  const [monthlyAmount, setMonthlyAmount] = useState('100');
  const [monthlyCredits, setMonthlyCredits] = useState('100');

  // Monthly views show only the current month. Pending Dues shows every unpaid month.
  const visibleRows = (() => {
    if (statusFilter === 'Pending') {
      return rows.filter((row) => row.status !== 'Paid');
    }
    const now = new Date();
    return rows.filter((row) => Number(row.month) === now.getMonth() + 1 && Number(row.year) === now.getFullYear());
  })();

  const load = async (filter = statusFilter) => {
    setLoading(true);
    setError('');
    try {
      const [status, subscriptions] = await Promise.all([
        FrappeClient.getPaymentStatus(),
        // Dues need every month, so load all records and split them in the view.
        FrappeClient.listPaymentReceipts(filter === 'Pending' ? 'All' : filter),
      ]);
      setBillingModel(status.billing_model || 'arrears');
      setBillingLabel(status.billing_model_label || 'After Service Payment');
      const monthlyPlan = status.plan_options?.find((option: any) => option.plan === 'monthly');
      const configuredAmount = monthlyPlan?.amount;
      if (configuredAmount != null) setMonthlyAmount(String(configuredAmount));
      if (monthlyPlan?.credits != null) setMonthlyCredits(String(monthlyPlan.credits));
      setRows(subscriptions || []);
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setLoading(false);
    }
  };

  const saveMonthlyAmount = async () => {
    const amount = Number(monthlyAmount);
    const credits = Number(monthlyCredits);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Monthly amount must be greater than zero.');
      return;
    }
    if (!Number.isInteger(credits) || credits <= 0) {
      setError('Monthly credits must be a positive whole number.');
      return;
    }
    setActionLoading('amount');
    setError('');
    try {
      const result = await FrappeClient.setSubscriptionAmount(amount, credits);
      setMonthlyAmount(String(result.amount || amount));
      setMonthlyCredits(String(result.monthly_credits || credits));
      await load();
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setActionLoading(null);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const changeFilter = async (next: StatusFilter) => {
    setStatusFilter(next);
    await load(next);
  };

  const switchBillingModel = async (model: BillingModel) => {
    setActionLoading(`model:${model}`);
    setError('');
    try {
      const result = await FrappeClient.setSubscriptionBillingModel(model);
      setBillingModel(result.billing_model || model);
      setBillingLabel(result.billing_model_label || (model === 'arrears' ? 'After Service Payment' : 'Advance Payment'));
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setActionLoading(null);
    }
  };

  const markPaid = async (row: SubscriptionRow) => {
    if (!row.receipt) {
      setError('Receipt is required before marking payment as paid.');
      return;
    }
    setActionLoading(`paid:${row.name}`);
    setError('');
    try {
      await FrappeClient.approvePaymentReceipt(row.name, Number(row.amount_due || 0), adminNote || 'Payment confirmed by Administrator.');
      setAdminNote('');
      // Remove the confirmed payment from the action list straight away.
      setRows((prev) => prev.filter((item) => item.name !== row.name));
      await load();
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setActionLoading(null);
    }
  };

  const reject = async (row: SubscriptionRow) => {
    if (!row.receipt) {
      setError('Receipt is required before rejecting a payment request.');
      return;
    }
    setActionLoading(`reject:${row.name}`);
    setError('');
    try {
      await FrappeClient.rejectPaymentReceipt(row.name, adminNote || 'Payment receipt rejected by Administrator.');
      setAdminNote('');
      await load();
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setActionLoading(null);
    }
  };

  const runAiRead = async (row: SubscriptionRow) => {
    if (!row.receipt) {
      setError('Receipt is required before running AI read.');
      return;
    }
    setActionLoading(`ai:${row.name}`);
    setError('');
    try {
      await FrappeClient.extractPaymentReceipt(row.name);
      await load();
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setActionLoading(null);
    }
  };

  const startAdminUpload = (row: SubscriptionRow) => {
    setUploadTarget(row);
    setError('');
    uploadInputRef.current?.click();
  };

  const handleAdminUpload = async (file?: File) => {
    if (!file || !uploadTarget) return;
    setActionLoading(`upload:${uploadTarget.name}`);
    setError('');
    try {
      await FrappeClient.adminUploadPaymentReceipt(uploadTarget.name, file, adminNote || 'Receipt uploaded by Administrator.');
      setAdminNote('');
      setUploadTarget(null);
      await changeFilter('Receipt Uploaded');
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setActionLoading(null);
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  };

  const targetMonthLabel = (mode: 'arrears' | 'advance') => {
    const target = targetMonth(mode);
    return target.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const targetMonth = (mode: 'arrears' | 'advance') => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + (mode === 'advance' ? 0 : -1), 1);
  };

  const findExistingTargetPeriod = (row: SubscriptionRow, mode: 'arrears' | 'advance') => {
    const target = targetMonth(mode);
    const targetMonthNo = target.getMonth() + 1;
    const targetYear = target.getFullYear();
    return rows.find((item) =>
      item.name !== row.name &&
      item.user === row.user &&
      Number(item.month) === targetMonthNo &&
      Number(item.year) === targetYear
    );
  };

  const allocatePeriod = async (row: SubscriptionRow, mode: 'arrears' | 'advance') => {
    const existing = findExistingTargetPeriod(row, mode);
    if (existing) {
      setError(`${row.staff || row.user} already has ${targetMonthLabel(mode)} subscription record: ${existing.name}. Use that record instead of creating a duplicate period.`);
      setAllocationDialog(null);
      return;
    }
    setActionLoading(`allocate:${row.name}`);
    setError('');
    try {
      await FrappeClient.allocateSubscriptionPeriod(row.name, mode);
      setAllocationDialog(null);
      await load();
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setActionLoading(null);
    }
  };

  const totals = rows.reduce(
    (acc, row) => {
      acc.due += Number(row.amount_due || 0);
      acc.paid += Number(row.amount_paid || 0);
      return acc;
    },
    { due: 0, paid: 0 }
  );

  return (
    <div className="p-4 space-y-5">
      <section className="rounded-[2rem] bg-slate-950 p-5 text-white shadow-xl">
        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-white/45">Administrator Window</p>
        <h2 className="mt-1 text-2xl font-black tracking-tight">Subscription Handling</h2>
        <p className="mt-2 text-xs font-bold text-white/60">Manage billing mode, uploaded receipts, AI receipt reading, payment confirmation, and history without opening Frappe Desk.</p>
        <div className="mt-4 rounded-3xl bg-white/10 p-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-white/50">Current Model</p>
          <p className="mt-1 text-lg font-black">{billingLabel}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => switchBillingModel('advance')} disabled={actionLoading !== null || billingModel === 'advance'} className="rounded-2xl bg-white px-3 py-3 text-[10px] font-black uppercase text-slate-950 disabled:opacity-45">Advance</button>
            <button type="button" onClick={() => switchBillingModel('arrears')} disabled={actionLoading !== null || billingModel === 'arrears'} className="rounded-2xl bg-emerald-500 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-45">After Service</button>
          </div>
          <div className="mt-3 rounded-2xl bg-white/10 p-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-white/55">Monthly Amount (SAR)</label>
              <label className="text-[9px] font-black uppercase tracking-widest text-white/55">Monthly Credits</label>
              <input type="number" min="1" step="1" value={monthlyAmount} onChange={(event) => setMonthlyAmount(event.target.value)} className="min-w-0 rounded-xl bg-white px-3 py-3 text-sm font-black text-slate-950 outline-none" />
              <input type="number" min="1" step="1" value={monthlyCredits} onChange={(event) => setMonthlyCredits(event.target.value)} className="min-w-0 rounded-xl bg-white px-3 py-3 text-sm font-black text-slate-950 outline-none" />
            </div>
            <button type="button" onClick={saveMonthlyAmount} disabled={actionLoading !== null} className="mt-2 w-full rounded-xl bg-blue-500 px-4 py-3 text-[10px] font-black uppercase text-white disabled:opacity-50">Save Plan Settings</button>
            <p className="mt-2 text-[10px] font-bold text-white/55">Updates future plans and resets all unpaid wallets to the configured credit balance. Due day remains the 1st of each month.</p>
          </div>
        </div>
      </section>

      {allocationDialog && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[2rem] bg-white p-5 shadow-2xl">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-slate-400">Set Payment Period</p>
            <h3 className="mt-1 text-xl font-black text-slate-950">{allocationDialog.mode === 'arrears' ? 'Previous Month Only' : 'Coming Month Only'}</h3>
            <p className="mt-2 text-xs font-bold text-slate-500">
              This action will assign {allocationDialog.row.staff || allocationDialog.row.user} to {targetMonthLabel(allocationDialog.mode)}.
            </p>
            <div className="mt-4 rounded-3xl bg-slate-50 p-4">
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Allowed Calendar Option</p>
              <p className="mt-1 text-lg font-black text-slate-900">{targetMonthLabel(allocationDialog.mode)}</p>
              <p className="mt-1 text-[10px] font-bold text-slate-500">
                {allocationDialog.mode === 'arrears' ? 'Use this for after-service payment for the past month.' : 'Use this for advance payment for the coming month.'}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setAllocationDialog(null)} disabled={actionLoading !== null} className="rounded-2xl bg-slate-100 px-4 py-4 text-[10px] font-black uppercase text-slate-600 disabled:opacity-50">Cancel</button>
              <button type="button" onClick={() => allocatePeriod(allocationDialog.row, allocationDialog.mode)} disabled={actionLoading !== null} className="rounded-2xl bg-blue-700 px-4 py-4 text-[10px] font-black uppercase text-white disabled:opacity-50">Confirm</button>
            </div>
          </div>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-white p-4 shadow-sm border border-slate-100">
          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Records</p>
          <p className="text-2xl font-black text-slate-900">{visibleRows.length}</p>
        </div>
        <div className="rounded-3xl bg-white p-4 shadow-sm border border-slate-100">
          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Due / Paid</p>
          <p className="text-sm font-black text-slate-900">SAR {totals.due.toFixed(0)} / {totals.paid.toFixed(0)}</p>
        </div>
      </section>

      <section className="rounded-[2rem] bg-white p-4 shadow-sm border border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-slate-400">Subscriptions</p>
            <h3 className="text-lg font-black text-slate-900">Pending Action Queue</h3>
            <p className="mt-1 text-[10px] font-bold text-slate-400">Action appears after a receipt is uploaded. Use Pending Dues only to upload a receipt for a driver.</p>
          </div>
          <button type="button" onClick={() => load()} disabled={loading} className="rounded-2xl bg-slate-100 px-3 py-2 text-[10px] font-black uppercase text-slate-600 disabled:opacity-50">Refresh</button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {statusOptions.map((option) => (
            <button key={option.value} type="button" onClick={() => changeFilter(option.value)} className={`rounded-2xl px-2 py-3 text-[9px] font-black uppercase ${statusFilter === option.value ? 'bg-blue-700 text-white' : 'bg-slate-50 text-slate-500'}`}>{option.label}</button>
          ))}
        </div>

        <textarea value={adminNote} onChange={(e) => setAdminNote(e.target.value)} placeholder="Admin note for upload / payment confirmation" rows={2} className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-bold outline-none" />
        <input ref={uploadInputRef} type="file" accept="image/*,.pdf,application/pdf" className="hidden" onChange={(e) => handleAdminUpload(e.target.files?.[0])} />

        {error && <p className="rounded-2xl bg-red-50 p-3 text-xs font-bold text-red-700">{error}</p>}
      </section>

      {loading ? (
        <div className="py-16 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-600/10 border-t-blue-600" />
          <p className="mt-3 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Loading subscriptions</p>
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="rounded-[2rem] bg-slate-50 p-8 text-center text-xs font-bold text-slate-500">
          {statusFilter === 'Receipt Uploaded' ? 'No uploaded receipts waiting for administrator action.' : statusFilter === 'Pending' ? 'No pending dues found for receipt upload.' : 'No subscription records found for this filter.'}
        </div>
      ) : (
        <section className="space-y-3">
          {visibleRows.map((row) => {
            const busy = actionLoading?.endsWith(row.name);
            const canTakePaymentAction = Boolean(row.receipt && row.status === 'Receipt Uploaded');
            const canUploadReceipt = Boolean(!row.receipt && row.status === 'Pending');
            return (
              <article key={row.name} className="rounded-[2rem] border border-slate-100 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 truncate">{row.staff || row.user || row.name}</p>
                    <p className="mt-1 text-[10px] font-bold text-slate-400 truncate">{row.name} · {row.company || 'No Company'}</p>
                    <p className="mt-1 text-[10px] font-bold text-slate-400">Period: {row.month || '-'} / {row.year || '-'}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-[9px] font-black uppercase text-white ${row.status === 'Paid' ? 'bg-emerald-700' : row.status === 'Rejected' ? 'bg-red-700' : row.status === 'Receipt Uploaded' ? 'bg-blue-700' : 'bg-slate-700'}`}>{row.status || 'Pending'}</span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-bold">
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <p className="text-[9px] font-black uppercase text-slate-400">Amount Due</p>
                    <p>SAR {Number(row.amount_due || 0).toFixed(2)}</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <p className="text-[9px] font-black uppercase text-slate-400">Amount Paid</p>
                    <p>SAR {Number(row.amount_paid || 0).toFixed(2)}</p>
                  </div>
                </div>

                {(row.receipt_ai_status || row.receipt_ai_payer_name || row.receipt_ai_account_no || row.receipt_ai_amount || row.receipt_ai_match_status) && (
                  <div className="mt-3 rounded-2xl bg-blue-50 p-3 text-[11px] font-bold text-blue-950">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[9px] font-black uppercase tracking-widest text-blue-500">AI Receipt Read</p>
                      <span className="rounded-full bg-blue-700 px-2 py-1 text-[8px] font-black uppercase text-white">{row.receipt_ai_status || 'Pending'}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <p>Payer: {row.receipt_ai_payer_name || '-'}</p>
                      <p>Date: {row.receipt_ai_payment_date || '-'}</p>
                      <p>Amount: {row.receipt_ai_amount ? `SAR ${Number(row.receipt_ai_amount).toFixed(2)}` : '-'}</p>
                      <p>Method: {row.receipt_ai_payment_method || '-'}</p>
                      <p className="col-span-2">Account: {row.receipt_ai_account_no || '-'}</p>
                      <p className="col-span-2">Bank: {row.receipt_ai_bank_name || '-'}</p>
                      <p className="col-span-2">Ref: {row.receipt_ai_reference || '-'}</p>
                    </div>
                    {row.receipt_ai_match_status && <p className="mt-2 text-blue-700">Validation: {row.receipt_ai_match_status}</p>}
                    {row.receipt_auto_approved ? <p className="mt-2 text-emerald-700">Auto-approved from whitelisted payment account.</p> : null}
                  </div>
                )}

                {(row.receipt_note || row.admin_note) && (
                  <div className="mt-3 rounded-2xl bg-amber-50 p-3 text-[11px] font-bold text-amber-900">
                    {row.receipt_note && <p>Receipt: {row.receipt_note}</p>}
                    {row.admin_note && <p>Admin: {row.admin_note}</p>}
                  </div>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setAllocationDialog({ row, mode: 'arrears' })} disabled={busy} className="rounded-2xl bg-amber-100 px-3 py-3 text-[10px] font-black uppercase text-amber-900 disabled:opacity-45">Set Previous Month</button>
                  <button type="button" onClick={() => setAllocationDialog({ row, mode: 'advance' })} disabled={busy} className="rounded-2xl bg-cyan-100 px-3 py-3 text-[10px] font-black uppercase text-cyan-900 disabled:opacity-45">Set Coming Month</button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {row.receipt ? (
                    <a href={receiptUrl(row.receipt)} target="_blank" rel="noreferrer" className="rounded-2xl bg-slate-100 px-3 py-3 text-center text-[10px] font-black uppercase text-slate-700">Receipt</a>
                  ) : (
                    <span className="rounded-2xl bg-slate-50 px-3 py-3 text-center text-[10px] font-black uppercase text-slate-300">No Receipt</span>
                  )}
                  {canUploadReceipt ? (
                    <button type="button" onClick={() => startAdminUpload(row)} disabled={busy} className="rounded-2xl bg-blue-700 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-45">Upload Receipt</button>
                  ) : (
                    <button type="button" onClick={() => runAiRead(row)} disabled={busy || !canTakePaymentAction} className="rounded-2xl bg-blue-700 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-45">Run AI Read</button>
                  )}
                </div>
                {canTakePaymentAction ? (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => markPaid(row)} disabled={busy} className="rounded-2xl bg-emerald-700 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-45">Confirm & Mark Paid</button>
                    <button type="button" onClick={() => reject(row)} disabled={busy} className="rounded-2xl bg-red-700 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-45">Reject</button>
                  </div>
                ) : (
                  <p className="mt-2 rounded-2xl bg-slate-50 p-3 text-center text-[10px] font-black uppercase text-slate-400">
                    {row.status === 'Paid' ? 'Payment confirmed. User can continue.' : canUploadReceipt ? 'Upload receipt to move this record to action required.' : row.receipt ? 'No action required for this status.' : 'Waiting for receipt upload.'}
                  </p>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
