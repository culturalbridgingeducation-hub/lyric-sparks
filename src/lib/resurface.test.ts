import { describe, expect, it } from "vitest";
import type { Resurfacing, Thought } from "../types";
import { pickResurface } from "./resurface";

function thought(id: string, createdLocal: Date, text = "something"): Thought {
  const iso = createdLocal.toISOString();
  return { id, createdAt: iso, updatedAt: iso, text, attachmentIds: [] };
}

const today = "2026-12-30";
const old = new Date(2026, 11, 1, 10); // 29 days before today
const fresh = new Date(2026, 11, 20, 10); // 10 days before today

describe("pickResurface", () => {
  it("returns null when nothing is old enough", () => {
    expect(pickResurface([thought("a", fresh)], new Set(), [], today)).toBeNull();
  });

  it("picks a thought at least 14 days old", () => {
    const pick = pickResurface([thought("new", fresh), thought("old", old)], new Set(), [], today);
    expect(pick).toBe("old");
  });

  it("treats exactly 14 days as old enough", () => {
    expect(pickResurface([thought("a", new Date(2026, 11, 16, 23, 0))], new Set(), [], today)).toBe("a");
  });

  it("skips thoughts resurfaced in the last 30 days", () => {
    const history: Resurfacing[] = [{ date: "2026-12-10", thoughtId: "a", dismissed: false }];
    expect(pickResurface([thought("a", old)], new Set(), history, today)).toBeNull();
  });

  it("allows a thought again once 30 days have passed", () => {
    const history: Resurfacing[] = [{ date: "2026-11-30", thoughtId: "a", dismissed: false }];
    expect(pickResurface([thought("a", new Date(2026, 9, 1))], new Set(), history, today)).toBe("a");
  });

  it("prefers thoughts not pinned to any song", () => {
    const ts = ["a", "b", "c", "d"].map((id) => thought(id, old));
    for (const d of ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]) {
      expect(pickResurface(ts, new Set(["a", "b", "d"]), [], d)).toBe("c");
    }
  });

  it("falls back to pinned thoughts when every old one is pinned", () => {
    expect(pickResurface([thought("a", old)], new Set(["a"]), [], today)).toBe("a");
  });

  it("ignores empty thoughts", () => {
    expect(pickResurface([thought("a", old, "  ")], new Set(), [], today)).toBeNull();
  });

  it("is stable for a given day regardless of input order", () => {
    const ts = ["a", "b", "c", "d", "e"].map((id) => thought(id, old));
    const first = pickResurface(ts, new Set(), [], today);
    expect(pickResurface([...ts].reverse(), new Set(), [], today)).toBe(first);
  });
});
