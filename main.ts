// news-image-20261128 — a one-page newspaper front page for 28 November 2026.
//
// Paints a 1024x1024 front page in memory (plain RGB pixels, no images, no
// network) and writes it out as a PNG with a hand-rolled encoder. The only
// dependencies are Node's own fs / path / zlib / url modules.
//
// Run it with:  node main.ts
// Output:       out/entry.png   (1024x1024, deterministic, under 1 MiB)

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Page geometry
// ---------------------------------------------------------------------------

const PAGE_W = 1024;
const PAGE_H = 1024;
const EDGE = 24; // outer margin
const GRID_TOP = 184;
const GRID_GAP = 14;
const CELL_W = 480;
const CELL_H = 245;
const FOOTER_Y = 960;
const FOOTER_H = 40;

// ---------------------------------------------------------------------------
// Palette (plain [red, green, blue] triples)
// ---------------------------------------------------------------------------

const PAPER: [number, number, number] = [253, 248, 238];
const CARD: [number, number, number] = [255, 255, 255];
const INK: [number, number, number] = [18, 18, 18];
const RED: [number, number, number] = [178, 34, 24];
const GREY: [number, number, number] = [120, 116, 108];
const LIGHT_GREY: [number, number, number] = [205, 200, 190];
const NAVY: [number, number, number] = [16, 28, 58];
const SKY: [number, number, number] = [198, 226, 240];
const GOLD: [number, number, number] = [212, 160, 44];
const GREEN: [number, number, number] = [34, 128, 74];
const ORANGE: [number, number, number] = [232, 116, 32];
const YELLOW: [number, number, number] = [244, 196, 66];
const CREAM: [number, number, number] = [245, 235, 205];
const BROWN: [number, number, number] = [122, 90, 60];
const WHITE: [number, number, number] = [255, 255, 255];

type RGB = [number, number, number];

// ---------------------------------------------------------------------------
// Pixel canvas: one flat RGB buffer, row by row.
// ---------------------------------------------------------------------------

const canvas = Buffer.alloc(PAGE_W * PAGE_H * 3);

function paintAll(c: RGB): void {
  for (let i = 0; i < PAGE_W * PAGE_H; i += 1) {
    canvas[i * 3] = c[0];
    canvas[i * 3 + 1] = c[1];
    canvas[i * 3 + 2] = c[2];
  }
}

function putPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= PAGE_W || y >= PAGE_H) return;
  const at = (y * PAGE_W + x) * 3;
  canvas[at] = c[0];
  canvas[at + 1] = c[1];
  canvas[at + 2] = c[2];
}

function fillBox(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(PAGE_W, Math.ceil(x + w));
  const y1 = Math.min(PAGE_H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const at = (yy * PAGE_W + xx) * 3;
      canvas[at] = c[0];
      canvas[at + 1] = c[1];
      canvas[at + 2] = c[2];
    }
  }
}

function frameBox(x: number, y: number, w: number, h: number, c: RGB, t: number): void {
  fillBox(x, y, w, t, c);
  fillBox(x, y + h - t, w, t, c);
  fillBox(x, y, t, h, c);
  fillBox(x + w - t, y, t, h, c);
}

// Straight line by stepping along the longer axis.
function drawLine(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    putPixel(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), c);
  }
}

// Thicker line: draw the same line shifted by one pixel each way.
function drawBoldLine(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  drawLine(x0, y0, x1, y1, c);
  drawLine(x0 + 1, y0, x1 + 1, y1, c);
  drawLine(x0, y0 + 1, x1, y1 + 1, c);
}

function fillDisc(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = Math.floor(cy - r); yy <= Math.ceil(cy + r); yy += 1) {
    for (let xx = Math.floor(cx - r); xx <= Math.ceil(cx + r); xx += 1) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) putPixel(xx, yy, c);
    }
  }
}

function ringDisc(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = Math.floor(cy - r - 1); yy <= Math.ceil(cy + r + 1); yy += 1) {
    for (let xx = Math.floor(cx - r - 1); xx <= Math.ceil(cx + r + 1); xx += 1) {
      const d = Math.sqrt((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy));
      if (Math.abs(d - r) <= 1.1) putPixel(xx, yy, c);
    }
  }
}

