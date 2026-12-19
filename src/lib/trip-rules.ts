/**
 * Calendar-day rules for trips: trip length and the automatic deletion date.
 * Everything here counts whole calendar days, never elapsed milliseconds, so
 * time zones and daylight-saving changes cannot shift a result by one.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Days a trip spans, counting both the first and the last day. */
export function countTripDays(from: Date, to: Date): number {
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end - start) / MS_PER_DAY) + 1;
}

/**
 * Mirrors the backend cleanup (`cleanup-expired-projects`, run daily by the
 * database scheduler): a project is removed by the run on the UTC day
 * `end_date + CLEANUP_OFFSET_DAYS`, at CLEANUP_HOUR_UTC. Change these only
 * together with that function and its schedule.
 */
export const CLEANUP_OFFSET_DAYS = 8;
export const CLEANUP_HOUR_UTC = 3;

type EndDate = string | Date | null | undefined;

/**
 * The moment the backend deletes a trip. `endDate` is the stored date as
 * YYYY-MM-DD, or the app's Date for it (built from that string, so UTC midnight).
 */
export function getDeletionInstant(endDate: EndDate): Date | null {
  let text = "";
  if (endDate instanceof Date) {
    if (Number.isNaN(endDate.getTime())) return null;
    text = endDate.toISOString();
  } else if (typeof endDate === "string") {
    text = endDate;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  // Reject impossible dates such as 2026-02-31 instead of rolling them over.
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    return null;
  }
  return new Date(Date.UTC(y, mo - 1, d + CLEANUP_OFFSET_DAYS, CLEANUP_HOUR_UTC));
}

/**
 * Whole calendar days, on this device's clock, until the trip is deleted:
 * 0 = today, 1 = tomorrow, negative = the deletion time has passed.
 * null when the end date cannot be read.
 */
export function daysUntilDeletion(
  endDate: EndDate,
  now: Date = new Date(),
): number | null {
  const deletion = getDeletionInstant(endDate);
  if (!deletion || Number.isNaN(now.getTime())) return null;
  const target = Date.UTC(deletion.getFullYear(), deletion.getMonth(), deletion.getDate());
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / MS_PER_DAY);
}
