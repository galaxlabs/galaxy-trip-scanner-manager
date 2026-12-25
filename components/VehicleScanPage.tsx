import { useEffect, useState } from 'react';
import { FrappeClient } from '../services/frappe';
import ScanResult from './ScanResult';
import type { ScanResultData } from './ScanResult';
import { clearScanDraft, keepEdits, loadScanDraft, saveScanDraft } from '../services/scanDraft';
import { DOC_LABEL, ModelNote, readAsBase64, VEHICLE_EXTRA, vehicleFields } from './StaffScanPage';
import type { Reading, VehicleOption } from './StaffScanPage';

type DocRow = { document_type: string; document_no: string; issue_date: string | null; expiry_date: string | null };
type ScannedVehicle = Record<string, string>;

const EMPTY = { vehicle: '', plate: '', make: '', model: '', ...Object.fromEntries(VEHICLE_EXTRA.map(([k]) => [k, ''])) } as Record<string, string>;
const plateKey = (v: string) => (v || '').replace(/[^0-9A-Za-z\u0600-\u06FF]/g, '').toUpperCase();

// Admin: save a vehicle once from its papers; later it is picked from the list with all details.
export default function VehicleScanPage() {
  const [draft] = useState(() => loadScanDraft<{ readings: Reading[]; scanned: ScannedVehicle | null; documents: DocRow[]; form: Record<string, string>; auto: Record<string, string> }>('vehicle'));
  const [files, setFiles] = useState<File[]>([]);
  const [readings, setReadings] = useState<Reading[]>(draft?.readings || []);
  const [scanned, setScanned] = useState<ScannedVehicle | null>(draft?.scanned || null);
  const [documents, setDocuments] = useState<DocRow[]>(draft?.documents || []);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [form, setForm] = useState<Record<string, string>>({ ...EMPTY, ...(draft?.form || {}) });
  const [auto, setAuto] = useState<Record<string, string>>(draft?.auto || {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ScanResultData | null>(null);

  const loadVehicles = () =>
    FrappeClient.fetch('tms.api.staff_onboarding.scan_options', {}, { method: 'POST' })
      .then((res: any) => setVehicles(res?.message?.vehicles || []))
      .catch(() => undefined);

  useEffect(() => { loadVehicles(); }, []);

  useEffect(() => {
    if (scanned) saveScanDraft('vehicle', { readings, scanned, documents, form, auto });
  }, [readings, scanned, documents, form, auto]);

  const startOver = () => {
    clearScanDraft('vehicle');
    setReadings([]);
    setScanned(null);
    setDocuments([]);
    setFiles([]);
    setAuto({});
    setError('');
    setForm(EMPTY);
  };

  const scan = async (list: File[], force = false) => {
    if (list.length === 0) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const payload = await Promise.all(list.map(async (file) => {
        const img = await readAsBase64(file);
        return { name: file.name, mime: img.mime, data: img.data };
      }));
      const res: any = await FrappeClient.fetch('tms.api.staff_onboarding.scan_documents', { files: payload, previous: readings, force: force ? 1 : 0 }, { method: 'POST' });
      const data = res?.message || {};
      setReadings(data.files || []);
      const v: ScannedVehicle = data.proposal?.vehicle || {};
      setScanned(v);
      setDocuments(data.proposal?.vehicle_documents || []);
      const known = v.plate ? vehicles.find((x) => plateKey(x.plate) === plateKey(v.plate)) : undefined;
      const filled = { ...form, vehicle: known ? known.name : '', ...vehicleFields(known, v, form) };
      setForm((prev) => keepEdits(prev, filled, auto));
      setAuto(filled);
    } catch (err: any) {
      setError(String(err?.message || err));
    } finally {
      setBusy(false);
    }
  };

  const pick = (list: FileList | null) => {
    const chosen = Array.from(list || []);
    setFiles(chosen);
    if (chosen.length > 0) scan(chosen);
  };

  const choose = (name: string) => {
    const v = vehicles.find((x) => x.name === name);
    setForm(v ? { ...form, vehicle: v.name, ...vehicleFields(v, scanned || undefined, form) } : { ...form, vehicle: '', ...vehicleFields(undefined, scanned || undefined, form) });
  };

  const save = async () => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const res: any = await FrappeClient.fetch('tms.api.staff_onboarding.create_vehicle_from_scan', { payload: { ...form, vehicle_documents: documents } }, { method: 'POST' });
      const done = res?.message || {};
      const rows: [string, string][] = [['Plate', form.plate || done.vehicle], ['Make / model', [form.make, form.model].filter(Boolean).join(' ')], ['Registration no', form.registration_no]];
      await loadVehicles();
      startOver();
      setResult({ kind: 'ok', title: done.vehicle_created ? 'Vehicle created' : 'Vehicle updated', rows, note: done.vehicle_created ? 'It now appears in the vehicle list on Scan New Staff.' : 'It already existed: saved values were kept and empty fields filled.' });
    } catch (err: any) {
      setResult({ kind: 'error', title: 'Not saved', rows: [['Reason', String(err?.message || err)]], note: 'Your scan and the form are kept. Correct the form and press the button again.' });
    } finally {
      setBusy(false);
    }
  };

  const current = vehicles.find((v) => v.name === form.vehicle) as any;
  const locked = (key: string) => !!current && !!current[key];
  const missing = !form.vehicle && (!form.plate.trim() || !form.make.trim() || !form.model.trim());
  const input = 'w-full rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800';
  const fields: [string, string, string][] = [['plate', 'Vehicle plate', 'text'], ['make', 'Make', 'text'], ['model', 'Model', 'text'], ...VEHICLE_EXTRA];

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-5">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">1. Upload vehicle papers</p>
        <p className="mt-1 text-xs font-bold text-slate-500">Registration card (istimara), insurance, operation card. JPG, PNG or WEBP.</p>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} className="mt-3 block w-full text-sm" />
        {(files.length > 0 || readings.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {files.length > 0 && <><span className="text-xs font-bold text-slate-500">{files.length} file{files.length > 1 ? 's' : ''} selected</span>
            <button type="button" disabled={busy} onClick={() => scan(files, readings.length > 0)} className="rounded-2xl bg-blue-600 px-5 py-2 text-xs font-black uppercase tracking-widest text-white disabled:opacity-50">
              {busy ? 'Scanning…' : readings.length > 0 ? 'Rescan' : 'Scan'}
            </button></>}
            <button type="button" disabled={busy} onClick={() => { startOver(); setResult(null); }} className="rounded-2xl border border-slate-200 px-5 py-2 text-xs font-black uppercase tracking-widest text-slate-600 disabled:opacity-50">
              Clear, start new
            </button>
          </div>
        )}
      </div>

      {busy && <p className="text-[11px] font-black uppercase tracking-widest text-blue-600">Working…</p>}
      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}

      {readings.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">What was read</p>
          {readings.map((r, i) => (
            <div key={`${r.file}-${i}`} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white px-4 py-3 text-sm">
              <span className="font-bold text-slate-700">{r.file}</span>
              <span className={`text-[10px] font-black uppercase ${r.error || r.doc_type === 'unknown' ? 'text-red-600' : 'text-emerald-700'}`}>{r.error || DOC_LABEL[r.doc_type || 'unknown']}</span>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-4 rounded-3xl border border-slate-100 bg-white p-5">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">2. Review and save</p>
        <label className="block space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">Vehicle</span>
          <select className={input} value={form.vehicle} onChange={(e) => choose(e.target.value)}>
            <option value="">New vehicle</option>
            {vehicles.map((v) => (
              <option key={v.name} value={v.name}>
                {[v.plate || v.name, [v.make, v.model].filter(Boolean).join(' '), v.assigned_to ? `assigned to ${v.assigned_to}` : 'free'].filter(Boolean).join(' · ')}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {fields.map(([key, label, type]) => (
            <label key={key} className="space-y-1"><span className="text-[10px] font-black uppercase text-slate-400">{label}</span>
              <input type={type} className={input} readOnly={locked(key) || (!!form.vehicle && ['plate', 'make', 'model'].includes(key))} value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              {key === 'model' && <ModelNote scanned={scanned} model={form.model} locked={!!form.vehicle} />}
            </label>
          ))}
        </div>
        {scanned?.owner_name && <p className="text-[10px] font-bold text-slate-400">Registration owner: {scanned.owner_name}</p>}
        {documents.length > 0 && (
          <ul className="space-y-1 rounded-2xl border border-slate-100 p-3 text-xs font-bold text-slate-700">
            {documents.map((d, i) => <li key={`${d.document_type}-${i}`}>{d.document_type}: {d.document_no || '—'} {d.expiry_date ? `· expires ${d.expiry_date}` : ''}</li>)}
          </ul>
        )}
        {missing && (!!scanned || !!(form.plate + form.make + form.model).trim()) && <p className="text-[10px] font-black text-red-600">Plate, make and model are required for a new vehicle</p>}
        <ScanResult result={result} />
        <button type="button" onClick={save} disabled={busy || missing} className="w-full rounded-2xl bg-blue-600 py-4 text-[11px] font-black uppercase tracking-widest text-white disabled:opacity-50">
          {form.vehicle ? 'Update vehicle' : 'Save vehicle'}
        </button>
        <p className="text-[10px] font-bold text-slate-400">Save the papers once. On Scan New Staff the vehicle is then picked from the list with all its details. An existing vehicle keeps its saved values; only empty fields are filled.</p>
      </div>
    </div>
  );
}
