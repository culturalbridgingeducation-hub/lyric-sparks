import { describe, expect, it } from "vitest";
import { daysBetween, dayNumber, localDateKey, msUntilNextMidnight } from "./days";
import { PROMPTS, promptForDate, promptForDay } from "./prompts";

// These tests run with TZ=America/New_York (see the "test" script), which has
// daylight-saving changes on 8 Mar 2026 (23-hour day) and 1 Nov 2026 (25-hour day).

describe("local calendar days", () => {
  it("formats the local day, not the UTC day", () => {
    // 23:30 local on 9 Dec is already 10 Dec in UTC.
    expect(localDateKey(new Date(2026, 11, 9, 23, 30))).toBe("2026-12-09");
  });

  it("counts launch day as day 0 at any time of day", () => {
    expect(dayNumber(new Date(2026, 11, 9, 0, 0, 1), "2026-12-09")).toBe(0);
    expect(dayNumber(new Date(2026, 11, 9, 23, 59, 59), "2026-12-09")).toBe(0);
  });

  it("changes exactly at local midnight", () => {
    expect(dayNumber(new Date(2026, 11, 10, 0, 0, 0), "2026-12-09")).toBe(1);
  });

  it("is negative before launch", () => {
    expect(dayNumber(new Date(2026, 11, 8, 12), "2026-12-09")).toBe(-1);
  });

  it("counts a 23-hour spring-forward day as one day", () => {
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    const before = new Date(2026, 2, 8, 0, 30);
    const after = new Date(2026, 2, 9, 0, 30);
    expect(after.getTime() - before.getTime()).toBe(23 * 3600_000); // confirms DST is in effect
    expect(dayNumber(after, "2026-03-08") - dayNumber(before, "2026-03-08")).toBe(1);
  });

  it("counts a 25-hour fall-back day as one day", () => {
    const before = new Date(2026, 10, 1, 23, 30);
    const after = new Date(2026, 10, 2, 0, 30);
    expect(dayNumber(before, "2026-11-01")).toBe(0);
    expect(dayNumber(after, "2026-11-01")).toBe(1);
  });

  it("knows how long until the next local midnight, across DST", () => {
    expect(msUntilNextMidnight(new Date(2026, 11, 9, 23, 0))).toBe(3600_000);
    // 1 Nov 2026 has 25 hours: from 00:00 to the next midnight is 25 h.
    expect(msUntilNextMidnight(new Date(2026, 10, 1, 0, 0))).toBe(25 * 3600_000);
  });
});

describe("today's prompt", () => {
  it("is the first prompt on launch day", () => {
    expect(promptForDate(new Date(2026, 11, 9, 8), PROMPTS, "2026-12-09")).toBe(PROMPTS[0]);
  });

  it("is the same all day and different the next day", () => {
    const morning = promptForDate(new Date(2026, 11, 20, 0, 1), PROMPTS, "2026-12-09");
    const night = promptForDate(new Date(2026, 11, 20, 23, 59), PROMPTS, "2026-12-09");
    const next = promptForDate(new Date(2026, 11, 21, 0, 0), PROMPTS, "2026-12-09");
    expect(night).toBe(morning);
    expect(next).not.toBe(morning);
  });

  it("wraps around past the end of the list", () => {
    expect(promptForDay(PROMPTS.length)).toBe(PROMPTS[0]);
    expect(promptForDay(PROMPTS.length * 3 + 4)).toBe(PROMPTS[4]);
  });

  it("still returns a prompt for days before launch", () => {
    expect(promptForDay(-1)).toBe(PROMPTS[PROMPTS.length - 1]);
  });
});

describe("the prompt list", () => {
  it("has 60 prompts with unique ids and text", () => {
    expect(PROMPTS).toHaveLength(60);
    expect(new Set(PROMPTS.map((p) => p.id)).size).toBe(60);
    expect(new Set(PROMPTS.map((p) => p.text)).size).toBe(60);
  });

  it("never repeats a theme two days running, including at the wrap-around", () => {
    for (let i = 0; i < PROMPTS.length; i++) {
      expect(PROMPTS[i].theme).not.toBe(PROMPTS[(i + 1) % PROMPTS.length].theme);
    }
  });

  it("mixes all three kinds", () => {
    const kinds = new Set(PROMPTS.map((p) => p.kind));
    expect(kinds).toEqual(new Set(["question", "claim", "experiment"]));
  });
});
