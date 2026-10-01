import React, { useRef, useState } from 'react';
import { FrappeClient } from '../services/frappe';

interface PaymentStatus {
  configured?: boolean;
  has_subscription?: boolean;
  allowed?: boolean;
  blocked?: boolean;
  warning?: boolean;
  status?: string;
  message?: string;
  amount_due?: number;
  amount_paid?: number;
  monthly_credits?: number;
  credits_used?: number;
  credit_balance?: number;
  balance_status?: string;
  currency?: string;
  issue_date?: string;
  last_date?: string;
  disable_after?: string;
  days_remaining?: number;
  timezone?: string;
  due_date?: string;
  grace_until?: string;
  receipt?: string;
  subscription_plan?: string;
  company?: string;
  company_vehicle_count?: number;
  billing_model?: 'advance' | 'arrears';
  billing_model_label?: string;
  is_subscription_admin?: boolean;
  plan_options?: Array<{ plan: 'monthly' | 'yearly' | 'more'; label: string; amount?: number | null; credits: number; bulk_eligible?: boolean; bulk_min_vehicles?: number; monthly_rate?: number | null; vehicle_count?: number }>;
}

interface PaymentReceipt {
  name: string;
  user?: string;
  company?: string;
  month?: number;
  year?: number;
  amount_due?: number;
  amount_paid?: number;
  currency?: string;
  status?: string;
  receipt?: string;
  receipt_uploaded_on?: string;
  receipt_note?: string;
}

interface PaymentStatusGateProps {
  status: PaymentStatus | null;
  onStatusChange: (status: PaymentStatus) => void;
  blockedOnly?: boolean;
}