function fillTriangle(
  ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: RGB,
): void {
  const minX = Math.floor(Math.min(ax, bx, cx));
  const maxX = Math.ceil(Math.max(ax, bx, cx));
  const minY = Math.floor(Math.min(ay, by, cy));
  const maxY = Math.ceil(Math.max(ay, by, cy));
  const sign = (px: number, py: number, qx: number, qy: number, rx: number, ry: number): number =>
    (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
  for (let yy = minY; yy <= maxY; yy += 1) {
    for (let xx = minX; xx <= maxX; xx += 1) {
      const d1 = sign(xx, yy, ax, ay, bx, by);
      const d2 = sign(xx, yy, bx, by, cx, cy);
      const d3 = sign(xx, yy, cx, cy, ax, ay);
      const neg = d1 < 0 || d2 < 0 || d3 < 0;
      const pos = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(neg && pos)) putPixel(xx, yy, c);
    }
  }
}

// A spiky blast: straight rays out of a centre plus a bright core.
function burst(cx: number, cy: number, outer: number, rays: number, c: RGB, core: RGB): void {
  for (let k = 0; k < rays; k += 1) {
    const a = (k / rays) * Math.PI * 2;
    const len = k % 2 === 0 ? outer : outer * 0.55;
    drawBoldLine(cx, cy, Math.round(cx + Math.cos(a) * len), Math.round(cy + Math.sin(a) * len), c);
  }
  fillDisc(cx, cy, Math.round(outer * 0.42), core);
  fillDisc(cx, cy, Math.round(outer * 0.22), c);
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font. Each glyph is seven rows of five cells, '#' = ink.
// Only capitals are drawn; incoming text is upper-cased first.
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.#...'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.....', '.....', '.....', '.....', '.....'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '%': ['#...#', '#..#.', '...#.', '..#..', '.#...', '#..#.', '#...#'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '•': ['.....', '..#..', '.###.', '.###.', '.###.', '..#..', '.....'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '*': ['.....', '..#..', '#.#.#', '.###.', '#.#.#', '..#..', '.....'],
};

const ADVANCE = 6; // glyph width (5) + 1 column of breathing room

function glyphWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return text.length * ADVANCE * scale - scale;
}

function drawGlyph(ch: string, x: number, y: number, scale: number, c: RGB, bold: boolean): void {
  const rows = GLYPHS[ch];
  if (!rows) return;
  for (let r = 0; r < 7; r += 1) {
    for (let col = 0; col < 5; col += 1) {
      if (rows[r][col] !== '#') continue;
      fillBox(x + col * scale, y + r * scale, scale, scale, c);
      if (bold) fillBox(x + col * scale + 1, y + r * scale, scale, scale, c);
    }
  }
}

function drawText(text: string, x: number, y: number, scale: number, c: RGB, bold = false): void {
  const upper = text.toUpperCase();
  let cursor = x;
  for (const ch of upper) {
    drawGlyph(ch, cursor, y, scale, c, bold);
    cursor += ADVANCE * scale;
  }
}

function drawTextCentred(text: string, cx: number, y: number, scale: number, c: RGB, bold = false): void {
  const w = glyphWidth(text.toUpperCase(), scale);
  drawText(text, Math.round(cx - w / 2), y, scale, c, bold);
}

// Greedy word wrap: returns lines that fit inside maxWidth pixels.
function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.toUpperCase().split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const trial = current === '' ? word : `${current} ${word}`;
    if (glyphWidth(trial, scale) <= maxWidth || current === '') {
      current = trial;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== '') lines.push(current);
  return lines;
}

// ---------------------------------------------------------------------------
// The six stories.
// ---------------------------------------------------------------------------

interface Story {
  kicker: string;
  headline: string;
  deck: string;
  caption: string;
  scene: number;
}

