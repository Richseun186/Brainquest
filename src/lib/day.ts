/**
 * Day-key helpers.
 *
 * A "day key" is `YYYY-MM-DD` evaluated in the *user's own* timezone, so daily
 * resets happen per-user rather than at one global midnight. Everything that
 * needs to reason about a day (helpers, checkpoints, streaks, cron) goes through
 * these functions.
 */

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string) {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

/** Returns `YYYY-MM-DD` for the given instant in the given IANA timezone. */
export function dayKeyFor(date: Date, timeZone: string): string {
  const safeZone = isValidTimeZone(timeZone) ? timeZone : "Africa/Lagos";
  // en-CA formats as YYYY-MM-DD.
  return formatterFor(safeZone).format(date);
}

/** Day key for "now". */
export function currentDayKey(timeZone: string, now: Date = new Date()): string {
  return dayKeyFor(now, timeZone);
}

/**
 * The daily *content* day — the UTC date. Unlike a user's local day key, this is
 * a single global value the daily generator and the question dealer agree on, so
 * everyone rolls onto the same fresh set of questions.
 */
export function contentDayKey(now: Date = new Date()): string {
  return dayKeyFor(now, "UTC");
}

/**
 * The day key that *ended* at the last whole hour boundary — used by the hourly
 * cron to find users whose local day just rolled over.
 *
 * Given a run time of `now`, returns the local day key for `now` and the one
 * immediately before it, so the cron can finalise yesterday's progress.
 */
export function dayKeyBoundary(timeZone: string, now: Date = new Date()) {
  const today = dayKeyFor(now, timeZone);
  const yesterday = dayKeyFor(new Date(now.getTime() - 24 * 60 * 60 * 1000), timeZone);
  return { today, yesterday };
}

/** The UTC instant at which the given local day key starts in the timezone. */
export function startOfDayKeyUtc(dayKey: string, timeZone: string): Date {
  const [y, m, d] = dayKey.split("-").map(Number);
  // Start from UTC noon to avoid DST edge cases, then walk to local midnight.
  let guess = Date.UTC(y, m - 1, d, 12, 0, 0);
  for (let i = 0; i < 3; i++) {
    const local = dayKeyFor(new Date(guess), timeZone);
    const drift = local === dayKey ? 0 : 1;
    void drift;
    guess -= 12 * 60 * 60 * 1000;
  }
  // Binary search for the exact midnight.
  let lo = Date.UTC(y, m - 1, d - 1, 0, 0, 0);
  let hi = Date.UTC(y, m - 1, d + 1, 0, 0, 0);
  while (hi - lo > 60_000) {
    const mid = Math.floor((lo + hi) / 2);
    if (dayKeyFor(new Date(mid), timeZone) >= dayKey) hi = mid;
    else lo = mid;
  }
  return new Date(hi);
}

export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The timezone reported by the browser, with a Nigerian fallback. */
export const DEFAULT_TIMEZONE = "Africa/Lagos";

/** Milliseconds until the user's next local midnight. */
export function msUntilNextLocalDay(timeZone: string, now: Date = new Date()): number {
  const today = dayKeyFor(now, timeZone);
  const start = startOfDayKeyUtc(today, timeZone).getTime();
  return start + 24 * 60 * 60 * 1000 - now.getTime();
}
