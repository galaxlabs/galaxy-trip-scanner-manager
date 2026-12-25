import { useEffect, useRef } from 'react';

export type ScanResultData = { kind: 'ok' | 'exists' | 'error'; title: string; rows?: [string, string][]; note?: string };

// Big result card shown right at the save button; the page scrolls to it so it is never missed.
export default function ScanResult({ result }: { result: ScanResultData | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!result) return;
    // Wait for the form to settle (it empties after a save), then jump: a smooth scroll can stop halfway.
    const timer = setTimeout(() => ref.current?.scrollIntoView({ block: 'center' }), 60);
    return () => clearTimeout(timer);
  }, [result]);
  if (!result) return null;
  const tone = result.kind === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : result.kind === 'exists' ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-red-300 bg-red-50 text-red-800';
  return (
    <div ref={ref} role={result.kind === 'error' ? 'alert' : 'status'} className={`rounded-3xl border-2 p-5 ${tone}`}>
      <p className="text-lg font-black">{result.kind === 'ok' ? '✓ ' : ''}{result.title}</p>
      {(result.rows || []).filter(([, value]) => value).map(([label, value]) => (
        <p key={label} className="mt-1 text-sm font-bold"><span className="opacity-60">{label}:</span> {value}</p>
      ))}
      {result.note && <p className="mt-2 text-xs font-bold">{result.note}</p>}
    </div>
  );
}