const STORIES: Story[] = [
  {
    kicker: 'AFGHANISTAN',
    headline: 'BLAST BESIDE SCHOOL KILLS 7 PUPILS',
    deck: 'An explosives depot beside a school detonates during lessons.',
    caption: 'KUNAR PROVINCE',
    scene: 1,
  },
  {
    kicker: 'TAIWAN',
    headline: 'KMT HOLDS TAIPEI IN LOCAL VOTE',
    deck: 'Nuclear referendum passes as China flies 33 jets and sails 8 ships.',
    caption: 'TAIPEI',
    scene: 2,
  },
  {
    kicker: 'SAUDI ARABIA',
    headline: 'RIYADH INTERCEPTS HOUTHI MISSILE',
    deck: 'A third weapon type is stopped in 72 hours as air defences hold.',
    caption: 'RIYADH',
    scene: 3,
  },
  {
    kicker: 'UKRAINE WAR',
    headline: 'RECORD DRONE NIGHT OVER RUSSIA',
    deck: 'Moscow claims 1,246 drones downed while Kyiv offers a Black Sea truce.',
    caption: 'BLACK SEA',
    scene: 4,
  },
  {
    kicker: 'AUSTRALIA',
    headline: 'VICTORIA SWINGS IN LANDSLIDE',
    deck: 'Conservatives end 12 years of Labor as Jess Wilson prepares to lead.',
    caption: 'MELBOURNE',
    scene: 5,
  },
  {
    kicker: 'KENYA',
    headline: 'CULT LEADER GUILTY OVER 123 DEATHS',
    deck: 'Paul Mackenzie is convicted over the deaths of 123 Shakahola followers.',
    caption: 'SHAKAHOLA',
    scene: 6,
  },
];

const TICKER =
  'MYANMAR SCHOOL AIRSTRIKE KILLS 30  •  GERMANY PASSES RECORD EUR 556BN BUDGET  •  PALMEIRAS WIN COPA LIBERTADORES 1-0';

// ---------------------------------------------------------------------------
// Drawn scenes. Each one fills a small plaque (sx, sy, w, h) with flat shapes.
// ---------------------------------------------------------------------------

function sceneKunar(sx: number, sy: number, w: number, h: number): void {
  fillBox(sx, sy, w, h, [250, 214, 165]);
  fillBox(sx, sy + h - 22, w, 22, BROWN);
  // Schoolhouse, left of centre.
  fillBox(sx + 52, sy + 44, 150, 30, CREAM);
  fillTriangle(sx + 44, sy + 44, sx + 210, sy + 44, sx + 127, sy + 20, RED);
  fillBox(sx + 66, sy + 54, 18, 14, SKY);
  fillBox(sx + 100, sy + 54, 18, 14, SKY);
  fillBox(sx + 134, sy + 54, 18, 14, SKY);
  fillBox(sx + 168, sy + 54, 20, 20, INK);
  // Blast above the roof, with drifting smoke.
  burst(sx + 300, sy + 34, 26, 10, ORANGE, YELLOW);
  fillDisc(sx + 268, sy + 22, 10, [150, 146, 140]);
  fillDisc(sx + 330, sy + 18, 12, [150, 146, 140]);
  fillDisc(sx + 356, sy + 30, 8, [178, 174, 168]);
  ringDisc(sx + 300, sy + 34, 38, [120, 116, 108]);
}

function sceneTaiwan(sx: number, sy: number, w: number, h: number): void {
  fillBox(sx, sy, w, h, SKY);
  fillBox(sx, sy + h - 18, w, 18, [96, 164, 110]);
  // Ballot box with a paper slip.
  fillBox(sx + 48, sy + 46, 84, 34, WHITE);
  frameBox(sx + 48, sy + 46, 84, 34, INK, 2);
  fillBox(sx + 74, sy + 42, 32, 8, INK);
  fillBox(sx + 84, sy + 26, 12, 18, WHITE);
  frameBox(sx + 84, sy + 26, 12, 18, INK, 1);
  drawText('VOTE', sx + 62, sy + 60, 1, RED, true);
  // Jet silhouette, top right.
  drawBoldLine(sx + 300, sy + 22, sx + 380, sy + 22, INK);
  fillTriangle(sx + 330, sy + 22, sx + 356, sy + 10, sx + 356, sy + 22, INK);
  fillTriangle(sx + 330, sy + 22, sx + 356, sy + 34, sx + 356, sy + 22, INK);
  fillTriangle(sx + 380, sy + 22, sx + 400, sy + 14, sx + 400, sy + 30, INK);
  // Warship on the water, bottom right.
  fillBox(sx + 296, sy + 66, 96, 10, [40, 48, 60]);
  fillTriangle(sx + 296, sy + 66, sx + 392, sy + 66, sx + 392, sy + 76, [40, 48, 60]);
  fillBox(sx + 330, sy + 50, 6, 16, [40, 48, 60]);
  fillBox(sx + 330, sy + 46, 22, 5, [40, 48, 60]);
  drawLine(sx + 240, sy + 82, sx + 420, sy + 82, [31, 80, 140]);
  drawLine(sx + 250, sy + 88, sx + 410, sy + 88, [31, 80, 140]);
}

