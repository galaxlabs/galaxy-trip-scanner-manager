import { useEffect, useState } from 'react';
import { FrappeClient } from '../services/frappe';
import ScanResult from './ScanResult';
import type { ScanResultData } from './ScanResult';
import { clearScanDraft, keepEdits, loadScanDraft, saveScanDraft } from '../services/scanDraft';

export type Reading = { file: string; doc_type?: string; error?: string; [key: string]: any };
export type VehicleOption = { name: string; plate: string; make: string; model: string; registration_no: string; chassis_no: string; color: string; insurance_company: string; policy_no: string; insurance_start: string; insurance_end: string; assigned_to: string };
type DocRow = { document_type: string; document_no: string; issue_date: string | null; expiry_date: string | null };
type Proposal = {
  staff: { full_name: string; nationality: string; date_of_birth: string; iqama_no: string; company?: string; employer_name?: string; company_source?: string };
  staff_documents: DocRow[];
  vehicle: { plate: string; make: string; model: string; owner_name: string; registration_no?: string; chassis_no?: string; color?: string; insurance_company?: string; policy_no?: string; insurance_start?: string; insurance_end?: string; body_type?: string; model_year?: string; model_suggested?: string };
  warnings?: string[];
  vehicle_documents: DocRow[];
};

export const VEHICLE_EXTRA: [string, string, string][] = [
  ['registration_no', 'Registration (serial) no', 'text'],
  ['chassis_no', 'Chassis no', 'text'],
  ['color', 'Colour', 'text'],
  ['insurance_company', 'Insurance company', 'text'],
  ['policy_no', 'Insurance policy no', 'text'],
  ['insurance_start', 'Insurance start', 'date'],
  ['insurance_end', 'Insurance end', 'date'],
];
const VEHICLE_KEYS = ['plate', 'make', 'model', ...VEHICLE_EXTRA.map(([k]) => k)];

// Existing vehicle: its saved values, with scanned values filling its blanks. New vehicle: scanned values.
export function vehicleFields(known: Record<string, any> | undefined, scanned: Record<string, any> | undefined, prev: Record<string, any>) {
  const out: Record<string, string> = {};
  for (const k of VEHICLE_KEYS) out[k] = (known && known[k]) || (scanned && scanned[k]) || (known ? '' : prev[k] || '');
  return out;
}

// What the registration card says about the vehicle, and a reminder to check a suggested model.
export function ModelNote({ scanned, model, locked }: { scanned?: Record<string, any> | null; model: string; locked: boolean }) {
  if (!scanned) return null;
  const card = [scanned.body_type, scanned.model_year && `year ${scanned.model_year}`].filter(Boolean).join(' · ');
  const suggested = !locked && !!scanned.model_suggested && model === scanned.model_suggested;
  return (
    <>
      {card && <span className="block text-[10px] font-bold text-slate-400">On the card: {card}</span>}
      {suggested && <span className="block text-[10px] font-black text-amber-600">Model is not printed on the card. "{model}" is the usual one for {scanned.make}; check it.</span>}
    </>
  );
}

export const DOC_LABEL: Record<string, string> = {
  iqama: 'Iqama',
  driving_license: 'Driving licence',
  vehicle_registration: 'Vehicle registration',
  vehicle_insurance: 'Vehicle insurance',
  operation_card: 'Operation card',
  unknown: 'Not recognised',
};

