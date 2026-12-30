import React, { useEffect, useState } from 'react';
import { FrappeClient } from '../services/frappe';
import { passwordTexts } from '../services/portalPassword';
import { Language } from '../types';

/** The page behind the WhatsApp link: /reset-password#<key>. */
const ResetPassword: React.FC<{ lang: Language; onLangChange: (lang: Language) => void }> = ({ lang, onLangChange }) => {
  const t = passwordTexts[lang];
  const [key] = useState(() => window.location.hash.slice(1));
  const [state, setState] = useState<'checking' | 'valid' | 'expired' | 'limited' | 'failed' | 'done'>('checking');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    FrappeClient.password('check_link', { key })
      .then((answer) => { setState(answer.status as typeof state); setName(answer.name || ''); })
      .catch(() => setState('failed'));
  }, [key]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== repeat) return setError(t.different);
    setSaving(true);
    setError('');
    try {
      const answer = await FrappeClient.password('set_password', { key, new_password: password });
      if (answer.status === 'done') {
        FrappeClient.clearStoredSession();
        setState('done');
      } else if (answer.status === 'expired') setState('expired');
      else setError(answer.status === 'weak' ? t.weak : t.limited);
    } catch {
      setError(t.failed);
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full surface-muted rounded-2xl py-4 px-4 text-sm font-bold text-[var(--ink)] outline-none focus:ring-4 focus:ring-[var(--amber)]/20';
  return (
    <div className="min-h-screen app-shell flex flex-col items-center justify-center p-6 max-w-md mx-auto relative" dir={lang === 'en' ? 'ltr' : 'rtl'}>
      <div className="absolute top-8 right-8 flex gap-2">
        {(['en', 'ar', 'ur'] as Language[]).map((l) => (
          <button key={l} onClick={() => onLangChange(l)} className={`text-[10px] font-black px-3 py-1.5 rounded-full ${lang === l ? 'brand-action' : 'surface-panel text-[var(--ink-soft)]'}`}>{l.toUpperCase()}</button>
        ))}
      </div>
      <img src="/logo.png" alt="CELTECH Portal" className="w-24 h-24 object-contain mb-8" />
      <form onSubmit={save} className="w-full surface-panel p-8 rounded-[2.5rem] space-y-5">
        <h2 className="text-center text-xl font-black text-[var(--ink)]">{t.setTitle}</h2>
        {state === 'valid' ? (
          <>
            {name && <p className="text-center text-sm font-bold text-[var(--ink-soft)]">{t.hello} {name}</p>}
            <input type={show ? 'text' : 'password'} autoComplete="new-password" required minLength={8} maxLength={128} placeholder={t.newPassword} aria-label={t.newPassword} value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
            <input type={show ? 'text' : 'password'} autoComplete="new-password" required minLength={8} maxLength={128} placeholder={t.repeat} aria-label={t.repeat} value={repeat} onChange={(e) => setRepeat(e.target.value)} className={field} />
            <div className="flex items-start justify-between gap-4 text-xs text-[var(--ink-soft)]">
              <span className="leading-relaxed">{t.rule}</span>
              <button type="button" onClick={() => setShow((v) => !v)} className="font-black">{show ? t.hide : t.show}</button>
            </div>
            {error && <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">{error}</p>}
            <button type="submit" disabled={saving || !password || !repeat} className="w-full ink-action py-5 rounded-2xl font-bold shadow-lg shadow-black/15 disabled:opacity-50">{saving ? t.saving : t.save}</button>
          </>
        ) : (
          <>
            <p role="status" className={`text-center text-sm font-bold leading-relaxed ${state === 'done' ? 'text-green-700' : state === 'checking' ? 'text-[var(--ink-soft)]' : 'text-red-700'}`}>
              {{ checking: t.checking, expired: t.expired, limited: t.limited, failed: t.failed, done: `✓ ${t.done}` }[state]}
            </p>
            {state !== 'checking' && <button type="button" onClick={() => window.location.replace('/')} className="w-full ink-action py-5 rounded-2xl font-bold">{t.back}</button>}
          </>
        )}
      </form>
    </div>
  );
};

export default ResetPassword;
