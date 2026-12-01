// Tiny Robot Coffee Buddy — procedural art entry.
// Draws one cute tiny robot holding a cup of coffee as a 1024x1024 PNG
// at /output/entry.png. Zero dependencies: a tiny software rasterizer with
// 3x supersampling, PNG encoded by hand with node:zlib.
//
// Usage: node main.ts   (Node 22 runs TypeScript as-is)

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const SS = 3; // supersampling factor
const SW = W * SS;

// ---------------------------------------------------------------- palette
type RGB = [number, number, number];
const C = {
  creamTop: [255, 238, 214] as RGB,
  creamBot: [255, 214, 164] as RGB,
  glow: [255, 196, 120] as RGB,
  outline: [122, 62, 32] as RGB, // warm dark brown outline
  copper: [224, 120, 64] as RGB, // robot body
  copperLight: [238, 141, 80] as RGB, // robot head / chest panel
  copperDark: [186, 88, 44] as RGB,
  cream: [255, 248, 236] as RGB, // cup + belly
  coffee: [122, 66, 22] as RGB,
  coffeeTop: [176, 106, 40] as RGB,
  amber: [255, 178, 71] as RGB, // antenna bulb
  pink: [255, 148, 132] as RGB, // cheeks
  dark: [58, 42, 34] as RGB, // eyes / smile
  white: [255, 255, 255] as RGB,
  heart: [232, 84, 96] as RGB,
  bean: [96, 54, 28] as RGB,
  shadow: [120, 66, 30] as RGB,
};

// ------------------------------------------------------------- rasterizer
// RGB buffer at supersampled resolution; every draw blends with alpha.
const buf = new Uint8Array(SW * SW * 3);

function blend(x: number, y: number, rgb: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= SW || y >= SW || a <= 0) return;
  const i = (y * SW + x) * 3;
  if (a >= 1) {
    buf[i] = rgb[0];
    buf[i + 1] = rgb[1];
    buf[i + 2] = rgb[2];
    return;
  }
  buf[i] = Math.round(buf[i] * (1 - a) + rgb[0] * a);
  buf[i + 1] = Math.round(buf[i + 1] * (1 - a) + rgb[1] * a);
  buf[i + 2] = Math.round(buf[i + 2] * (1 - a) + rgb[2] * a);
}

// Logical (1024-space) -> supersampled coords.
const s = (v: number) => Math.round(v * SS);

function disc(cx: number, cy: number, r: number, rgb: RGB, a = 1): void {
  const R = s(r), X = s(cx), Y = s(cy);
  for (let y = Y - R; y <= Y + R; y++) {
    if (y < 0 || y >= SW) continue;
    const dy = y - Y;
    const dx = Math.floor(Math.sqrt(Math.max(0, R * R - dy * dy)));
    for (let x = X - dx; x <= X + dx; x++) {
      if (x < 0 || x >= SW) continue;
      blend(x, y, rgb, a);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, rgb: RGB, a = 1): void {
  const RX = s(rx), RY = s(ry), X = s(cx), Y = s(cy);
  for (let y = Y - RY; y <= Y + RY; y++) {
    if (y < 0 || y >= SW) continue;
    const t = (y - Y) / RY;
    const dx = Math.floor(RX * Math.sqrt(Math.max(0, 1 - t * t)));
    for (let x = X - dx; x <= X + dx; x++) {
      if (x < 0 || x >= SW) continue;
      blend(x, y, rgb, a);
    }
  }
}

// Scanline polygon fill (points in logical coords).
function poly(pts: [number, number][], rgb: RGB, a = 1): void {
  const sp = pts.map(([x, y]) => [s(x), s(y)] as [number, number]);
  let minY = Infinity, maxY = -Infinity;
  for (const [, y] of sp) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  minY = Math.max(0, Math.floor(minY));
  maxY = Math.min(SW - 1, Math.ceil(maxY));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0; i < sp.length; i++) {
      const [x1, y1] = sp[i];
      const [x2, y2] = sp[(i + 1) % sp.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(xs[k]));
      const x1 = Math.min(SW - 1, Math.floor(xs[k + 1]));
      for (let x = x0; x <= x1; x++) blend(x, y, rgb, a);
    }
  }
}

function circlePoly(cx: number, cy: number, r: number, n = 72): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
  }
  return pts;
}

// Rounded rect via polygon with arc corners.
function rrect(x: number, y: number, w: number, h: number, r: number, rgb: RGB, a = 1): void {
  const pts: [number, number][] = [];
  const corners: [number, number, number][] = [
    [x + w - r, y + r, -Math.PI / 2],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, Math.PI / 2],
    [x + r, y + r, Math.PI],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= 10; i++) {
      const t = a0 + (i / 10) * (Math.PI / 2);
      pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
    }
  }
  poly(pts, rgb, a);
}

