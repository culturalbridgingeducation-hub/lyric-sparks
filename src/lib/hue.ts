import type { CSSProperties } from "react";

/** A stable colour (hue in degrees) for an id, so each song keeps its own sleeve colour. */
export function hueFor(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Final mix, so ids that differ by one character still land far apart.
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) % 360;
}

/** Inline style that hands the hue to the stylesheet as --h. */
export function hueStyle(id: string): CSSProperties {
  return { "--h": hueFor(id) } as CSSProperties;
}