export default function PaymentStatusGate({ status, onStatusChange, blockedOnly = false }: PaymentStatusGateProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [receipts, setReceipts] = useState<PaymentReceipt[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminNote, setAdminNote] = useState('');
  const [showReceiptList, setShowReceiptList] = useState(false);

  const loadReceipts = async () => {
    if (!status?.is_subscription_admin) return;
    setShowReceiptList(true);
    setAdminLoading(true);
    setError('');
    try {
      setReceipts(await FrappeClient.listPaymentReceipts('Receipt Uploaded'));
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setAdminLoading(false);
    }
  };

  if (!status) return null;

  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const nextStatus = await FrappeClient.uploadPaymentReceipt(file, note);
      onStatusChange(nextStatus);
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const balanceStatus = status.balance_status || (Number(status.credit_balance || 0) <= 0 ? 'Ended' : Number(status.credit_balance || 0) <= 5 ? 'Low' : 'Active');
  const isActive = !status.blocked && balanceStatus !== 'Ended' && balanceStatus !== 'No Plan';
  const tone = isActive ? 'bg-emerald-50 border-emerald-100 text-emerald-900' : 'bg-red-50 border-red-100 text-red-800';
  const title = status.blocked ? 'Account Suspended' : status.has_subscription ? 'Subscription Wallet' : 'Load Balance';
  const monthlyPlan = status.plan_options?.find((option) => option.plan === 'monthly') || { plan: 'monthly' as const, label: 'Monthly', amount: null, credits: 30 };
  const switchBillingModel = async (model: 'advance' | 'arrears') => {
    setAdminLoading(true);
    setError('');
    try {
      await FrappeClient.setSubscriptionBillingModel(model);
      onStatusChange(await FrappeClient.getPaymentStatus());
      await loadReceipts();
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setAdminLoading(false);
    }
  };

  const approveReceipt = async (receipt: PaymentReceipt) => {
    setAdminLoading(true);
    setError('');
    try {
      await FrappeClient.approvePaymentReceipt(receipt.name, Number(receipt.amount_due || 0), adminNote);
      setAdminNote('');
      await loadReceipts();
      onStatusChange(await FrappeClient.getPaymentStatus());
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setAdminLoading(false);
    }
  };

  const rejectReceipt = async (receipt: PaymentReceipt) => {
    setAdminLoading(true);
    setError('');
    try {
      await FrappeClient.rejectPaymentReceipt(receipt.name, adminNote);
      setAdminNote('');
      await loadReceipts();
      onStatusChange(await FrappeClient.getPaymentStatus());
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setAdminLoading(false);
    }
  };

  const receiptUrl = (receipt?: string) => {
    if (!receipt) return '';
    if (receipt.startsWith('/files/') || receipt.startsWith('/private/files/')) {
      return `/api/file?path=${encodeURIComponent(receipt)}`;
    }
    return receipt;
  };

  return (
    <section className={`m-4 rounded-[2rem] border p-5 shadow-sm ${tone}`}>
      <div className="space-y-2">
        <p className="text-[10px] font-black uppercase tracking-[0.22em] opacity-70">{title}</p>
        <h2 className="text-lg font-black leading-tight">{status.message}</h2>
        <div className="rounded-3xl bg-white/75 p-4 text-xs font-bold">
          <div className="flex items-center justify-between gap-3">
            <span className="opacity-60 uppercase text-[9px] font-black tracking-widest">Balance Status</span>
            <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase text-white ${isActive ? 'bg-emerald-700' : 'bg-red-700'}`}>{balanceStatus}</span>
          </div>
          <p className="mt-1 opacity-70">Account disables after {status.disable_after || status.last_date || '-'} Saudi time.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
          <div className="rounded-2xl bg-white/70 p-3">
            <p className="opacity-60 uppercase text-[9px] font-black">Wallet Credits</p>
            <p>{Number(status.credit_balance ?? 0)} / {Number(status.monthly_credits ?? 30)}</p>
          </div>
          <div className="rounded-2xl bg-white/70 p-3">
            <p className="opacity-60 uppercase text-[9px] font-black">Current Credit Used</p>
            <p>{Number(status.credits_used ?? 0)} credits</p>
          </div>
          <div className="rounded-2xl bg-white/70 p-3">
            <p className="opacity-60 uppercase text-[9px] font-black">Pending Dues</p>
            <p>{status.currency || 'SAR'} {Number(status.amount_due || 0).toFixed(2)}</p>
          </div>
          <div className="rounded-2xl bg-white/70 p-3">
            <p className="opacity-60 uppercase text-[9px] font-black">Issue Date</p>
            <p>{status.issue_date || status.due_date || '-'}</p>
          </div>
          <div className="rounded-2xl bg-white/70 p-3">
            <p className="opacity-60 uppercase text-[9px] font-black">Last Date</p>
            <p>{status.last_date || status.grace_until || '-'}</p>
          </div>
          <div className="rounded-2xl bg-white/70 p-3">
            <p className="opacity-60 uppercase text-[9px] font-black">Saudi Time Zone</p>
            <p>{status.timezone || 'Asia/Riyadh'}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {status.is_subscription_admin && (
          <div className="rounded-3xl border border-slate-200 bg-white/85 p-4 text-slate-900 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-slate-500">Administrator Subscription Control</p>
                <h3 className="mt-1 text-sm font-black">{status.billing_model_label || 'Advance Payment'}</h3>
                <p className="mt-1 text-[11px] font-bold text-slate-500">Only Administrator/System Manager can approve receipts and mark subscriptions as Paid.</p>
              </div>
              <button type="button" onClick={loadReceipts} disabled={adminLoading} className="rounded-2xl bg-slate-100 px-3 py-2 text-[10px] font-black uppercase text-slate-700 disabled:opacity-50">Refresh</button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => switchBillingModel('advance')} disabled={adminLoading || status.billing_model === 'advance'} className="rounded-2xl bg-slate-950 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-45">Advance Payment</button>
              <button type="button" onClick={() => switchBillingModel('arrears')} disabled={adminLoading || status.billing_model === 'arrears'} className="rounded-2xl bg-emerald-700 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-45">After Service</button>
            </div>
            <textarea value={adminNote} onChange={(e) => setAdminNote(e.target.value)} placeholder="Admin approval/rejection note" className="mt-3 w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs font-bold outline-none" rows={2} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={loadReceipts} disabled={adminLoading} className="rounded-2xl bg-blue-700 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-50">List Uploaded Receipts</button>
              <button type="button" onClick={() => setShowReceiptList(false)} disabled={adminLoading || !showReceiptList} className="rounded-2xl bg-slate-100 px-3 py-3 text-[10px] font-black uppercase text-slate-700 disabled:opacity-45">Hide Receipt List</button>
            </div>
            {showReceiptList && (
              <div className="mt-3 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Uploaded receipts waiting for confirmation</p>
                {receipts.length === 0 && <p className="rounded-2xl bg-slate-50 p-3 text-[11px] font-bold text-slate-500">No uploaded receipts waiting for approval.</p>}
                {receipts.map((receipt) => (
                  <div key={receipt.name} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-black text-slate-900">{receipt.name}</p>
                        <p className="text-[10px] font-bold text-slate-500">{receipt.user} · {receipt.company || 'No Company'} · {receipt.month}/{receipt.year}</p>
                        <p className="text-[10px] font-black text-slate-700">{receipt.currency || 'SAR'} {Number(receipt.amount_due || 0).toFixed(2)}</p>
                        {receipt.receipt_note && <p className="mt-1 text-[10px] font-bold text-slate-500">{receipt.receipt_note}</p>}
                      </div>
                      {receipt.receipt && <a href={receiptUrl(receipt.receipt)} target="_blank" rel="noreferrer" className="rounded-xl bg-white px-3 py-2 text-[10px] font-black uppercase text-slate-700">View Receipt</a>}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => approveReceipt(receipt)} disabled={adminLoading} className="rounded-xl bg-emerald-700 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-50">Mark Paid</button>
                      <button type="button" onClick={() => rejectReceipt(receipt)} disabled={adminLoading} className="rounded-xl bg-red-700 px-3 py-3 text-[10px] font-black uppercase text-white disabled:opacity-50">Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="w-full rounded-2xl bg-emerald-700 px-4 py-4 text-left text-white">
          <span className="block text-xs font-black uppercase tracking-widest">{monthlyPlan.label}</span>
          <span className="mt-1 block text-[11px] font-bold opacity-90">{monthlyPlan.credits} credits</span>
          <span className="mt-1 block text-[11px] font-black">Pricing as per agreement</span>
        </div>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Receipt note / transaction reference"
          className="w-full rounded-2xl border border-white/60 bg-white/80 p-3 text-xs font-bold outline-none"
          rows={2}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*,.pdf,application/pdf"
          className="hidden"
          onChange={(e) => upload(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="w-full rounded-2xl bg-slate-950 px-4 py-4 text-xs font-black uppercase tracking-widest text-white disabled:opacity-60"
        >
          {uploading ? 'Uploading Receipt...' : 'Add Payment / Upload Receipt'}
        </button>
        {status.receipt && <p className="text-[10px] font-bold opacity-70">Receipt uploaded. Waiting for admin approval.</p>}
        {error && <p className="text-[10px] font-bold text-red-700">{error}</p>}
      </div>
    </section>
  );
}
