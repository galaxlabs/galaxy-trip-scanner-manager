import React, { useMemo, useState } from 'react';
import { Language } from '../types';

interface FeedbackPageProps {
  lang: Language;
  user?: any;
}

const WHATSAPP_NUMBER = '923003764818';

// Name, mobile, user type and page are filled from the logged-in account.
// The person only writes the suggestion.
function userTypeFor(user: any): string {
  const roles: string[] = Array.isArray(user?.roles) ? user.roles : [];
  if (roles.includes('Administrator') || roles.includes('System Manager')) return 'Admin';
  if (roles.includes('Driver') || user?.staff) return 'Driver / Captain';
  return 'Company Staff';
}

const FeedbackPage: React.FC<FeedbackPageProps> = ({ lang, user }) => {
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const fontClass = lang === 'ar' ? 'font-ar' : lang === 'ur' ? 'font-ur' : '';
  const name = user?.full_name || user?.username || user?.user || '';
  const mobile = user?.mobile_no || '';
  const userType = userTypeFor(user);

  const whatsappUrl = useMemo(() => {
    const text = [
      'TMS KSA Suggestion',
      '',
      `Name: ${name}`,
      `Mobile: ${mobile}`,
      `User Type: ${userType}`,
      `Login: ${user?.user || ''}`,
      `App Page: ${window.location.href}`,
      '',
      'Suggestion:',
      message.trim(),
    ].join('\n');
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  }, [message, name, mobile, userType, user]);

  return (
    <div className={`p-4 space-y-5 ${fontClass}`}>
      <section className="surface-panel rounded-[2.25rem] p-5 overflow-hidden relative">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-[var(--cyan)]/15 via-transparent to-[var(--amber)]/20" />
        <div className="relative space-y-3">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-[var(--cyan)]">Suggestions</p>
          <h2 className="text-2xl font-black tracking-tight text-[var(--ink)]">Give a suggestion</h2>
          <p className="text-sm text-[var(--ink-soft)]/75 leading-6">
            Write what should change or be added. Your name and details are filled in automatically.
          </p>
        </div>
      </section>

      <section className="surface-panel rounded-[2.25rem] p-5 space-y-4">
        <div className="rounded-[1.75rem] border border-[var(--line)] bg-white/60 p-4 text-sm text-[var(--ink)] space-y-1">
          <p><span className="font-black">Name:</span> {name || '—'}</p>
          <p><span className="font-black">Mobile:</span> {mobile || '—'}</p>
          <p><span className="font-black">Type:</span> {userType}</p>
        </div>

        <label className="space-y-2 block">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--ink-soft)]/65">Your suggestion</span>
          <textarea
            value={message}
            onChange={(e) => { setMessage(e.target.value); setSent(false); }}
            rows={6}
            placeholder="Write your suggestion here"
            className="w-full rounded-[1.75rem] border border-[var(--line)] bg-[var(--paper-soft)] px-4 py-3 text-sm text-[var(--ink)] outline-none resize-none"
          />
        </label>

        <a
          href={message.trim() ? whatsappUrl : undefined}
          target="_blank"
          rel="noreferrer"
          onClick={() => setSent(true)}
          aria-disabled={!message.trim()}
          className={`block w-full brand-action rounded-[1.75rem] px-5 py-4 text-center text-[11px] font-black uppercase tracking-[0.24em] ${!message.trim() ? 'opacity-40 pointer-events-none' : ''}`}
        >
          Send suggestion
        </a>
        {sent && <p className="text-xs font-bold text-emerald-700">Opened WhatsApp with your suggestion.</p>}
      </section>
    </div>
  );
};

export default FeedbackPage;
