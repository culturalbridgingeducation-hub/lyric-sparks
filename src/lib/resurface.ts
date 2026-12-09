import type { Resurfacing, Thought } from "../types";
import { daysBetween, localDateKey } from "./days";

export const MIN_AGE_DAYS = 14;
export const COOLDOWN_DAYS = 30;

/** Small stable string hash (FNV-1a) so the pick is the same all day. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Choose the thought to bring back on `today`.
 *  - at least MIN_AGE_DAYS old
 *  - not resurfaced in the last COOLDOWN_DAYS
 *  - thoughts not yet pinned to any song are preferred
 *  - deterministic for a given day and set of thoughts
 * Returns null when nothing qualifies.
 */
export function pickResurface(
  thoughts: Thought[],
  pinnedIds: Set<string>,
  history: Resurfacing[],
  today: string,
): string | null {
  const recentlyShown = new Set(
    history
      .filter((r) => r.thoughtId && r.date !== today && daysBetween(r.date, today) < COOLDOWN_DAYS)
      .map((r) => r.thoughtId as string),
  );

  const eligible = thoughts
    .filter((t) => t.text.trim().length > 0 || t.attachmentIds.length > 0)
    .filter((t) => daysBetween(localDateKey(new Date(t.createdAt)), today) >= MIN_AGE_DAYS)
    .filter((t) => !recentlyShown.has(t.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  if (eligible.length === 0) return null;

  const unpinned = eligible.filter((t) => !pinnedIds.has(t.id));
  const pool = unpinned.length > 0 ? unpinned : eligible;
  return pool[hash(today) % pool.length].id;
}
