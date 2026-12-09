/** The first day of prompts. Day 0 shows the first prompt in prompts.json. */
export const LAUNCH_DATE = "2026-12-09";

const MS_PER_DAY = 86_400_000;

/** Local calendar day for a moment in time, as YYYY-MM-DD. */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function keyToUtcMs(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Whole calendar days from one YYYY-MM-DD key to another.
 * Computed on the calendar dates themselves, so a 23- or 25-hour
 * daylight-saving day still counts as exactly one day.
 */
export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((keyToUtcMs(toKey) - keyToUtcMs(fromKey)) / MS_PER_DAY);
}

/** Whole local calendar days since LAUNCH_DATE (negative before launch). */
export function dayNumber(now: Date, launch: string = LAUNCH_DATE): number {
  return daysBetween(launch, localDateKey(now));
}

/** Milliseconds until the next local midnight. */
export function msUntilNextMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return next.getTime() - now.getTime();
}

/** "Tue 9 Dec 2026" style label for a YYYY-MM-DD key. */
export function formatDayKey(key: string, opts: Intl.DateTimeFormatOptions = {}): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...opts,
  });
}

/** Human "3 weeks ago" style phrase between two day keys. */
export function agoPhrase(fromKey: string, toKey: string): string {
  const days = daysBetween(fromKey, toKey);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 365) return `${Math.round(days / 30)} months ago`;
  const years = Math.round(days / 365);
  return years === 1 ? "a year ago" : `${years} years ago`;
}
