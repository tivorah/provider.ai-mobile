import type { Shift } from "./api";

const locale = "en-AU";
const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
const dayLong = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" });
const dayShort = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" });
const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
const month = new Intl.DateTimeFormat(locale, { month: "short" });

export const formatTime = (value: string) => time.format(new Date(value));
export const formatDay = (value: string) => dayLong.format(new Date(value));
export const formatDayShort = (value: string) => dayShort.format(new Date(value));
export const formatTimeRange = (start: string, end: string) => `${formatTime(start)} – ${formatTime(end)}`;
export const dateParts = (value: string) => {
  const date = new Date(value);
  return { weekday: weekday.format(date), day: String(date.getDate()), month: month.format(date) };
};

export function formatDuration(start: string, end: string) {
  const minutes = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60_000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? (rest ? `${hours}h ${rest}m` : `${hours}h`) : `${rest}m`;
}

/** mm:ss for recordings. */
export function formatClock(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function formatRelative(value: string, now = Date.now()) {
  const diff = Math.round((now - new Date(value).getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 7 * 86_400) return `${Math.floor(diff / 86_400)}d ago`;
  return formatDayShort(value);
}

export const initials = (first?: string, last?: string) => `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase() || "?";

const LATE_NOTE_WINDOW_MS = 7 * 86_400_000;
/** Mirrors the API: notes while in progress, or up to 7 days after clock-out. */
export function canAddNotes(shift: Shift, now = Date.now()) {
  if (shift.status === "in_progress") return true;
  if (shift.status !== "completed") return false;
  return now - new Date(shift.clockedOutAt ?? shift.endsAt).getTime() <= LATE_NOTE_WINDOW_MS;
}

export function startOfDay(date = new Date()) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy.getTime();
}

/** A calendar date from the API ("2026-11-20"), read in local time so it never shifts a day. */
export const calendarDate = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00`);
const dayMonth = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
const dayMonthYear = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
export const formatDate = (value: string) => dayShort.format(calendarDate(value));
export const formatDateLong = (value: string) => dayMonthYear.format(calendarDate(value));
/** "1 – 14 Nov 2026", or "28 Oct – 10 Nov 2026" across months. */
export function formatPeriod(start: string, end: string) {
  const a = calendarDate(start); const b = calendarDate(end);
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? `${a.getDate()} – ${dayMonthYear.format(b)}` : `${dayMonth.format(a)} – ${dayMonthYear.format(b)}`;
}
const aud = new Intl.NumberFormat(locale, { style: "currency", currency: "AUD" });
export const formatMoney = (value: number) => aud.format(value);
export const formatHours = (value: number) => `${Math.round(value * 100) / 100} h`;
/** "2026-11-16": the Monday of the week a date falls in. */
export function weekStart(value: string) {
  const date = calendarDate(value);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function isoDay(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
