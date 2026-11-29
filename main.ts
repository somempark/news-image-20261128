// news-image-20261128 — "The World in One Day: 28 November 2026"
//
// A self-contained Node 22 program (standard library only, no network)
// that paints a 1024x1024 newspaper front page summing up Saturday
// 28 November 2026 and writes it to /output/entry.png (or
// $MAKEFUN_OUTPUT_DIR/entry.png). Fully deterministic: two runs produce
// byte-identical files.
//
// The six stories, each first reported or happening on 28 Nov 2026:
//  1. Kunar, Afghanistan: an explosives depot beside a middle school in
//     Asadabad blows up; 7 students killed, dozens hurt (AP/Reuters).
//  2. Taiwan votes in local elections across 22 cities and counties;
//     the KMT holds Taipei and New Taipei; a referendum asks voters
//     whether to reverse the nuclear-free energy policy, as China sends
//     33 warplanes and 8 warships around the island.
//  3. Saudi air defences intercept a Houthi cruise missile aimed at
//     Riyadh — the third weapon type fired at the kingdom in 72 hours;
//     the Houthis claim strikes on Riyadh airport and energy sites.
//  4. Russia says its defences shot down 1,246 Ukrainian drones
//     overnight, a record claim; Ukraine says Russia launched 162 and
//     proposes a Black Sea ceasefire for food exports.
//  5. Australia's conservatives win a landslide in Victoria's state
//     election, ending 12 years of Labor rule; Jess Wilson to be premier.
//  6. A Kenyan court finds doomsday cult leader Paul Mackenzie guilty
//     of the manslaughter of 123 followers told to fast to death.
// Ticker: Myanmar school airstrike kills 30; Germany passes a record
// 556bn euro budget; Palmeiras win the Copa Libertadores 1-0.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 4);

type RGB = [number, number, number];

function dot(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
}

function box(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++)
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 4;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    }
}

function outline(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
  box(x, y, w, t, c); box(x, y + h - t, w, t, c);
  box(x, y, t, h, c); box(x + w - t, y, t, h, c);
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 1): void {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    box(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

function blob(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -half; x <= half; x++) dot(cx + x, cy + y, c);
  }
}

function wedge(
  x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB,
): void {
  const s = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
    (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
  const loX = Math.max(0, Math.min(x0, x1, x2)), hiX = Math.min(W - 1, Math.max(x0, x1, x2));
  const loY = Math.max(0, Math.min(y0, y1, y2)), hiY = Math.min(H - 1, Math.max(y0, y1, y2));
  for (let y = loY; y <= hiY; y++)
    for (let x = loX; x <= hiX; x++) {
      const d0 = s(x, y, x0, y0, x1, y1);
      const d1 = s(x, y, x1, y1, x2, y2);
      const d2 = s(x, y, x2, y2, x0, y0);
      const neg = d0 < 0 || d1 < 0 || d2 < 0;
      const pos = d0 > 0 || d1 > 0 || d2 > 0;
      if (!(neg && pos)) dot(x, y, c);
    }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font: seven rows of five bits per glyph, bit 4 leftmost.
// ---------------------------------------------------------------------------
const GLYPHS: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x13, 0x11, 0x11, 0x0e],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x19, 0x15, 0x13, 0x13, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x13, 0x15, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x14, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1e, 0x01, 0x01, 0x0e, 0x01, 0x01, 0x1e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x0e, 0x10, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x02, 0x04, 0x04, 0x04],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x01, 0x0e],
  " ": [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  ".": [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  ",": [0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c, 0x08],
  ":": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00],
  ";": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x08],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x00, 0x04],
  "'": [0x04, 0x04, 0x08, 0x00, 0x00, 0x00, 0x00],
  "-": [0x00, 0x00, 0x00, 0x0e, 0x00, 0x00, 0x00],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "&": [0x0c, 0x12, 0x12, 0x08, 0x15, 0x12, 0x0d],
  "%": [0x11, 0x12, 0x02, 0x04, 0x08, 0x12, 0x11],
  "+": [0x00, 0x04, 0x04, 0x1f, 0x04, 0x04, 0x00],
  "=": [0x00, 0x00, 0x1f, 0x00, 0x1f, 0x00, 0x00],
  '"': [0x0a, 0x0a, 0x0a, 0x00, 0x00, 0x00, 0x00],
  "\u2022": [0x00, 0x00, 0x0e, 0x0e, 0x0e, 0x00, 0x00],
};

