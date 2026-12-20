// Clicker Battle art: bold cartoon platypus icons and the giant egg.
// Everything is drawn once into offscreen canvases (100x100 design space, scaled) and cached.
// No filter / shadowBlur anywhere; callers drawImage the cached canvases.

import type { Path } from '../data/upgrades';

type Ctx = CanvasRenderingContext2D;
type IconKey = Path | 'egg' | 'gold' | `power:${string}`;

const INK = '#2b1d14';
const LW = 5.5; // outline width in the 100-unit design space (~1/16 to 1/18 of the icon)
const BROWN = '#b0763f';
const TAIL = '#7a4c25';
const BILL = '#3d5a80';
const FEET = '#e8a04a';
const CREAM = '#fff3dc';
const GOLD = '#ffd23f';
const GOLD_DK = '#f4a300';

// ---------------------------------------------------------------- caches

const iconCache = new Map<string, HTMLCanvasElement>();
const urlCache = new Map<string, string>();
const eggCache = new Map<string, HTMLCanvasElement>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w));
  cv.height = Math.max(1, Math.ceil(h));
  const ctx = cv.getContext('2d');
  if (!ctx) throw new Error('2d canvas unavailable');
  return [cv, ctx];
}

function icon(key: string, size: number, draw: (c: Ctx) => void): HTMLCanvasElement {
  const k = key + '@' + size;
  const hit = iconCache.get(k);
  if (hit) return hit;
  const [cv, c] = makeCanvas(size, size);
  c.scale(size / 100, size / 100);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = INK;
  c.lineWidth = LW;
  draw(c);
  iconCache.set(k, cv);
  return cv;
}

function urlOf(key: string, cv: HTMLCanvasElement): string {
  const hit = urlCache.get(key);
  if (hit) return hit;
  const u = cv.toDataURL('image/png');
  urlCache.set(key, u);
  return u;
}

// ---------------------------------------------------------------- primitives

function fs(c: Ctx, fill: string): void {
  c.fillStyle = fill;
  c.fill();
  c.stroke();
}

function ell(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0, stroke = true): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) c.stroke();
}

function circ(c: Ctx, x: number, y: number, r: number, fill: string, stroke = true): void {
  ell(c, x, y, r, r, fill, 0, stroke);
}

function poly(c: Ctx, pts: number[], fill: string, stroke = true): void {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) c.stroke();
}

function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, stroke = true): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) c.stroke();
}

function line(c: Ctx, x1: number, y1: number, x2: number, y2: number, color = INK, w = LW): void {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
  c.restore();
}

/** a union of circles with one shared outline (clouds, splats, blobs) */
function blob(c: Ctx, circles: number[][], fill: string): void {
  c.save();
  c.lineWidth = LW * 2;
  for (const [x, y, r] of circles) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); }
  c.fillStyle = fill;
  for (const [x, y, r] of circles) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  c.restore();
}

function star4(c: Ctx, x: number, y: number, r: number, fill: string, outline = false): void {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.closePath();
  c.fillStyle = fill;
  if (outline) { c.save(); c.lineWidth = 2.5; c.stroke(); c.restore(); }
  c.fill();
}

/** egg outline path: taller than wide, narrower top, centred on (cx, cy) */
function eggPath(c: Ctx, cx: number, cy: number, w: number, h: number): void {
  const t = cy - h / 2, b = cy + h / 2, hw = w / 2;
  c.beginPath();
  c.moveTo(cx, t);
  c.bezierCurveTo(cx + hw * 0.72, t, cx + hw, cy - h * 0.06, cx + hw, cy + h * 0.13);
  c.bezierCurveTo(cx + hw, cy + h * 0.38, cx + hw * 0.56, b, cx, b);
  c.bezierCurveTo(cx - hw * 0.56, b, cx - hw, cy + h * 0.38, cx - hw, cy + h * 0.13);
  c.bezierCurveTo(cx - hw, cy - h * 0.06, cx - hw * 0.72, t, cx, t);
  c.closePath();
}

