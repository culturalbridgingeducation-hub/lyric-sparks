// Draws the app icon (a glowing four-point spark on dark ink) as PNG and SVG.
// Run: node scripts/make-icons.mjs
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BG = [0x1c, 0x15, 0x11];
const EMBER = [
  [0xff, 0xc1, 0x63], // amber
  [0xff, 0x6f, 0x3c], // orange
  [0xd6, 0x33, 0x6c], // rose
];

// Shapes in a 0..1 unit square: one large spark and a small one beside it.
const sparks = [
  { cx: 0.47, cy: 0.54, r: 0.37 },
  { cx: 0.77, cy: 0.23, r: 0.11 },
];

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Inside a four-point star whose edges are the curve sqrt|x| + sqrt|y| = sqrt(r). */
function inSpark(x, y, s) {
  return Math.sqrt(Math.abs(x - s.cx)) + Math.sqrt(Math.abs(y - s.cy)) <= Math.sqrt(s.r);
}

function colorAt(x, y) {
  if (sparks.some((s) => inSpark(x, y, s))) {
    const t = Math.min(1, Math.max(0, (x + y - 0.4) / 1.1)); // top-left to bottom-right
    return t < 0.55 ? mix(EMBER[0], EMBER[1], t / 0.55) : mix(EMBER[1], EMBER[2], (t - 0.55) / 0.45);
  }
  // A soft glow behind the large spark.
  const d = Math.hypot(x - sparks[0].cx, y - sparks[0].cy);
  const glow = Math.max(0, 1 - d / 0.62) ** 2 * 0.4;
  return mix(BG, EMBER[1], glow);
}

function crcTable() {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
}
const CRC = crcTable();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size) {
  const SS = 4; // 4x4 supersampling for smooth edges
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const c = colorAt((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size);
          acc[0] += c[0];
          acc[1] += c[1];
          acc[2] += c[2];
        }
      const o = py * (size * 3 + 1) + 1 + px * 3;
      for (let k = 0; k < 3; k++) raw[o + k] = Math.round(acc[k] / (SS * SS));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const star = ({ cx, cy, r }) => {
  const [x, y, R] = [cx * 100, cy * 100, r * 100];
  return `M${x},${y - R}Q${x},${y} ${x + R},${y}Q${x},${y} ${x},${y + R}Q${x},${y} ${x - R},${y}Q${x},${y} ${x},${y - R}Z`;
};
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs>
<linearGradient id="e" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="${hex(EMBER[0])}"/><stop offset=".55" stop-color="${hex(EMBER[1])}"/><stop offset="1" stop-color="${hex(EMBER[2])}"/>
</linearGradient>
<radialGradient id="g" cx="${sparks[0].cx}" cy="${sparks[0].cy}" r=".62">
<stop offset="0" stop-color="${hex(EMBER[1])}" stop-opacity=".4"/><stop offset="1" stop-color="${hex(EMBER[1])}" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="100" height="100" rx="22" fill="${hex(BG)}"/>
<rect width="100" height="100" rx="22" fill="url(#g)"/>
<path d="${sparks.map(star).join("")}" fill="url(#e)"/>
</svg>
`;

const out = new URL("../public/", import.meta.url);
writeFileSync(new URL("icon-192.png", out), png(192));
writeFileSync(new URL("icon-512.png", out), png(512));
writeFileSync(new URL("apple-touch-icon.png", out), png(180));
writeFileSync(new URL("icon.svg", out), svg);
console.log("icons written to public/");
