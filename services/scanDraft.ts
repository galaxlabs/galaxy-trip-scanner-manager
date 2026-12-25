// Keeps a half-finished scan form on this device, so a refresh or an error never means scanning again.
const PREFIX = 'scan_draft_';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function loadScanDraft<T>(name: string): T | null {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFIX + name) || 'null');
    if (raw && Date.now() - raw.savedAt < MAX_AGE_MS) return raw.data as T;
    localStorage.removeItem(PREFIX + name);
  } catch { /* unreadable draft: start clean */ }
  return null;
}

export function saveScanDraft(name: string, data: unknown) {
  try { localStorage.setItem(PREFIX + name, JSON.stringify({ savedAt: Date.now(), data })); } catch { /* storage full or blocked */ }
}

export function clearScanDraft(name: string) {
  try { localStorage.removeItem(PREFIX + name); } catch { /* storage blocked */ }
}

export function clearAllScanDrafts() {
  clearScanDraft('staff');
  clearScanDraft('vehicle');
}

// New scan values fill the form, but anything the user typed over the last scan stays.
export function keepEdits<T extends Record<string, any>>(prev: T, next: T, auto: Record<string, any>): T {
  const out: Record<string, any> = { ...next };
  for (const k of Object.keys(next)) if (prev[k] && prev[k] !== (auto[k] || '')) out[k] = prev[k];
  return out as T;
}
