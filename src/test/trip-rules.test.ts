import { describe, expect, it } from "vitest";
import { countTripDays, daysUntilDeletion, getDeletionInstant } from "@/lib/trip-rules";
import { FREE_DAY_LIMIT } from "@/config/featureFlags";

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);

describe("trip length (first and last day both count)", () => {
  it("counts 1/1–1/1 as 1 day and 1/1–1/19 as 19 days", () => {
    expect(countTripDays(d(2027, 1, 1), d(2027, 1, 1))).toBe(1);
    expect(countTripDays(d(2027, 1, 1), d(2027, 1, 19))).toBe(19);
  });

  it("allows 1/1–1/20 (20 days) and rejects 1/1–1/21 (21 days)", () => {
    expect(countTripDays(d(2027, 1, 1), d(2027, 1, 20))).toBe(20);
    expect(countTripDays(d(2027, 1, 1), d(2027, 1, 20)) > FREE_DAY_LIMIT).toBe(false);
    expect(countTripDays(d(2027, 1, 1), d(2027, 1, 21))).toBe(21);
    expect(countTripDays(d(2027, 1, 1), d(2027, 1, 21)) > FREE_DAY_LIMIT).toBe(true);
  });

  it("counts across months, years and a leap-year February", () => {
    expect(countTripDays(d(2027, 1, 25), d(2027, 2, 13))).toBe(20);
    expect(countTripDays(d(2026, 12, 20), d(2027, 1, 8))).toBe(20);
    expect(countTripDays(d(2028, 2, 20), d(2028, 3, 10))).toBe(20); // 2028 has Feb 29
    expect(countTripDays(d(2027, 2, 20), d(2027, 3, 10))).toBe(19);
  });

  it("is not shifted by a daylight-saving change inside the trip", () => {
    // Late-evening and early-morning times on the same calendar days.
    const from = new Date(2027, 2, 10, 23, 30);
    const to = new Date(2027, 2, 29, 0, 30);
    expect(countTripDays(from, to)).toBe(20);
  });
});

describe("days until automatic deletion", () => {
  // Trip ends 2027-03-10. The backend removes it on the 03:00 UTC run of 2027-03-18.
  const end = "2027-03-10";

  it("matches the backend deletion moment", () => {
    expect(getDeletionInstant(end)?.toISOString()).toBe("2027-03-18T03:00:00.000Z");
    expect(getDeletionInstant(new Date(end))?.toISOString()).toBe("2027-03-18T03:00:00.000Z");
  });

  // "n days before the deletion day, at noon on this device's clock".
  const daysBefore = (n: number) => {
    const del = getDeletionInstant(end)!;
    return new Date(del.getFullYear(), del.getMonth(), del.getDate() - n, 12);
  };

  it("counts 7, 3, 2, tomorrow (1) and today (0) in any time zone", () => {
    for (const n of [7, 3, 2, 1, 0]) {
      expect(daysUntilDeletion(end, daysBefore(n))).toBe(n);
    }
  });

  it("says today for the whole deletion day, including just before the cleanup runs", () => {
    const justBefore = new Date(getDeletionInstant(end)!.getTime() - 60_000);
    expect(daysUntilDeletion(end, justBefore)).toBe(0);
  });

  it("is outside the 7-day window when the deletion is 8 days away", () => {
    expect(daysUntilDeletion(end, daysBefore(8))).toBe(8);
  });

  it("changes at midnight, not 24 hours after the last check", () => {
    const before = new Date(2027, 2, 16, 23, 59);
    const after = new Date(2027, 2, 17, 0, 1);
    expect(daysUntilDeletion(end, before)! - daysUntilDeletion(end, after)!).toBe(1);
  });

  it("never returns NaN: unreadable dates give null, past dates a negative number", () => {
    expect(daysUntilDeletion(undefined)).toBeNull();
    expect(daysUntilDeletion("")).toBeNull();
    expect(daysUntilDeletion("2027-02-31")).toBeNull();
    expect(daysUntilDeletion(new Date("nope"))).toBeNull();
    expect(daysUntilDeletion(end, daysBefore(-7))).toBe(-7);
  });

  it("keeps each trip's own countdown", () => {
    const now = daysBefore(2);
    expect(daysUntilDeletion("2027-03-10", now)).toBe(2);
    expect(daysUntilDeletion("2027-03-13", now)).toBe(5);
  });
});