/** a small outlined egg with a flat shade crescent and a shine */
function miniEgg(c: Ctx, cx: number, cy: number, w: number, h: number, fill: string, shade: string): void {
  eggPath(c, cx, cy, w, h);
  c.fillStyle = shade;
  c.fill();
  c.save();
  eggPath(c, cx, cy, w, h);
  c.clip();
  eggPath(c, cx - w * 0.08, cy - h * 0.05, w * 0.92, h * 0.94);
  c.fillStyle = fill;
  c.fill();
  c.restore();
  ell(c, cx - w * 0.2, cy - h * 0.18, w * 0.09, h * 0.14, '#ffffff', -0.4, false);
  eggPath(c, cx, cy, w, h);
  c.stroke();
}

function footprint(c: Ctx, x: number, y: number, s: number, color: string): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = color;
  c.beginPath(); c.ellipse(0, 0, 10, 12, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(-11, -16, 4.5, 6.5, -0.3, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(0, -20, 4.5, 6.5, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(11, -16, 4.5, 6.5, 0.3, 0, Math.PI * 2); c.fill();
  c.restore();
}

// ---------------------------------------------------------------- the platypus

interface Plat {
  body?: string;
  tail?: string;
  bill?: string;
  feet?: string;
  eye?: 'dot' | 'none';
  /** extra drawing in the platypus' local coords, before the head (behind the head) */
  behind?: (c: Ctx) => void;
  /** extra drawing in local coords after everything (hats, glasses...) */
  front?: (c: Ctx) => void;
}

/**
 * Side-view platypus facing right. Local coords (from the style sample): body centred (0,20) rx70 ry48,
 * head (35,-25) r38, bill to x~115, tail to x~-125, feet at y~62. Spans roughly x -125..115, y -65..72.
 */
function platypus(c: Ctx, x: number, y: number, s: number, o: Plat = {}): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineWidth = LW / s;
  const body = o.body ?? BROWN;
  // feet
  ell(c, -32, 62, 24, 12, o.feet ?? FEET);
  ell(c, 34, 62, 24, 12, o.feet ?? FEET);
  // flat beaver tail
  c.beginPath();
  c.moveTo(-60, 22);
  c.bezierCurveTo(-95, 8, -128, 22, -128, 40);
  c.bezierCurveTo(-118, 58, -84, 54, -55, 46);
  c.closePath();
  fs(c, o.tail ?? TAIL);
  ell(c, 0, 20, 70, 48, body);
  if (o.behind) o.behind(c);
  circ(c, 35, -25, 38, body);
  // duck bill
  c.beginPath();
  c.moveTo(58, -32);
  c.quadraticCurveTo(108, -42, 118, -20);
  c.quadraticCurveTo(112, -2, 60, -8);
  c.closePath();
  fs(c, o.bill ?? BILL);
  // nostril
  ell(c, 100, -27, 4, 2.5, INK, 0, false);
  if (o.eye !== 'none') {
    circ(c, 45, -36, 8, INK, false);
    circ(c, 48, -39, 3, '#ffffff', false);
  }
  if (o.front) o.front(c);
  c.restore();
}

// ---------------------------------------------------------------- props

function flipperShape(c: Ctx, fill: string, toe: string): void {
  // webbing
  c.beginPath();
  c.moveTo(-10, 30);
  c.quadraticCurveTo(-30, 6, -32, -26);
  c.quadraticCurveTo(-15, -14, 0, -38);
  c.quadraticCurveTo(15, -14, 32, -26);
  c.quadraticCurveTo(30, 6, 10, 30);
  c.quadraticCurveTo(0, 38, -10, 30);
  c.closePath();
  fs(c, fill);
  // toe ridges
  c.save();
  c.strokeStyle = toe;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-4, 22); c.lineTo(-26, -20);
  c.moveTo(0, 20); c.lineTo(0, -30);
  c.moveTo(4, 22); c.lineTo(26, -20);
  c.stroke();
  c.restore();
  // claws
  ell(c, -33, -29, 4, 6, '#f6ead2', -0.6);
  ell(c, 0, -42, 4, 6, '#f6ead2');
  ell(c, 33, -29, 4, 6, '#f6ead2', 0.6);
}