function sceneRiyadh(sx: number, sy: number, w: number, h: number): void {
  fillBox(sx, sy, w, h, [58, 52, 96]);
  fillDisc(sx + 392, sy + 18, 11, [232, 220, 190]);
  // Skyline with lit windows.
  const towers: Array<[number, number, number]> = [
    [36, 34, 26],
    [76, 48, 20],
    [110, 30, 24],
    [150, 54, 18],
    [330, 40, 22],
    [366, 52, 18],
  ];
  for (const [tx, th, tw] of towers) {
    fillBox(sx + tx, sy + h - 18 - th, tw, th, [28, 26, 48]);
    fillBox(sx + tx + 5, sy + h - 18 - th + 8, 4, 5, YELLOW);
    fillBox(sx + tx + 5, sy + h - 18 - th + 20, 4, 5, YELLOW);
  }
  // Dome and minaret in the middle.
  fillBox(sx + 196, sy + 52, 60, 26, [212, 160, 44]);
  fillDisc(sx + 226, sy + 52, 30, GOLD);
  fillBox(sx + 268, sy + 26, 8, 52, [28, 26, 48]);
  fillDisc(sx + 272, sy + 24, 5, GOLD);
  // Interceptor streak meeting the incoming missile in a flash.
  drawBoldLine(sx + 120, sy + 84, sx + 330, sy + 16, WHITE);
  burst(sx + 332, sy + 14, 16, 8, YELLOW, WHITE);
  fillDisc(sx + 352, sy + 10, 4, RED);
}

function sceneDrones(sx: number, sy: number, w: number, h: number): void {
  fillBox(sx, sy, w, h, NAVY);
  // Fixed stars.
  const stars: Array<[number, number]> = [
    [30, 12], [90, 24], [150, 10], [220, 26], [280, 12], [350, 22], [410, 10], [60, 40], [190, 44],
  ];
  for (const [px, py] of stars) fillBox(sx + px, sy + py, 2, 2, WHITE);
  // Radar arcs tucked inside the plaque, upper left.
  ringDisc(sx + 48, sy + 48, 20, [90, 160, 120]);
  ringDisc(sx + 48, sy + 48, 34, [90, 160, 120]);
  drawLine(sx + 48, sy + 48, sx + 92, sy + 16, [90, 160, 120]);
  // Drones: little crosses with four rotor dots.
  const drones: Array<[number, number]> = [
    [120, 30], [200, 52], [280, 26], [330, 56], [380, 34], [240, 78],
  ];
  for (const [dx, dy] of drones) {
    drawBoldLine(sx + dx - 7, sy + dy, sx + dx + 7, sy + dy, WHITE);
    drawBoldLine(sx + dx, sy + dy - 7, sx + dx, sy + dy + 7, WHITE);
    fillDisc(sx + dx - 8, sy + dy - 8, 2, YELLOW);
    fillDisc(sx + dx + 8, sy + dy - 8, 2, YELLOW);
    fillDisc(sx + dx - 8, sy + dy + 8, 2, YELLOW);
    fillDisc(sx + dx + 8, sy + dy + 8, 2, YELLOW);
  }
  burst(sx + 150, sy + 66, 13, 8, ORANGE, YELLOW);
}