function textWidth(t: string, scale: number): number {
  return t.length * 6 * scale - scale;
}

function drawText(x: number, y: number, text: string, scale: number, c: RGB): void {
  const upper = text.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    const rows = GLYPHS[upper[i]] ?? GLYPHS["?"];
    const gx = x + i * 6 * scale;
    for (let row = 0; row < 7; row++) {
      const bits = rows[row];
      for (let col = 0; col < 5; col++) {
        if ((bits >> (4 - col)) & 1) box(gx + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }
}

function drawCentred(cx: number, y: number, text: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

// Greedy word wrap to a maximum character count per line.
function wrap(text: string, maxChars: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    if (cur === "") cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  return out;
}

// ---------------------------------------------------------------------------
// PNG writer: CRC32 table, chunk assembly, zlib deflate. Stdlib only.
// ---------------------------------------------------------------------------
const CRC_TABLE: number[] = (() => {
  const tab: number[] = [];
  for (let n = 0; n < 256; n++) {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    tab[n] = v >>> 0;
  }
  return tab;
})();

function crc32(data: Buffer): number {
  let v = 0xffffffff;
  for (let i = 0; i < data.length; i++) v = CRC_TABLE[(v ^ data[i]) & 0xff] ^ (v >>> 8);
  return (v ^ 0xffffffff) >>> 0;
}

function be32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0, 0);
  return b;
}

function chunk(kind: string, data: Buffer): Buffer {
  const tag = Buffer.from(kind, "ascii");
  return Buffer.concat([be32(data.length), tag, data, be32(crc32(Buffer.concat([tag, data])))]);
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const PAPER: RGB = [248, 244, 236];
const INK: RGB = [22, 26, 32];
const NAVY: RGB = [16, 38, 66];
const GOLD: RGB = [240, 190, 70];
const WHITE: RGB = [255, 255, 255];
const CARD: RGB = [255, 255, 255];
const GREY: RGB = [76, 80, 86];
const FRAME: RGB = [198, 190, 174];

// ---------------------------------------------------------------------------
// Story artwork. Each painter fills a 486x120 strip inside its panel.
// ---------------------------------------------------------------------------

// 1. Kunar school blast: a schoolhouse at dawn, an orange blast cloud
//    rising behind it, grey smoke, and a "7 KILLED" plaque.
function artKunar(x: number, y: number, w: number, h: number): void {
  box(x, y, w, 58, [216, 178, 140]);
  box(x, y + 58, w, h - 58, [96, 88, 76]);
  blob(x + 430, y + 22, 15, [238, 150, 60]);
  // Blast cloud: layered orange and yellow puffs
  blob(x + 250, y + 26, 24, [240, 130, 40]);
  blob(x + 282, y + 16, 20, [250, 180, 70]);
  blob(x + 220, y + 18, 16, [250, 180, 70]);
  blob(x + 250, y + 40, 14, [252, 210, 110]);
  // Grey smoke drifting up
  blob(x + 300, y + 8, 12, [120, 116, 110]);
  blob(x + 322, y + 14, 9, [136, 132, 126]);
  // Schoolhouse: white walls, red roof, door and windows
  box(x + 40, y + 62, 150, 54, [240, 236, 228]);
  wedge(x + 32, y + 62, x + 115, y + 34, x + 198, y + 62, [178, 40, 40]);
  box(x + 100, y + 88, 28, 28, [70, 52, 40]);
  box(x + 56, y + 74, 22, 18, [140, 190, 220]);
  box(x + 152, y + 74, 22, 18, [140, 190, 220]);
  // Cracked wall lines and rubble at the base
  line(x + 60, y + 100, x + 84, y + 112, [120, 110, 100], 2);
  for (let i = 0; i < 7; i++) box(x + 210 + i * 36, y + 110, 22, 6, [70, 64, 58]);
  // Plaque
  box(x + 330, y + 8, 140, 32, [22, 26, 32]);
  outline(x + 330, y + 8, 140, 32, GOLD, 2);
  drawText(x + 342, y + 15, "7 KILLED", 2, WHITE);
}

// 2. Taiwan votes: a ballot box with a ballot going in, a rising sun
//    behind, and three warplanes crossing the sky.
function artTaiwan(x: number, y: number, w: number, h: number): void {
  box(x, y, w, 64, [150, 190, 220]);
  box(x, y + 64, w, h - 64, [210, 224, 232]);
  blob(x + 392, y + 30, 18, [240, 150, 50]);
  // Warplanes: small grey silhouettes with swept wings
  const jet = (jx: number, jy: number, s: number): void => {
    box(x + jx, y + jy, 34 * s, 5, [40, 44, 52]);
    wedge(x + jx + 34 * s, y + jy, x + jx + 46 * s, y + jy + 2, x + jx + 34 * s, y + jy + 5, [40, 44, 52]);
    wedge(x + jx + 12 * s, y + jy, x + jx + 18 * s, y + jy - 8 * s, x + jx + 22 * s, y + jy, [40, 44, 52]);
  };
  jet(60, 18, 1); jet(150, 34, 1); jet(240, 14, 1);
  // Ballot box on a table
  box(x + 150, y + 92, 186, 8, [110, 76, 44]);
  box(x + 158, y + 100, 10, 16, [88, 60, 34]);
  box(x + 318, y + 100, 10, 16, [88, 60, 34]);
  box(x + 180, y + 52, 126, 40, [30, 90, 60]);
  outline(x + 180, y + 52, 126, 40, [20, 60, 40], 2);
  box(x + 224, y + 46, 38, 8, [20, 60, 40]);
  // Ballot sliding into the slot, with a tick
  box(x + 228, y + 22, 30, 26, WHITE);
  outline(x + 228, y + 22, 30, 26, INK, 2);
  line(x + 234, y + 36, x + 240, y + 42, [20, 120, 60], 3);
  line(x + 240, y + 42, x + 252, y + 28, [20, 120, 60], 3);
  // "VOTE 2026" plaque, bottom right (text 106px wide, plaque 122px)
  box(x + 348, y + 88, 122, 24, [22, 26, 32]);
  outline(x + 348, y + 88, 122, 24, GOLD, 2);
  drawText(x + 356, y + 95, "VOTE 2026", 2, GOLD);
}

// 3. Riyadh missile intercept: night sky, a cruise missile streaking
//    in, and a gold shield-burst where the interceptor meets it.
function artRiyadh(x: number, y: number, w: number, h: number): void {
  box(x, y, w, 74, [18, 24, 40]);
  box(x, y + 74, w, h - 74, [56, 60, 68]);
  for (const [sx, sy] of [[50, 14], [120, 26], [420, 12], [450, 30], [330, 10]] as const)
    blob(x + sx, y + sy, 2, WHITE);
  // City skyline at the base
  box(x + 20, y + 82, 44, 34, [30, 34, 44]);
  box(x + 72, y + 72, 40, 44, [30, 34, 44]);
  box(x + 120, y + 86, 52, 30, [30, 34, 44]);
  box(x + 380, y + 76, 46, 40, [30, 34, 44]);
  box(x + 434, y + 88, 40, 28, [30, 34, 44]);
  for (let wy = 78; wy < 110; wy += 10)
    for (let wx = 26; wx < 470; wx += 18) box(x + wx, y + wy, 4, 5, [240, 196, 90]);
  // Incoming missile, right, with a smoke trail
  line(x + 470, y + 30, x + 330, y + 46, [150, 150, 156], 3);
  box(x + 300, y + 40, 44, 10, [180, 186, 192]);
  wedge(x + 344, y + 40, x + 362, y + 45, x + 344, y + 50, [200, 30, 30]);
  // Interceptor burst: gold star-burst where the missile is stopped
  blob(x + 300, y + 45, 16, GOLD);
  blob(x + 300, y + 45, 9, [252, 220, 130]);
  line(x + 300, y + 20, x + 300, y + 70, GOLD, 3);
  line(x + 278, y + 45, x + 322, y + 45, GOLD, 3);
  line(x + 284, y + 29, x + 316, y + 61, GOLD, 3);
  line(x + 316, y + 29, x + 284, y + 61, GOLD, 3);
  // Plaque
  box(x + 14, y + 8, 206, 30, [22, 26, 32]);
  outline(x + 14, y + 8, 206, 30, GOLD, 2);
  drawText(x + 22, y + 15, "MISSILE STOPPED", 2, WHITE);
}

// 4. Record drone night: dark sky full of small drone crosses, a
//    searchlight beam, and a "1,246 DOWNED" plaque.
function artDrones(x: number, y: number, w: number, h: number): void {
  box(x, y, w, 78, [14, 18, 30]);
  box(x, y + 78, w, h - 78, [44, 48, 58]);
  // Searchlight beam sweeping up from the ground
  wedge(x + 120, y + 116, x + 162, y + 22, x + 196, y + 116, [240, 230, 180]);
  // Drones: small crosses with rotor dots, scattered across the sky
  const drone = (dx: number, dy: number, s: number): void => {
    box(x + dx - 8 * s, y + dy, 16 * s, 3, [200, 204, 210]);
    box(x + dx - 2, y + dy - 6 * s, 4, 12 * s, [200, 204, 210]);
    blob(x + dx - 8 * s, y + dy - 4, 2, [240, 80, 60]);
    blob(x + dx + 8 * s, y + dy - 4, 2, [240, 80, 60]);
  };
  drone(70, 22, 1); drone(160, 40, 1); drone(250, 18, 1); drone(340, 34, 1);
  drone(420, 20, 1); drone(120, 58, 1); drone(300, 56, 1); drone(450, 52, 1);
  drone(200, 66, 1);
  // Rooftops below
  box(x + 20, y + 92, 90, 24, [26, 30, 38]);
  wedge(x + 20, y + 92, x + 65, y + 74, x + 110, y + 92, [26, 30, 38]);
  box(x + 360, y + 96, 100, 20, [26, 30, 38]);
  wedge(x + 360, y + 96, x + 410, y + 80, x + 460, y + 96, [26, 30, 38]);
  // Plaque (text 156px wide, plaque 172px)
  box(x + 300, y + 8, 172, 30, [22, 26, 32]);
  outline(x + 300, y + 8, 172, 30, GOLD, 2);
  drawText(x + 308, y + 15, "1,246 DOWNED", 2, WHITE);
}

// 5. Victoria landslide: a rising sun over the Melbourne skyline and a
//    ballot box, with a "12 YEARS END" plaque.
function artVictoria(x: number, y: number, w: number, h: number): void {
  box(x, y, w, 66, [250, 170, 90]);
  box(x, y + 66, w, h - 66, [120, 90, 70]);
  blob(x + 392, y + 30, 20, [250, 220, 120]);
  blob(x + 392, y + 30, 12, [252, 240, 170]);
  // Skyline: towers of different heights
  const tower = (tx: number, tw: number, th: number): void => {
    box(x + tx, y + 116 - th, tw, th, [52, 48, 58]);
    for (let wy = 116 - th + 8; wy < 108; wy += 12)
      for (let wx = tx + 6; wx < tx + tw - 6; wx += 12) box(x + wx, y + wy, 5, 6, [250, 210, 110]);
  };
  tower(20, 44, 70); tower(72, 44, 92); tower(124, 44, 78); tower(176, 44, 100);
  tower(228, 44, 84); tower(280, 44, 72); tower(332, 44, 88);
  // Ballot box in front, right
  box(x + 380, y + 76, 86, 40, [0, 90, 70]);
  outline(x + 380, y + 76, 86, 40, [0, 60, 46], 2);
  box(x + 402, y + 70, 42, 8, [0, 60, 46]);
  drawText(x + 392, y + 90, "VOTE", 2, WHITE);
  // Plaque
  box(x + 14, y + 8, 152, 30, [22, 26, 32]);
  outline(x + 14, y + 8, 152, 30, GOLD, 2);
  drawText(x + 22, y + 15, "12 YEARS END", 2, WHITE);
}

// 6. Kenya cult verdict: a courtroom — judge's bench, gavel, and the
//    scales of justice — with a "123 DEATHS" plaque.
function artKenya(x: number, y: number, w: number, h: number): void {
  box(x, y, w, 70, [96, 78, 60]);
  box(x, y + 70, w, h - 70, [150, 128, 100]);
  // Wood panelling lines
  for (let i = 0; i < 6; i++) line(x + 20 + i * 78, y + 8, x + 20 + i * 78, y + 62, [80, 64, 48], 2);
  // Judge's bench
  box(x + 150, y + 62, 186, 14, [70, 52, 36]);
  box(x + 158, y + 76, 170, 40, [88, 66, 44]);
  // Gavel resting on the bench
  box(x + 196, y + 56, 52, 10, [150, 110, 60]);
  line(x + 236, y + 60, x + 262, y + 74, [150, 110, 60], 6);
  // Scales of justice, right
  line(x + 400, y + 26, x + 400, y + 96, [240, 200, 90], 4);
  line(x + 364, y + 30, x + 436, y + 30, [240, 200, 90], 4);
  line(x + 364, y + 30, x + 352, y + 58, [240, 200, 90], 2);
  line(x + 376, y + 30, x + 364, y + 58, [240, 200, 90], 2);
  line(x + 424, y + 30, x + 412, y + 58, [240, 200, 90], 2);
  line(x + 436, y + 30, x + 448, y + 58, [240, 200, 90], 2);
  wedge(x + 348, y + 58, x + 380, y + 58, x + 364, y + 70, [220, 180, 70]);
  wedge(x + 408, y + 58, x + 440, y + 58, x + 424, y + 70, [220, 180, 70]);
  blob(x + 400, y + 24, 5, GOLD);
  // Plaque
  box(x + 14, y + 8, 150, 30, [22, 26, 32]);
  outline(x + 14, y + 8, 150, 30, GOLD, 2);
  drawText(x + 22, y + 15, "123 DEATHS", 2, WHITE);
}

// ---------------------------------------------------------------------------
// Stories: kicker band, headline, deck, and the painter for each.
// ---------------------------------------------------------------------------
interface Story {
  kicker: string;
  band: RGB;
  title: string;
  deck: string;
  art: (x: number, y: number, w: number, h: number) => void;
}

const STORIES: Story[] = [
  {
    kicker: "ASIA - AFGHANISTAN",
    band: [140, 50, 30],
    title: "BLAST BESIDE SCHOOL KILLS 7 IN KUNAR",
    deck: "EXPLOSIVES DEPOT BLOWS UP NEXT TO A SCHOOL IN ASADABAD; DOZENS HURT",
    art: artKunar,
  },
  {
    kicker: "ASIA - TAIWAN",
    band: [0, 90, 60],
    title: "TAIWAN VOTES AS CHINA SENDS WARPLANES",
    deck: "KMT HOLDS TAIPEI IN LOCAL POLLS; VOTERS DECIDE NUCLEAR POWER FUTURE",
    art: artTaiwan,
  },
  {
    kicker: "MIDDLE EAST - SAUDI ARABIA",
    band: [0, 90, 160],
    title: "SAUDIS STOP MISSILE AIMED AT RIYADH",
    deck: "HOUTHIS CLAIM STRIKES ON AIRPORT AND ENERGY SITES; THIRD ATTACK IN 72 HOURS",
    art: artRiyadh,
  },
  {
    kicker: "EUROPE - UKRAINE WAR",
    band: [120, 40, 120],
    title: "RECORD DRONE NIGHT OVER RUSSIA",
    deck: "MOSCOW CLAIMS 1,246 DRONES DOWNED; KYIV OFFERS BLACK SEA CEASEFIRE",
    art: artDrones,
  },
  {
    kicker: "OCEANIA - AUSTRALIA",
    band: [0, 110, 110],
    title: "VICTORIA SWEEPS LABOR OUT AFTER 12 YEARS",
    deck: "CONSERVATIVES WIN LANDSLIDE; JESS WILSON TO BECOME PREMIER",
    art: artVictoria,
  },
  {
    kicker: "AFRICA - KENYA",
    band: [150, 90, 10],
    title: "CULT LEADER GUILTY OVER 123 DEATHS",
    deck: "MACKENZIE CONVICTED OF MANSLAUGHTER IN SHAKAHOLA FASTING DEATHS",
    art: artKenya,
  },
];

// ---------------------------------------------------------------------------
// Page furniture: masthead, strapline, 2x3 grid of story panels, ticker.
// ---------------------------------------------------------------------------
function panel(x0: number, y0: number, pw: number, ph: number, s: Story): void {
  box(x0, y0, pw, ph, CARD);
  outline(x0, y0, pw, ph, FRAME, 2);
  // Kicker band
  box(x0 + 2, y0 + 2, pw - 4, 30, s.band);
  drawText(x0 + 14, y0 + 11, s.kicker, 2, WHITE);
  // Artwork strip
  s.art(x0 + 2, y0 + 32, pw - 4, 120);
  // Headline, at most two lines
  for (const [i, ln] of wrap(s.title, 25).slice(0, 2).entries())
    drawText(x0 + 14, y0 + 162 + i * 24, ln, 3, INK);
  // Deck, at most three lines
  for (const [i, ln] of wrap(s.deck, 38).slice(0, 3).entries())
    drawText(x0 + 14, y0 + 212 + i * 15, ln, 2, GREY);
}

function paintPage(): void {
  box(0, 0, W, H, PAPER);
  // Masthead
  box(16, 16, 992, 102, NAVY);
  outline(16, 16, 992, 102, GOLD, 3);
  drawCentred(512, 32, "THE WORLD IN ONE DAY", 5, WHITE);
  drawCentred(512, 80, "SATURDAY 28 NOVEMBER 2026", 3, GOLD);
  // Strapline
  drawCentred(
    512, 130,
    "SIX STORIES THAT DEFINED THE DAY - FROM KUNAR TO MELBOURNE",
    2, [90, 80, 66],
  );
  // Story grid: two columns, three rows
  const pw = 490;
  const ph = 258;
  for (let i = 0; i < STORIES.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    panel(16 + col * (pw + 12), 156 + row * (ph + 8), pw, ph, STORIES[i]);
  }
  // Footer ticker: three more stories of the day
  box(16, 956, 992, 52, NAVY);
  outline(16, 956, 992, 52, GOLD, 2);
  drawCentred(
    512, 972,
    "ALSO: MYANMAR SCHOOL STRIKE KILLS 30 - GERMANY 556BN BUDGET - PALMEIRAS WIN COPA",
    2, GOLD,
  );
}

// ---------------------------------------------------------------------------
// Entry point: paint the page, encode it, write entry.png.
// ---------------------------------------------------------------------------
function main(): void {
  paintPage();
  const png = encodePng();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
