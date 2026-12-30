import React, { useEffect, useState } from 'react';
import { FrappeClient } from '../services/frappe';
import { cleanMobile, mobileState, passwordTexts } from '../services/portalPassword';
import { Language } from '../types';

type Result = 'typing' | 'checking' | 'match' | 'no_match' | 'wrong' | 'limited' | 'failed';

/** The mobile number of the staff record; its border turns green when it is ours and red when it is not. */
const ForgotPassword: React.FC<{ lang: Language; onBack: () => void }> = ({ lang, onBack }) => {
  const t = passwordTexts[lang];
  const [mobile, setMobile] = useState('');
  const [result, setResult] = useState<Result>('typing');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const state = mobileState(mobile);
    if (state !== 'complete') {
      setResult(state);
      return;
    }
    let old = false; // an answer for a number that was changed meanwhile is ignored
    setResult('checking');
    const timer = window.setTimeout(() => {
      FrappeClient.password('check_mobile', { mobile: cleanMobile(mobile) })
        .then((answer) => { if (!old) setResult(answer.status as Result); })
        .catch(() => { if (!old) setResult('failed'); });
    }, 400);
    return () => { old = true; window.clearTimeout(timer); };
  }, [mobile]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (result !== 'match' || sending) return;
    setSending(true);
    try {
      const answer = await FrappeClient.password('send_link', { mobile: cleanMobile(mobile), lang });
      if (answer.status === 'sent') setSent(true);
      else setResult(answer.status as Result);
    } catch {
      setResult('failed');
    } finally {
      setSending(false);
    }
  };

  const bad = result === 'no_match' || result === 'wrong' || result === 'limited' || result === 'failed';
  const border = result === 'match' ? 'border-green-500' : bad ? 'border-red-500' : 'border-transparent';
  const note = { typing: t.how, checking: t.checking, match: `✓ ${t.match}`, no_match: t.noMatch, wrong: t.noCode, limited: t.limited, failed: t.failed }[result];

  return (
    <form onSubmit={send} className="surface-panel p-8 rounded-[2.5rem] space-y-6">
      <div className="text-center space-y-2">
        <h3 className="text-xl font-black text-[var(--ink)]">{t.title}</h3>
        {!sent && <p className="text-sm text-[var(--ink-soft)] leading-relaxed">{t.intro}</p>}
      </div>
      {sent ? (
        <p role="status" className="rounded-2xl border border-green-200 bg-green-50 p-5 text-sm font-bold text-green-800 leading-relaxed">✓ {t.sent}</p>
      ) : (
        <>
          <div>
            <input
              type="tel" inputMode="numeric" autoComplete="tel-national" dir="ltr" autoFocus maxLength={16}
              placeholder="05XXXXXXXX" aria-label={t.intro} aria-invalid={bad} aria-describedby="mobile-note"
              value={mobile} onChange={(e) => setMobile(cleanMobile(e.target.value))}
              className={`w-full surface-muted rounded-2xl border-2 ${border} py-4 px-4 text-center text-lg font-bold tracking-widest text-[var(--ink)] outline-none transition-colors`}
            />
            <p id="mobile-note" aria-live="polite" className={`mt-2 text-center text-xs font-bold ${result === 'match' ? 'text-green-700' : bad ? 'text-red-600' : 'text-[var(--ink-soft)]'}`}>{note}</p>
          </div>
          <button type="submit" disabled={result !== 'match' || sending} className="w-full ink-action py-5 rounded-2xl font-bold shadow-lg shadow-black/15 disabled:opacity-50">
            {sending ? t.sending : t.send}
          </button>
        </>
      )}
      <button type="button" onClick={onBack} className="w-full text-sm font-bold text-[var(--ink-soft)] underline underline-offset-4">{t.back}</button>
    </form>
  );
};

export default ForgotPassword;