function sceneVictoria(sx: number, sy: number, w: number, h: number): void {
  fillBox(sx, sy, w, h, [214, 235, 244]);
  // Rising sun, top right.
  fillDisc(sx + 386, sy + 26, 20, GOLD);
  drawLine(sx + 386, sy + 2, sx + 386, sy + 8, GOLD);
  drawLine(sx + 360, sy + 10, sx + 366, sy + 14, GOLD);
  drawLine(sx + 412, sy + 10, sx + 406, sy + 14, GOLD);
  fillBox(sx, sy + h - 16, w, 16, [120, 170, 110]);
  // Parliament house with columns and a flag.
  fillBox(sx + 60, sy + 40, 170, 40, CREAM);
  frameBox(sx + 60, sy + 40, 170, 40, INK, 2);
  fillTriangle(sx + 52, sy + 40, sx + 238, sy + 40, sx + 145, sy + 18, [150, 60, 50]);
  for (let i = 0; i < 5; i += 1) {
    fillBox(sx + 76 + i * 30, sy + 48, 10, 32, [210, 196, 160]);
  }
  fillBox(sx + 145, sy + 4, 3, 16, INK);
  fillTriangle(sx + 148, sy + 4, sx + 172, sy + 8, sx + 148, sy + 12, RED);
  // Big green tick for the landslide result.
  drawBoldLine(sx + 280, sy + 62, sx + 308, sy + 82, GREEN);
  drawBoldLine(sx + 308, sy + 82, sx + 360, sy + 30, GREEN);
  drawBoldLine(sx + 280, sy + 66, sx + 308, sy + 86, GREEN);
  drawBoldLine(sx + 308, sy + 86, sx + 360, sy + 34, GREEN);
}

function sceneKenya(sx: number, sy: number, w: number, h: number): void {
  fillBox(sx, sy, w, h, [238, 220, 180]);
  fillBox(sx, sy + h - 16, w, 16, [150, 120, 80]);
  // Courthouse with columns.
  fillBox(sx + 52, sy + 38, 150, 42, [232, 214, 178]);
  frameBox(sx + 52, sy + 38, 150, 42, INK, 2);
  fillTriangle(sx + 44, sy + 38, sx + 210, sy + 38, sx + 127, sy + 16, BROWN);
  for (let i = 0; i < 4; i += 1) {
    fillBox(sx + 66 + i * 34, sy + 46, 10, 34, [200, 178, 138]);
  }
  // Scales of justice on the right.
  drawBoldLine(sx + 320, sy + 18, sx + 320, sy + 78, INK);
  drawBoldLine(sx + 272, sy + 30, sx + 368, sy + 30, INK);
  drawLine(sx + 282, sy + 30, sx + 272, sy + 56, INK);
  drawLine(sx + 282, sy + 30, sx + 292, sy + 56, INK);
  fillTriangle(sx + 268, sy + 56, sx + 296, sy + 56, sx + 282, sy + 66, GOLD);
  drawLine(sx + 358, sy + 30, sx + 348, sy + 56, INK);
  drawLine(sx + 358, sy + 30, sx + 368, sy + 56, INK);
  fillTriangle(sx + 344, sy + 56, sx + 372, sy + 56, sx + 358, sy + 66, GOLD);
  fillDisc(sx + 320, sy + 16, 5, GOLD);
}

function drawScene(id: number, sx: number, sy: number, w: number, h: number): void {
  if (id === 1) sceneKunar(sx, sy, w, h);
  else if (id === 2) sceneTaiwan(sx, sy, w, h);
  else if (id === 3) sceneRiyadh(sx, sy, w, h);
  else if (id === 4) sceneDrones(sx, sy, w, h);
  else if (id === 5) sceneVictoria(sx, sy, w, h);
  else sceneKenya(sx, sy, w, h);
}

// ---------------------------------------------------------------------------
// One story card: kicker, headline, deck, then its drawn scene.
// ---------------------------------------------------------------------------