// Thick polyline with round caps/joins: stamp discs along the path.
function thickLine(pts: [number, number][], width: number, rgb: RGB, a = 1): void {
  const step = Math.max(0.5, width / 3);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      disc(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, width / 2, rgb, a);
    }
  }
}

function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n = 40): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
  }
  return pts;
}

function quadBezier(p0: [number, number], p1: [number, number], p2: [number, number], n = 40): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return pts;
}

function lerp(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

// ------------------------------------------------------------------ scene
function draw(): void {
  // Background: warm vertical gradient (per supersampled row).
  for (let y = 0; y < SW; y++) {
    const t = y / (SW - 1);
    const c = lerp(C.creamTop, C.creamBot, t);
    const row = y * SW * 3;
    for (let x = 0; x < SW; x++) {
      const i = row + x * 3;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
    }
  }

  // Soft warm glow behind the robot: concentric translucent discs.
  for (let i = 0; i < 26; i++) {
    const r = 470 - i * 14;
    disc(512, 500, r, C.glow, 0.028);
  }

  // Tiny floating dots / sparkles (kept sparse so nothing floats unanchored).
  const sparkles: [number, number, number][] = [
    [180, 300, 7], [845, 270, 6], [880, 560, 7], [150, 620, 6], [800, 150, 5], [220, 150, 5],
  ];
  for (const [x, y, r] of sparkles) disc(x, y, r, C.amber, 0.55);

  // Floor shadow.
  ellipse(512, 884, 300, 44, C.shadow, 0.16);

  // ---- Antenna ----
  thickLine([[512, 252], [512, 192]], 12, C.outline);
  disc(512, 178, 34, C.amber, 0.35); // glow
  disc(512, 178, 26, C.amber);
  // bulb outline ring
  thickLine(arcPts(512, 178, 26, 0, Math.PI * 2), 5, C.outline);
  disc(504, 170, 7, C.white, 0.9); // bulb highlight

  // ---- Ears / side bolts ----
  disc(358, 392, 26, C.copperDark);
  disc(666, 392, 26, C.copperDark);
  disc(358, 392, 14, C.amber);
  disc(666, 392, 14, C.amber);

  // ---- Head ----
  rrect(372, 252, 280, 268, 78, C.outline); // outline shell
  rrect(380, 260, 264, 252, 70, C.copperLight);

  // ---- Eyes: big, bright, happy ----
  for (const ex of [452, 572]) {
    disc(ex, 386, 36, C.dark);
    disc(ex - 12, 374, 11, C.white);
    disc(ex + 13, 396, 5, C.white, 0.85);
  }
  // Happy closed-arc eyebrows above the eyes.
  thickLine(arcPts(452, 352, 26, Math.PI * 1.15, Math.PI * 1.85), 8, C.outline);
  thickLine(arcPts(572, 352, 26, Math.PI * 1.15, Math.PI * 1.85), 8, C.outline);

  // ---- Smile ----
  thickLine(arcPts(512, 436, 46, Math.PI * 0.18, Math.PI * 0.82), 11, C.dark);

  // ---- Cheeks ----
  ellipse(414, 452, 27, 16, C.pink, 0.85);
  ellipse(610, 452, 27, 16, C.pink, 0.85);

  // ---- Feet ----
  rrect(420, 806, 78, 66, 26, C.outline);
  rrect(428, 814, 62, 50, 20, C.copperDark);
  rrect(526, 806, 78, 66, 26, C.outline);
  rrect(534, 814, 62, 50, 20, C.copperDark);

  // ---- Torso ----
  rrect(352, 520, 320, 300, 64, C.outline); // outline shell
  rrect(360, 528, 304, 284, 56, C.copper);

  // Belly panel (cream) with a little heart.
  rrect(424, 566, 176, 150, 40, C.outline);
  rrect(431, 573, 162, 136, 34, C.cream);
  heart(512, 640, 30, C.heart);

  // Three little buttons below the belly panel (clear of the cup).
  for (let i = 0; i < 3; i++) {
    disc(462 + i * 50, 790, 10, C.amber);
    thickLine(arcPts(462 + i * 50, 790, 10, 0, Math.PI * 2), 4, C.outline);
  }

  // ---- Waving arm (viewer right) ----
  thickLine([[652, 596], [726, 540], [770, 470]], 34, C.outline);
  thickLine([[652, 596], [726, 540], [770, 470]], 24, C.copper);
  disc(774, 462, 32, C.outline); // waving hand
  disc(774, 462, 24, C.copperLight);
  // Wave motion arcs.
  thickLine(arcPts(806, 452, 26, -Math.PI * 0.4, Math.PI * 0.5), 7, C.amber);
  thickLine(arcPts(826, 440, 18, -Math.PI * 0.4, Math.PI * 0.5), 6, C.amber);

  // ---- Arm cradling the cup (viewer left) ----
  thickLine([[372, 600], [316, 664], [300, 716]], 34, C.outline);
  thickLine([[372, 600], [316, 664], [300, 716]], 24, C.copper);

  // ---- Coffee cup (held up, front-left, the co-star) ----
  // Steam curls first (behind cup rim): S-shaped, drifting up.
  thickLine(quadBezier([382, 602], [356, 560], [388, 522], 24)
    .concat(quadBezier([388, 522], [414, 492], [388, 458], 24)), 9, C.white, 0.85);
  thickLine(quadBezier([448, 598], [474, 556], [444, 518], 24)
    .concat(quadBezier([444, 518], [420, 488], [446, 454], 24)), 9, C.white, 0.85);
  // Cup body: tapered, cream, dark outline — bigger so the coffee reads.
  poly([[318, 600], [482, 600], [464, 782], [336, 782]], C.outline);
  poly([[328, 610], [472, 610], [456, 772], [344, 772]], C.cream);
  // Coffee surface, wide and clearly visible.
  ellipse(400, 610, 72, 16, C.coffee);
  ellipse(400, 610, 58, 10, C.coffeeTop);
  // Cup handle, proud of the cup's right side.
  thickLine(arcPts(478, 694, 38, -Math.PI * 0.5, Math.PI * 0.55), 14, C.outline);
  thickLine(arcPts(478, 694, 38, -Math.PI * 0.5, Math.PI * 0.55), 7, C.cream);
  // Little heart on the cup.
  heart(400, 706, 22, C.heart);
  // Hand gripping the cup.
  disc(306, 730, 30, C.outline);
  disc(306, 730, 22, C.copperLight);

  // ---- Cozy props: two coffee beans on the floor ----
  bean(210, 838, -0.5);
  bean(812, 846, 0.4);
  // One small floating heart near the waving hand.
  heart(838, 380, 16, C.heart);
}

// Heart shape from two discs + a triangle.
function heart(cx: number, cy: number, s0: number, rgb: RGB): void {
  disc(cx - s0 * 0.45, cy - s0 * 0.25, s0 * 0.55, rgb);
  disc(cx + s0 * 0.45, cy - s0 * 0.25, s0 * 0.55, rgb);
  poly(
    [
      [cx - s0 * 0.95, cy - s0 * 0.05],
      [cx + s0 * 0.95, cy - s0 * 0.05],
      [cx, cy + s0 * 0.95],
    ],
    rgb,
  );
}

// Coffee bean: dark ellipse with a light curved crease.
function bean(cx: number, cy: number, rot: number): void {
  // Approximate rotation by drawing an ellipse then a crease arc.
  ellipse(cx, cy, 30, 20, C.bean);
  const pts = arcPts(cx, cy, 14, Math.PI * (0.5 + rot), Math.PI * (1.5 + rot));
  thickLine(pts, 5, C.coffeeTop);
  disc(cx - 8, cy - 6, 4, C.coffeeTop, 0.8);
}

// ------------------------------------------------------------- PNG encode
function crc32(data: Buffer): number {
  let table = (crc32 as any).table as Int32Array | undefined;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as any).table = table;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  // Downsample SS buffer -> W x W RGB.
  const raw = Buffer.alloc(W * (W * 3 + 1));
  const inv = 1 / (SS * SS);
  for (let y = 0; y < W; y++) {
    const rowStart = y * (W * 3 + 1);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        const yy = y * SS + sy;
        for (let sx = 0; sx < SS; sx++) {
          const i = ((yy * SW + x * SS + sx) * 3);
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
        }
      }
      const o = rowStart + 1 + x * 3;
      raw[o] = Math.round(r * inv);
      raw[o + 1] = Math.round(g * inv);
      raw[o + 2] = Math.round(b * inv);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(W, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------- main
function main(): void {
  draw();
  const png = encodePng();
  mkdirSync("/output", { recursive: true });
  writeFileSync("/output/entry.png", png);
  console.log(`wrote /output/entry.png (${png.length} bytes, ${W}x${W})`);
}

main();