// Shrinks photos before upload so each request stays under the proxy's body limit.
export function readAsBase64(file: File): Promise<{ mime: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(`Could not read ${file.name}`));
      img.onload = () => {
        const max = 1600;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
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

const EMPTY_FORM = { full_name: '', mobile_no: '', email: '', company_name: '', nationality: '', date_of_birth: '', vehicle: '', plate: '', make: '', model: '', registration_no: '', chassis_no: '', color: '', insurance_company: '', policy_no: '', insurance_start: '', insurance_end: '' };
type StaffDraft = { readings: Reading[]; proposal: Proposal | null; form: typeof EMPTY_FORM; auto: Record<string, string> };

export default function StaffScanPage() {
  const [draft] = useState(() => loadScanDraft<StaffDraft>('staff'));
  const [readings, setReadings] = useState<Reading[]>(draft?.readings || []);
  const [proposal, setProposal] = useState<Proposal | null>(draft?.proposal || null);
  const [form, setForm] = useState({ ...EMPTY_FORM, ...(draft?.form || {}) });
  const [auto, setAuto] = useState<Record<string, string>>(draft?.auto || {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ScanResultData | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [companies, setCompanies] = useState<string[]>([]);

  useEffect(() => {
    FrappeClient.fetch('tms.api.staff_onboarding.scan_options', {}, { method: 'POST' })
      .then((res: any) => {
        const data = res?.message || {};
        setVehicles(data.vehicles || []);
        const list: string[] = data.companies || [];
        setCompanies(list);
        if (list.length === 1) setForm((prev) => ({ ...prev, company_name: prev.company_name || list[0] }));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (proposal) saveScanDraft('staff', { readings, proposal, form, auto });
  }, [readings, proposal, form, auto]);

  const startOver = () => {
    clearScanDraft('staff');
    setReadings([]);
    setProposal(null);
    setFiles([]);
    setAuto({});
    setError('');
    setForm({ ...EMPTY_FORM, company_name: companies.length === 1 ? companies[0] : '' });
  };

  const pick = (list: FileList | null) => {
    const chosen = Array.from(list || []);
    setFiles(chosen);
    if (chosen.length > 0) scan(chosen);
  };

  const scan = async (files: File[], force = false) => {
    if (files.length === 0) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const payload = await Promise.all(
        files.map(async (file) => {
          const img = await readAsBase64(file);
          return { name: file.name, mime: img.mime, data: img.data };
        })
      );
      const res: any = await FrappeClient.fetch('tms.api.staff_onboarding.scan_documents', { files: payload, previous: readings, force: force ? 1 : 0 }, { method: 'POST' });
      const data = res?.message || {};
      setReadings(data.files || []);
      const p: Proposal = data.proposal;
      setProposal(p);
      const plateKey = (v: string) => (v || '').replace(/[^0-9A-Za-z\u0600-\u06FF]/g, '').toUpperCase();
      const known = p.vehicle.plate ? vehicles.find((v) => plateKey(v.plate) === plateKey(p.vehicle.plate)) : undefined;
      const filled = {
        ...form,
        company_name: p.staff.company || form.company_name,
        vehicle: known ? known.name : form.vehicle,
        full_name: p.staff.full_name || form.full_name,
        nationality: p.staff.nationality || form.nationality,
        date_of_birth: p.staff.date_of_birth || form.date_of_birth,
        ...vehicleFields(known, p.vehicle, form),
      };
      setForm((prev) => keepEdits(prev, filled, auto));
      setAuto(filled);
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (!proposal) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const payload = {
        ...form,
        staff_documents: proposal.staff_documents,
        vehicle_documents: proposal.vehicle_documents,
        accept_exists: 1,
      };
      const res: any = await FrappeClient.fetch('tms.api.staff_onboarding.create_staff_from_scan', { payload }, { method: 'POST' });
      const done = res?.message || {};
      const rows: [string, string][] = [['Name', done.full_name || done.staff], ['Mobile', done.mobile_no], ['Company', done.company]];
      if (done.already_exists) {
        setResult({
          kind: 'exists',
          title: 'This staff member already exists',
          rows: [...rows, ['Vehicle', done.vehicle], ['Created', done.created_on]],
          note: `Found by ${done.matched_by}. Nothing was added or changed. Press "Clear, start new" for the next person.`,
        });
        return;
      }
      startOver();
      setResult({ kind: 'ok', title: 'Staff created', rows: [...rows, [done.vehicle_created ? 'New vehicle' : 'Vehicle', done.vehicle]], note: 'Saved. The form is empty and ready for the next person.' });
    } catch (err: any) {
      setResult({ kind: 'error', title: 'Not saved', rows: [['Reason', String(err?.message || err)]], note: 'Your scan and the form are kept. Correct the form and press the button again.' });
    } finally {
      setBusy(false);
    }
  };

  const missingVehicle = !form.vehicle && !!form.plate.trim() && (!form.make.trim() || !form.model.trim());
  const input = 'w-full rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800';

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-5">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">1. Upload documents</p>
        <p className="mt-1 text-xs font-bold text-slate-500">Iqama, driving licence, vehicle registration, insurance, operation card. JPG, PNG or WEBP.</p>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} className="mt-3 block w-full text-sm" />
        {(files.length > 0 || readings.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {files.length > 0 && <><span className="text-xs font-bold text-slate-500">{files.length} file{files.length > 1 ? 's' : ''} selected</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => scan(files, readings.length > 0)}
              className="rounded-2xl bg-blue-600 px-5 py-2 text-xs font-black uppercase tracking-widest text-white disabled:opacity-50"
            >
              {busy ? 'Scanning…' : readings.length > 0 ? 'Rescan' : 'Scan'}
            </button></>}
            <button type="button" disabled={busy} onClick={() => { startOver(); setResult(null); }} className="rounded-2xl border border-slate-200 px-5 py-2 text-xs font-black uppercase tracking-widest text-slate-600 disabled:opacity-50">
              Clear, start new
            </button>
            {readings.length > 0 && <span className="text-[10px] font-bold text-slate-400">Saved on this device. You can add the other papers one by one, or refresh the page.</span>}
          </div>
        )}
      </div>

      {busy && <p className="text-[11px] font-black uppercase tracking-widest text-blue-600">Reading documents…</p>}
      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}

      {readings.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">What was read</p>
          {readings.map((r, i) => (
            <div key={`${r.file}-${i}`} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white px-4 py-3 text-sm">
              <span className="font-bold text-slate-700">{r.file}</span>
              <span className={`text-[10px] font-black uppercase ${r.error || r.doc_type === 'unknown' ? 'text-red-600' : 'text-emerald-700'}`}>
                {r.error || DOC_LABEL[r.doc_type || 'unknown']}
              </span>
            </div>
          ))}
        </div>
      )}

      {proposal && (
        <div className="space-y-4 rounded-3xl border border-slate-100 bg-white p-5">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">2. Review and create</p>
          {proposal.staff.iqama_no && <p className="text-xs font-bold text-slate-600">ID number: {proposal.staff.iqama_no}</p>}
          {(proposal.warnings || []).map((w) => <p key={w} className="rounded-2xl bg-amber-50 px-4 py-3 text-xs font-black text-amber-800">{w}</p>)}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Full name</span><input className={input} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Mobile (+966…)</span><input className={input} value={form.mobile_no} onChange={(e) => setForm({ ...form, mobile_no: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Email (for login)</span><input className={input} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Company</span>{companies.length > 0 ? (
              <select className={input} value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })}>
                <option value="">Select company</option>
                {companies.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            ) : (
              <input className={input} value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
            )}{proposal.staff.employer_name && <span className="block text-[10px] font-bold text-slate-400">Iqama employer: {proposal.staff.employer_name}{!proposal.staff.company ? ' (no matching company, pick one)' : proposal.staff.company_source !== 'iqama' ? ' (not this company: it was taken from the vehicle papers, check it)' : ''}</span>}</label>
            <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Nationality</span><input className={input} value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Date of birth</span><input type="date" className={input} value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /></label>
            <label className="space-y-1 md:col-span-2"><span className="text-[10px] font-black uppercase text-slate-400">Vehicle</span>
              <select className={input} value={form.vehicle} onChange={(e) => {
                const v = vehicles.find((x) => x.name === e.target.value);
                setForm(v ? { ...form, vehicle: v.name, ...vehicleFields(v, proposal?.vehicle, form) } : { ...form, vehicle: '', ...vehicleFields(undefined, proposal?.vehicle, form) });
              }}>
                <option value="">New vehicle from the scan (plate below)</option>
                {vehicles.map((v) => (
                  <option key={v.name} value={v.name}>
                    {[v.plate || v.name, [v.make, v.model].filter(Boolean).join(' '), v.assigned_to ? `assigned to ${v.assigned_to}` : 'free'].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Vehicle plate</span><input className={input} readOnly={!!form.vehicle} value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value })} /></label>
            <label className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Make / model</span><div className="flex gap-2"><input className={input} readOnly={!!form.vehicle} value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} /><input className={input} readOnly={!!form.vehicle} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></div>{missingVehicle && <span className="block text-[10px] font-black text-red-600">Make and model are required for a new vehicle</span>}<ModelNote scanned={proposal.vehicle} model={form.model} locked={!!form.vehicle} /></label>
            {VEHICLE_EXTRA.map(([key, label, type]) => (
              <label key={key} className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">{label}</span>
                <input type={type} className={input} readOnly={!!form.vehicle && !!(vehicles.find((v) => v.name === form.vehicle) as any)?.[key]} value={(form as any)[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </label>
            ))}
            {proposal.vehicle.owner_name && <p className="md:col-span-2 text-[10px] font-bold text-slate-400">Registration owner: {proposal.vehicle.owner_name}</p>}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <DocList title="Staff documents" rows={proposal.staff_documents} />
            <DocList title="Vehicle documents" rows={proposal.vehicle_documents} />
          </div>

          <button type="button" onClick={create} disabled={busy || !form.full_name || !form.mobile_no || !form.company_name || missingVehicle} className="w-full rounded-2xl bg-blue-600 py-4 text-[11px] font-black uppercase tracking-widest text-white disabled:opacity-50">
            {busy ? 'Please wait…' : 'Create staff and vehicle'}
          </button>
          <p className="text-[10px] font-bold text-slate-400">Mobile, company and full name are required. One button creates the staff and the vehicle together and links them. Pick an existing vehicle (its blank fields are filled from the scan), or leave it on New to create one from the registration card. An existing plate is reused, not duplicated.</p>
        </div>
      )}

      <ScanResult result={result} />
    </div>
  );
}

function DocList({ title, rows }: { title: string; rows: DocRow[] }) {
  return (
    <div className="rounded-2xl border border-slate-100 p-3">
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{title}</p>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs font-bold text-slate-300">None read</p>
      ) : (
        <ul className="mt-2 space-y-1 text-xs font-bold text-slate-700">
          {rows.map((row, i) => (
            <li key={`${row.document_type}-${i}`}>{row.document_type}: {row.document_no || '—'} {row.expiry_date ? `· expires ${row.expiry_date}` : ''}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