function drawStoryCard(story: Story, cx: number, cy: number): void {
  fillBox(cx, cy, CELL_W, CELL_H, CARD);
  frameBox(cx, cy, CELL_W, CELL_H, INK, 2);

  const innerX = cx + 14;
  const innerW = CELL_W - 28;

  drawText(story.kicker, innerX, cy + 13, 1, RED, true);

  const headLines = wrapText(story.headline, innerW, 2);
  let y = cy + 32;
  for (const line of headLines.slice(0, 2)) {
    drawText(line, innerX, y, 2, INK, true);
    y += 18;
  }

  const deckLines = wrapText(story.deck, innerW, 1);
  y += 4;
  for (const line of deckLines.slice(0, 2)) {
    drawText(line, innerX, y, 1, INK, false);
    y += 11;
  }

  const sceneY = cy + CELL_H - 14 - 96;
  fillBox(innerX, sceneY - 10, innerW, 1, LIGHT_GREY);
  drawScene(story.scene, innerX, sceneY, innerW, 96);
  frameBox(innerX, sceneY, innerW, 96, INK, 1);

  // Caption tag tucked into the scene's lower-left corner.
  const capW = glyphWidth(story.caption, 1) + 12;
  fillBox(innerX + 6, sceneY + 96 - 19, capW, 13, INK);
  drawText(story.caption, innerX + 12, sceneY + 96 - 17, 1, WHITE, false);
}

// ---------------------------------------------------------------------------
// Masthead, grid and footer ticker.
// ---------------------------------------------------------------------------

function drawMasthead(): void {
  drawTextCentred('THE WORLD TODAY', PAGE_W / 2, 28, 6, INK, true);
  fillBox(EDGE + 24, 82, PAGE_W - 2 * (EDGE + 24), 4, RED);
  drawTextCentred('SATURDAY 28 NOVEMBER 2026', PAGE_W / 2, 96, 3, INK, true);
  drawTextCentred(
    'SIX STORIES THAT SHAPED THE DAY - IN ONE PAGE',
    PAGE_W / 2,
    130,
    1,
    GREY,
    false,
  );
  fillBox(EDGE + 24, 152, PAGE_W - 2 * (EDGE + 24), 2, INK);
  fillBox(EDGE + 24, 157, PAGE_W - 2 * (EDGE + 24), 1, INK);
}

function drawGrid(): void {
  for (let i = 0; i < STORIES.length; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = EDGE + col * (CELL_W + GRID_GAP);
    const cy = GRID_TOP + row * (CELL_H + GRID_GAP);
    drawStoryCard(STORIES[i], cx, cy);
  }
}

function drawTicker(): void {
  fillBox(EDGE, FOOTER_Y, PAGE_W - 2 * EDGE, FOOTER_H, INK);
  fillBox(EDGE, FOOTER_Y, 108, FOOTER_H, RED);
  drawText('LATEST', EDGE + 22, FOOTER_Y + 13, 2, WHITE, true);
  const textX = EDGE + 108 + 14;
  const restW = PAGE_W - EDGE - textX;
  const tw = glyphWidth(TICKER, 1);
  const startX = textX + Math.max(0, Math.floor((restW - tw) / 2));
  drawText(TICKER, startX, FOOTER_Y + 16, 1, WHITE, false);
}

// ---------------------------------------------------------------------------
// Minimal PNG writer: CRC32, chunk framing, zlib deflate, filter 0 rows.
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  const crcInput = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  out.writeUInt32BE(crc32(crcInput), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(PAGE_W, 0);
  ihdr.writeUInt32BE(PAGE_H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowBytes = PAGE_W * 3;
  const raw = Buffer.alloc(PAGE_H * (rowBytes + 1));
  for (let y = 0; y < PAGE_H; y += 1) {
    raw[y * (rowBytes + 1)] = 0; // filter: none
    canvas.copy(raw, y * (rowBytes + 1) + 1, y * rowBytes, (y + 1) * rowBytes);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Build the page and write it out.
// ---------------------------------------------------------------------------

function main(): void {
  paintAll(PAPER);
  frameBox(10, 10, PAGE_W - 20, PAGE_H - 20, INK, 2);
  drawMasthead();
  drawGrid();
  drawTicker();

  const here = path.dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? path.join(here, 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'entry.png');
  const png = encodePng();
  fs.writeFileSync(outPath, png);
  console.log(`WROTE ${outPath} ${PAGE_W}x${PAGE_H} ${png.length} bytes`);
}

main();