function spurShape(c: Ctx, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineWidth = LW / s;
  c.beginPath();
  c.moveTo(-14, 30);
  c.quadraticCurveTo(-16, -6, 18, -40);
  c.quadraticCurveTo(10, 0, 14, 30);
  c.closePath();
  fs(c, '#f1e6c8');
  rrect(c, -20, 26, 40, 14, 6, '#e63946');
  c.restore();
}

function bolt(c: Ctx, x: number, y: number, s: number, fill: string): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineWidth = LW / s;
  poly(c, [-4, -30, 14, -30, 4, -6, 16, -6, -10, 32, -2, 4, -14, 4], fill);
  c.restore();
}

function tagShape(c: Ctx, fill: string): void {
  c.save();
  c.translate(50, 50);
  c.rotate(-0.6);
  poly(c, [-38, 0, -20, -20, 36, -20, 36, 20, -20, 20], fill);
  circ(c, -18, 0, 6, '#fff3dc');
  c.restore();
}

// ---------------------------------------------------------------- buildings

const BUILDING_DRAW: ((c: Ctx) => void)[] = [
  // 0 Webbed Flipper
  (c) => {
    line(c, 8, 34, 22, 34, '#ffffff', 5);
    line(c, 4, 50, 20, 50, '#ffffff', 5);
    line(c, 8, 66, 22, 66, '#ffffff', 5);
    c.save();
    c.translate(58, 58);
    c.rotate(0.3);
    c.scale(0.9, 0.9);
    rrect(c, -9, 28, 18, 18, 6, BROWN);
    flipperShape(c, FEET, '#c4741f');
    c.restore();
  },
  // 1 Nana Platypus
  (c) => {
    platypus(c, 56, 52, 0.34, {
      front: (p) => {
        circ(p, 15, -68, 18, '#d9d4cc'); // bun
        p.save(); p.strokeStyle = '#a9a39a'; p.lineWidth = 4 / 0.34;
        p.beginPath(); p.arc(15, -68, 8, 0, Math.PI * 1.5); p.stroke(); p.restore();
        p.save(); p.fillStyle = 'rgba(255,255,255,0.35)';
        p.beginPath(); p.arc(46, -36, 17, 0, Math.PI * 2); p.fill(); p.stroke();
        p.restore();
      },
    });
    // knitting: yarn ball + needles
    line(c, 30, 70, 50, 46, '#8d99ae', 4);
    line(c, 40, 74, 56, 48, '#8d99ae', 4);
    circ(c, 26, 80, 12, '#ff6fa8');
    c.save(); c.strokeStyle = '#c2457a'; c.lineWidth = 2.5;
    c.beginPath(); c.arc(26, 80, 7, 0.4, 2.6); c.stroke(); c.beginPath(); c.arc(26, 80, 7, 3.6, 5.6); c.stroke();
    c.restore();
  },
  // 2 Riverbank Burrow
  (c) => {
    c.beginPath();
    c.moveTo(4, 92);
    c.bezierCurveTo(10, 28, 90, 28, 96, 92);
    c.closePath();
    fs(c, '#6fbf4a');
    poly(c, [18, 50, 22, 40, 26, 50], '#4f9a30');
    poly(c, [74, 46, 78, 36, 82, 46], '#4f9a30');
    ell(c, 50, 70, 27, 21, '#2b1d14');
    // head peeking out of the hole
    c.beginPath();
    c.moveTo(56, 58); c.quadraticCurveTo(80, 52, 86, 64); c.quadraticCurveTo(80, 74, 56, 70); c.closePath();
    fs(c, BILL);
    circ(c, 44, 68, 17, '#b0763f');
    circ(c, 50, 61, 4, INK, false);
    circ(c, 51.5, 59.5, 1.5, '#ffffff', false);
    // front lip of the mound covers the bottom of the head
    c.beginPath();
    c.moveTo(16, 92); c.quadraticCurveTo(22, 78, 50, 78); c.quadraticCurveTo(78, 78, 84, 92); c.closePath();
    c.fillStyle = '#6fbf4a'; c.fill();
    c.beginPath(); c.moveTo(22, 82); c.quadraticCurveTo(50, 74, 78, 82); c.stroke();
    c.beginPath(); c.moveTo(4, 92); c.lineTo(96, 92); c.stroke();
  },
  // 3 Creek Dam
  (c) => {
    rrect(c, 6, 22, 88, 50, 10, '#4aa3d8');
    c.save(); c.strokeStyle = '#bfe6ff'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(16, 34); c.quadraticCurveTo(22, 30, 28, 34); c.moveTo(66, 30); c.quadraticCurveTo(72, 26, 78, 30); c.stroke();
    c.restore();
    for (let row = 0; row < 3; row++) {
      const y = 52 + row * 13;
      const off = row % 2 ? 8 : 0;
      for (let i = 0; i < 2; i++) {
        const x = 8 + off + i * 42;
        rrect(c, x, y, 40, 12, 6, '#9b6b3b');
        circ(c, x + 34, y + 6, 4, '#d9a066');
      }
    }
    platypus(c, 48, 38, 0.2);
  },
  // 4 Egg Hatchery
  (c) => {
    rrect(c, 4, 78, 92, 12, 6, '#8d99ae');
    circ(c, 14, 84, 3, INK, false); circ(c, 50, 84, 3, INK, false); circ(c, 86, 84, 3, INK, false);
    miniEgg(c, 62, 66, 16, 20, CREAM, '#ead2a8');
    miniEgg(c, 84, 66, 16, 20, CREAM, '#ead2a8');
    platypus(c, 34, 50, 0.27, {
      front: (p) => {
        p.beginPath(); p.arc(32, -56, 34, Math.PI, 0); p.closePath(); fs(p, '#ffcc33');
        p.beginPath(); p.roundRect(-8, -62, 82, 12, 6); fs(p, '#ffcc33');
      },
    });
  },
  // 5 Billabong Bank
  (c) => {
    rrect(c, 54, 62, 40, 26, 4, '#2e8b57');
    circ(c, 74, 75, 8, '#7fd6a0');
    platypus(c, 46, 56, 0.33, {
      front: (p) => {
        p.beginPath(); p.roundRect(-10, -72, 86, 14, 6); fs(p, INK);
        p.beginPath(); p.roundRect(6, -128, 54, 60, 6); fs(p, INK);
        p.save(); p.fillStyle = '#e63946'; p.fillRect(8, -84, 50, 10); p.restore();
        p.save(); p.lineWidth = 5 / 0.33; p.strokeStyle = '#ffd23f';
        p.beginPath(); p.arc(46, -36, 15, 0, Math.PI * 2); p.stroke();
        p.beginPath(); p.moveTo(46, -21); p.lineTo(40, 20); p.stroke();
        p.restore();
      },
    });
  },
  // 6 Electro-Bill Lab
  (c) => {
    platypus(c, 40, 56, 0.33, {
      front: (p) => {
        p.beginPath(); p.moveTo(-3, -44); p.lineTo(70, -36); p.lineWidth = 12 / 0.33; p.strokeStyle = INK; p.stroke();
        p.lineWidth = LW / 0.33;
        circ(p, 46, -36, 18, '#5ad1ff');
        circ(p, 51, -41, 5, '#ffffff', false);
      },
    });
    bolt(c, 84, 44, 0.85, '#5ad1ff');
    star4(c, 88, 18, 6, '#ffffff');
  },
  // 7 Venom Spur Dojo
  (c) => {
    c.save(); c.translate(26, 80); c.rotate(-1.2); spurShape(c, 0, -8, 0.4); c.restore();
    platypus(c, 50, 54, 0.33, {
      body: '#a0522d',
      tail: '#6b3418',
      front: (p) => {
        // raised front arm (karate chop)
        ell(p, 20, 14, 34, 14, '#a0522d', -1.1);
        p.beginPath(); p.roundRect(-4, -58, 78, 14, 6); fs(p, '#e63946');
        p.beginPath(); p.moveTo(-2, -52); p.lineTo(-40, -64); p.lineTo(-34, -44); p.closePath(); fs(p, '#e63946');
      },
    });
  },
  // 8 Platypus Parliament
  (c) => {
    poly(c, [12, 30, 50, 8, 88, 30], '#efe6d6');
    rrect(c, 12, 30, 76, 8, 2, '#efe6d6');
    for (let i = 0; i < 4; i++) rrect(c, 17 + i * 18, 38, 10, 30, 2, '#efe6d6');
    platypus(c, 52, 64, 0.3, {
      front: (p) => {
        p.save();
        p.beginPath(); p.ellipse(0, 20, 70, 48, 0, 0, Math.PI * 2); p.clip();
        p.beginPath(); p.moveTo(-40, -40); p.lineTo(-10, -40); p.lineTo(50, 80); p.lineTo(20, 80); p.closePath();
        fs(p, '#7b2cbf');
        p.restore();
        poly(p, [0, -58, 0, -98, 18, -78, 35, -106, 52, -78, 70, -98, 70, -58], '#ffd23f');
      },
    });
  },
  // 9 Mecha-Platypus
  (c) => {
    line(c, 62, 22, 66, 8, INK, 4);
    circ(c, 66, 8, 4.5, '#ef8354');
    platypus(c, 46, 56, 0.33, {
      body: '#8d99ae', tail: '#5c677d', bill: '#6c757d', feet: '#5c677d', eye: 'none',
      behind: (p) => {
        const rivets = [[-40, 0], [-20, -12], [0, -16], [20, -12], [-30, 40], [0, 50], [30, 40]];
        for (const [x, y] of rivets) circ(p, x, y, 6, '#d6dde6', false);
        p.beginPath(); p.moveTo(-60, 22); p.lineTo(60, 22); p.stroke();
      },
      front: (p) => {
        circ(p, 46, -36, 13, '#ef8354');
        circ(p, 46, -36, 6, '#ffe8a0', false);
        circ(p, 14, -42, 5, '#d6dde6', false);
        circ(p, 18, -10, 5, '#d6dde6', false);
      },
    });
  },
  // 10 Omniscient Platypus
  (c) => {
    const sp = [[12, 20, 8], [84, 14, 9], [90, 72, 6], [10, 60, 6], [34, 8, 5]];
    for (const [x, y, r] of sp) star4(c, x, y, r, '#ffd23f', true);
    platypus(c, 46, 58, 0.33, {
      body: '#5f4bb6', tail: '#3f2f86', bill: '#8fb3ff', feet: '#ffd23f',
      front: (p) => {
        ell(p, 24, -52, 26, 17, '#ffffff');
        circ(p, 24, -52, 11, '#5ad1ff', false);
        circ(p, 24, -52, 5.5, INK, false);
      },
    });
  },
  // 11 Omnipotent Platypus
  (c) => {
    const g = c.createRadialGradient(50, 52, 6, 50, 52, 48);
    g.addColorStop(0, 'rgba(255,230,102,0.95)');
    g.addColorStop(0.6, 'rgba(255,210,63,0.6)');
    g.addColorStop(1, 'rgba(255,210,63,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 100, 100);
    c.save(); c.lineWidth = 9; c.strokeStyle = INK;
    c.beginPath(); c.ellipse(58, 14, 16, 5, 0, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 5; c.strokeStyle = '#ffd23f'; c.stroke();
    c.restore();
    platypus(c, 46, 60, 0.33, {
      body: '#8e44ad', tail: '#5b2a86', bill: '#ffd23f', feet: '#ffd23f', eye: 'none',
      front: (p) => {
        ell(p, 44, -38, 12, 9, '#ffffff');
        circ(p, 46, -38, 5.5, '#ff4fa3', false);
      },
    });
    star4(c, 12, 22, 6, '#ffffff', true);
    star4(c, 88, 80, 5, '#ffffff', true);
  },
];

export function buildingIcon(b: number, size: number): HTMLCanvasElement {
  const i = Math.max(0, Math.min(BUILDING_DRAW.length - 1, Math.floor(b)));
  return icon('b' + i, size, BUILDING_DRAW[i]);
}

export function buildingIconUrl(b: number, size: number): string {
  return urlOf('b' + b + '@' + size, buildingIcon(b, size));
}

// ---------------------------------------------------------------- path & power icons

function plainEggIcon(c: Ctx): void {
  miniEgg(c, 50, 52, 60, 76, CREAM, '#ead2a8');
  circ(c, 38, 62, 3, '#a0714a', false);
  circ(c, 60, 46, 2.5, '#a0714a', false);
  circ(c, 62, 70, 3, '#a0714a', false);
}

const PATH_DRAW: Record<string, (c: Ctx) => void> = {
  tier: (c) => {
    rrect(c, 28, 60, 44, 30, 3, '#e8a04a');
    poly(c, [22, 62, 50, 42, 78, 62], '#e63946');
    rrect(c, 44, 72, 12, 18, 2, INK, false);
    poly(c, [50, 6, 74, 30, 60, 30, 60, 40, 40, 40, 40, 30, 26, 30], '#4cc96b');
  },
  click: (c) => {
    line(c, 18, 18, 10, 10, INK, 5);
    line(c, 30, 12, 30, 2, INK, 5);
    line(c, 12, 30, 2, 30, INK, 5);
    poly(c, [30, 22, 30, 84, 44, 70, 56, 94, 68, 88, 56, 64, 76, 64], '#ffffff');
  },
  flipper: (c) => {
    c.save();
    c.translate(50, 52);
    c.rotate(0.2);
    flipperShape(c, FEET, '#c4741f');
    c.restore();
  },
  nana: (c) => {
    c.save(); c.lineWidth = 10; c.strokeStyle = INK;
    c.beginPath(); c.moveTo(38, 52); c.quadraticCurveTo(50, 40, 62, 52); c.stroke();
    c.restore();
    c.save(); c.lineWidth = 7;
    circ(c, 26, 56, 18, '#cfeeff');
    circ(c, 74, 56, 18, '#cfeeff');
    c.restore();
    ell(c, 20, 50, 4, 6, '#ffffff', -0.5, false);
    ell(c, 68, 50, 4, 6, '#ffffff', -0.5, false);
    line(c, 8, 50, 2, 40, INK, 6);
    line(c, 92, 50, 98, 40, INK, 6);
  },
  gold: (c) => {
    miniEgg(c, 50, 54, 58, 74, GOLD, GOLD_DK);
    star4(c, 80, 22, 11, '#ffffff', true);
    star4(c, 20, 30, 7, '#ffffff', true);
    star4(c, 78, 80, 6, '#ffffff', true);
  },
  bank: (c) => {
    for (let i = 0; i < 4; i++) {
      const y = 76 - i * 12;
      rrect(c, 12, y, 52, 14, 7, i % 2 ? '#ffcc33' : GOLD_DK);
    }
    circ(c, 68, 62, 24, GOLD);
    circ(c, 68, 62, 15, GOLD_DK, false);
    miniEgg(c, 68, 62, 13, 17, GOLD, GOLD);
  },
  synergy: (c) => {
    const ring = (x: number, color: string, a0 = 0, a1 = Math.PI * 2): void => {
      c.save();
      c.beginPath(); c.arc(x, 50, 24, a0, a1);
      c.lineWidth = 18; c.strokeStyle = INK; c.stroke();
      c.lineWidth = 8; c.strokeStyle = color; c.stroke();
      c.restore();
    };
    ring(36, '#ff6fa8');
    ring(64, '#5ad1ff');
    ring(36, '#ff6fa8', -0.7, 0.2); // re-draw an arc of the first ring over the second: linked
  },
  global: (c) => {
    miniEgg(c, 30, 60, 34, 44, '#ff6fa8', '#d9457f');
    miniEgg(c, 70, 60, 34, 44, '#5ad1ff', '#2c9fd0');
    miniEgg(c, 50, 42, 36, 46, '#6fbf4a', '#4f9a30');
  },
  spur: (c) => {
    spurShape(c, 50, 54, 1.1);
    circ(c, 70, 18, 5, '#7bdc4a');
  },
  thrift: (c) => {
    tagShape(c, '#4cc96b');
    c.save(); c.lineWidth = 5;
    line(c, 46, 66, 66, 38, INK, 5);
    circ(c, 48, 42, 5, '#ffffff');
    circ(c, 66, 62, 5, '#ffffff');
    c.restore();
  },
  egg: plainEggIcon,
  'power:clamp': (c) => {
    c.beginPath();
    c.moveTo(8, 44); c.quadraticCurveTo(70, 30, 94, 50); c.quadraticCurveTo(80, 70, 8, 64); c.closePath();
    fs(c, BILL);
    rrect(c, 38, 10, 14, 80, 5, '#d9a066');
    rrect(c, 54, 10, 14, 80, 5, '#c48a52');
    circ(c, 53, 30, 8, '#c9d1da');
  },
  'power:shutters': (c) => {
    rrect(c, 10, 30, 80, 62, 4, '#c9d1da');
    for (let i = 0; i < 5; i++) line(c, 14, 42 + i * 10, 86, 42 + i * 10, '#7d8794', 3);
    rrect(c, 42, 80, 16, 8, 3, '#555e6b');
    c.beginPath(); c.moveTo(6, 30); c.lineTo(14, 10); c.lineTo(86, 10); c.lineTo(94, 30); c.closePath(); fs(c, '#e63946');
    c.save();
    c.beginPath(); c.moveTo(6, 30); c.lineTo(14, 10); c.lineTo(86, 10); c.lineTo(94, 30); c.closePath(); c.clip();
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) c.fillRect(20 + i * 20, 8, 10, 24);
    c.restore();
    c.beginPath(); c.moveTo(6, 30); c.lineTo(14, 10); c.lineTo(86, 10); c.lineTo(94, 30); c.closePath(); c.stroke();
  },
  'power:jam': (c) => {
    circ(c, 30, 56, 8, '#5ad1ff');
    c.save(); c.lineWidth = 7; c.strokeStyle = '#5ad1ff';
    for (const r of [20, 34]) { c.beginPath(); c.arc(30, 56, r, -0.8, 0.8); c.stroke(); }
    c.restore();
    c.save(); c.lineWidth = 10; c.strokeStyle = '#e63946';
    c.beginPath(); c.arc(50, 50, 38, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(24, 24); c.lineTo(76, 76); c.stroke();
    c.restore();
  },
  'power:mud': (c) => {
    blob(c, [[50, 52, 26], [28, 40, 12], [74, 38, 13], [72, 72, 12], [26, 70, 11], [50, 22, 9], [88, 56, 6], [12, 54, 6]], '#7a4c25');
    ell(c, 42, 44, 7, 4, '#a0714a', -0.4, false);
  },
  'power:heist': (c) => {
    miniEgg(c, 50, 24, 26, 32, CREAM, '#ead2a8');
    c.beginPath();
    c.moveTo(36, 36);
    c.bezierCurveTo(6, 54, 10, 92, 50, 92);
    c.bezierCurveTo(90, 92, 94, 54, 64, 36);
    c.closePath();
    fs(c, '#9b6b3b');
    rrect(c, 32, 32, 36, 10, 5, '#e63946');
    line(c, 40, 64, 60, 64, '#6b4424', 5);
    line(c, 50, 54, 50, 76, '#6b4424', 5);
  },
  'power:fog': (c) => {
    blob(c, [[30, 60, 18], [50, 46, 24], [72, 58, 18], [50, 66, 18]], '#c9d1da');
    line(c, 14, 86, 52, 86, '#8d99ae', 5);
    line(c, 46, 94, 86, 94, '#8d99ae', 5);
  },
  'power:hike': (c) => {
    tagShape(c, '#e63946');
    c.save();
    c.translate(56, 46);
    c.rotate(-0.6);
    poly(c, [0, -14, 12, 0, 5, 0, 5, 12, -5, 12, -5, 0, -12, 0], '#ffffff');
    c.restore();
  },
  'power:shield': (c) => {
    c.beginPath();
    c.moveTo(50, 8); c.quadraticCurveTo(70, 18, 88, 16); c.quadraticCurveTo(90, 70, 50, 94);
    c.quadraticCurveTo(10, 70, 12, 16); c.quadraticCurveTo(30, 18, 50, 8); c.closePath();
    fs(c, '#4aa3d8');
    c.beginPath(); c.moveTo(24, 70); c.bezierCurveTo(28, 42, 72, 42, 76, 70); c.quadraticCurveTo(50, 90, 24, 70); c.closePath();
    fs(c, '#6fbf4a');
    ell(c, 50, 64, 11, 9, INK, 0, false);
    star4(c, 30, 30, 6, '#ffffff');
  },
};

export function pathIcon(key: IconKey, size: number): HTMLCanvasElement {
  const draw = PATH_DRAW[key] ?? plainEggIcon;
  const k = PATH_DRAW[key] ? 'p:' + key : 'p:egg';
  return icon(k, size, draw);
}

export function pathIconUrl(key: IconKey, size: number): string {
  const k = PATH_DRAW[key] ? key : 'egg';
  return urlOf('p:' + k + '@' + size, pathIcon(key, size));
}

// ---------------------------------------------------------------- the giant egg

// The egg in a unit space where r = 40: 100 tall, 78 wide, centred on (0, 0).
const EGG_W = 78;
const EGG_H = 100;
const SPECKS = [[-18, -26, 3.5], [14, -34, 2.6], [22, -6, 3.2], [-26, 6, 2.6], [8, 36, 3], [-12, 38, 2.4], [26, 24, 2.2], [-4, -14, 2]];
const SPARKS = [[-44, -40, 9], [46, -30, 7], [40, 44, 8], [-46, 30, 6], [4, -58, 6]];

function drawEggUnit(c: Ctx, golden: boolean): void {
  const fill = golden ? GOLD : CREAM;
  const shade = golden ? GOLD_DK : '#f0dab4';
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 7;
  // shade crescent, then the lighter egg slightly up-left, both clipped to the egg
  eggPath(c, 0, 0, EGG_W, EGG_H);
  c.fillStyle = shade;
  c.fill();
  c.save();
  eggPath(c, 0, 0, EGG_W, EGG_H);
  c.clip();
  eggPath(c, -6, -5, EGG_W * 0.92, EGG_H * 0.95);
  c.fillStyle = fill;
  c.fill();
  // speckles
  c.fillStyle = golden ? '#e09400' : '#a0714a';
  for (const [x, y, r] of SPECKS) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  // platypus footprint stamp
  footprint(c, 2, 16, 0.85, golden ? '#e89a00' : '#d8b48a');
  c.restore();
  // shine
  c.fillStyle = '#ffffff';
  c.beginPath(); c.ellipse(-17, -22, 6, 13, 0.45, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(-8, -38, 3.2, 0, Math.PI * 2); c.fill();
  eggPath(c, 0, 0, EGG_W, EGG_H);
  c.stroke();
  if (golden) {
    for (const [x, y, r] of SPARKS) {
      c.save();
      c.strokeStyle = GOLD_DK;
      star4(c, x, y, r, '#ffffff', true);
      c.restore();
    }
  }
}

export function drawEgg(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, squash: number, golden: boolean): void {
  const s = Math.max(0, Math.min(1, squash));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 + 0.12 * s, 1 - 0.12 * s);
  ctx.scale(r / 40, r / 40);
  drawEggUnit(ctx, golden);
  ctx.restore();
}

/**
 * A pre-rendered, unsquashed egg sprite. Its centre is the egg centre:
 * draw it with drawImage(sprite, x - sprite.width / 2, y - sprite.height / 2)
 * (scale the destination size by 1+0.12*squash / 1-0.12*squash to squash it).
 */
export function eggSprite(r: number, golden: boolean): HTMLCanvasElement {
  const rr = Math.max(1, Math.round(r));
  const k = rr + (golden ? 'g' : 'c');
  const hit = eggCache.get(k);
  if (hit) return hit;
  // 130 x 136 unit box covers the egg, its outline and the golden sparkles
  const w = Math.ceil(rr * 130 / 40) + 4;
  const h = Math.ceil(rr * 136 / 40) + 4;
  const [cv, c] = makeCanvas(w, h);
  drawEgg(c, w / 2, h / 2, rr, 0, golden);
  eggCache.set(k, cv);
  return cv;
}
