export const SAUDI_TIME_ZONE = "Asia/Riyadh";

function partsFor(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SAUDI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value || 0),
    month: Number(parts.find((part) => part.type === "month")?.value || 0),
    day: Number(parts.find((part) => part.type === "day")?.value || 0),
  };
}

export function saudiTodayKey(date = new Date()) {
  const { year, month, day } = partsFor(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function saudiMonthKey(date = new Date()) {
  const { year, month } = partsFor(date);
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function dateToSaudiKey(value?: string) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value).slice(0, 10) : saudiTodayKey(parsed);
}

export function formatSaudiDate(value?: string, locale?: string, options?: Intl.DateTimeFormatOptions) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(locale, { timeZone: SAUDI_TIME_ZONE, ...options });
}

export function formatSaudiDateTime(value?: string, locale?: string, options?: Intl.DateTimeFormatOptions) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(locale, { timeZone: SAUDI_TIME_ZONE, ...options });
}

export function daysBetweenDateKeys(fromKey: string, toKey: string) {
  if (!fromKey || !toKey) return 0;
  const from = new Date(`${fromKey}T00:00:00Z`);
  const to = new Date(`${toKey}T00:00:00Z`);
  return Math.floor((to.getTime() - from.getTime()) / 86400000);
}

export function addDaysToDateKey(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function monthRange(month: string) {
  if (!month) return { fromDate: "", toDate: "" };
  const [yearText, monthText] = month.split("-");
  const year = Number(yearText);
  const monthIndex = Number(monthText) - 1;
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11) return { fromDate: "", toDate: "" };
  return {
    fromDate: new Date(Date.UTC(year, monthIndex, 1)).toISOString().slice(0, 10),
    toDate: new Date(Date.UTC(year, monthIndex + 1, 0)).toISOString().slice(0, 10),
  };
}
