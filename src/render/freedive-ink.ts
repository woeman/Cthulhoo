// The Free Dive's engraved foreground: kelp, coral, jellies and the creatures,
// drawn line by line on a 2D canvas over the abyss shader. It keeps the art
// kit's rules: ink on bone paper near the surface turning to glowing lines as
// the plate inverts; science first, then dread; show less; nothing bounces
// (everything moves on slow sines, on the seven-second breath); eyes are empty
// rings. Psychedelic colour is kept to what real animals do with light: the
// comb jelly's diffracted rainbow, the alarm jelly's spinning blue, the lure.

import type { CreatureKind, Ornament } from '../game/freedive';
import { drawDeepCreature, drawDeepOrnament } from './freedive-deep';
import type { Palette, RGB } from './palette';

export interface Thing {
  key: string;
  kind: Ornament['kind'] | 'creature';
  creature?: CreatureKind;
  /** World depth of its centre, metres. */
  y: number;
  /** -1 (left edge) to 1 (right edge). */
  x: number;
  /** Size, about 1 for a big creature. */
  s: number;
  /** Parallax: under 1 is far and faint, over 1 is near. */
  layer: number;
  seed: number;
  flip: boolean;
  /** Metres it spans above and below its centre, for culling and for whispers. */
  reach: number;
}

export interface InkFrame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Camera depth, metres. */
  cam: number;
  t: number;
  pxPerM: number;
  /** Base unit in canvas pixels: a big creature is about this wide. */
  U: number;
  /** Line width unit in canvas pixels. */
  px: number;
  /** 0 ink on paper, 1 glowing lines. */
  invert: number;
  pal: Palette;
  /** Global calm for reduced motion (0.3) or full (1). */
  motion: number;
  /** 0..1 extra wrongness: hue drift, the wrong angle. */
  strange: number;
}

const INK: RGB = [0.114, 0.094, 0.075];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = (c: RGB, a: number) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const TAU = Math.PI * 2;

/** A colour turned round the hue wheel by deg, keeping its lightness. */
export function hueTurn(c: RGB, deg: number): RGB {
  const [r, g, b] = c;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return c;
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let hh = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hh = (hh * 60 + deg + 3600) % 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(hh / 360 + 1 / 3), f(hh / 360), f(hh / 360 - 1 / 3)];
}

/** A rainbow colour at a hue, bright enough to glow on the dark plate. */
const prism = (deg: number): RGB => hueTurn([0.95, 0.35, 0.4], deg);

/** Deterministic little stream for a thing's details (same every frame). */
function stream(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return ((a >>> 0) % 100000) / 100000;
  };
}

export class Ink {
  /** Line weight multiplier: creatures are drawn a little heavier than the scenery. */
  private weight = 1;
  constructor(public f: InkFrame) {}

  set frame(f: InkFrame) {
    this.f = f;
  }

  get line(): RGB {
    return mix(INK, this.f.pal.line, this.f.invert);
  }

  /** The water behind the lines, for fills that hide what is behind a body. */
  get water(): RGB {
    return mix(mix(this.f.pal.paper, this.f.pal.fog, 0.1), this.f.pal.ground, this.f.invert);
  }

  stroke(p: Path2D, w = 1, a = 1, col?: RGB) {
    const { ctx, invert, px } = this.f;
    const c = col ?? this.line;
    if (invert > 0.35) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(c, a * 0.13 * invert);
      ctx.lineWidth = w * px * 4.5 * this.weight;
      ctx.stroke(p);
      ctx.strokeStyle = rgba(c, a * (0.55 + 0.4 * invert));
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = rgba(c, a * (0.85 - invert));
    }
    ctx.lineWidth = w * px * this.weight;
    ctx.stroke(p);
    ctx.globalCompositeOperation = 'source-over';
  }

  fill(p: Path2D, a = 0.85, col?: RGB) {
    const { ctx, invert } = this.f;
    ctx.globalCompositeOperation = 'source-over';
    const k = col ? 1 : Math.sqrt(Math.abs(2 * invert - 1));
    ctx.fillStyle = rgba(col ?? this.water, a * k);
    ctx.fill(p);
  }

  /** A glowing dot (photophores, lures, polyps). */
  dot(x: number, y: number, r: number, col: RGB, a = 1) {
    const { ctx, px, invert } = this.f;
    ctx.globalCompositeOperation = invert > 0.35 ? 'lighter' : 'source-over';
    const rr = Math.max(0.6, r * px);
    if (invert > 0.35) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr * 5);
      g.addColorStop(0, rgba(col, a * 0.5));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - rr * 5, y - rr * 5, rr * 10, rr * 10);
    }
    ctx.fillStyle = rgba(invert > 0.35 ? col : INK, a);
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Where a thing sits on the canvas now. */
  place(t: Thing): { x: number; y: number; k: number } {
    const f = this.f;
    return { x: f.w / 2 + t.x * (f.w / 2), y: f.h / 2 + (t.y - f.cam) * f.pxPerM * t.layer, k: t.s * f.U * (0.55 + 0.45 * t.layer) };
  }

  visible(t: Thing): boolean {
    const f = this.f;
    const y = f.h / 2 + (t.y - f.cam) * f.pxPerM * t.layer;
    const r = t.reach * f.pxPerM * t.layer;
    return y + r > -f.h * 0.1 && y - r < f.h * 1.1;
  }

  draw(t: Thing) {
    const f = this.f;
    const { x, y, k } = this.place(t);
    const { ctx } = f;
    const fade = t.layer < 0.9 ? 0.22 + (t.layer - 0.55) * 1.0 : t.layer > 1.15 ? 0.95 : 0.8;
    ctx.save();
    ctx.translate(x, y);
    if (t.flip) ctx.scale(-1, 1);
    // The wrong angle: a little deeper in, some things lean a few degrees off true.
    if (f.strange > 0 && t.seed % 7 === 0) ctx.rotate((((t.seed >> 3) % 11) - 5) * 0.012 * f.strange);
    const T = f.t * f.motion;
    switch (t.kind) {
      case 'kelp':
        this.kelp(k, t.seed, T, fade, t.reach * f.pxPerM * t.layer);
        break;
      case 'kelp-arch':
        this.kelpArch(T, fade, t.seed);
        break;
      case 'shafts':
        this.shafts(k, t.seed, fade);
        break;
      case 'fan':
        this.fan(k, t.seed, T, fade);
        break;
      case 'brain':
        this.brain(k, t.seed, fade);
        break;
      case 'urchin':
        this.urchin(k, t.seed, T, fade);
        break;
      case 'school':
        this.school(k, t.seed, T, fade, 26);
        break;
      case 'bubbles':
        this.bubbles(k, t.seed, T, fade);
        break;
      case 'jelly':
        this.jelly(k, t.seed, T, fade);
        break;
      case 'chain':
        this.chain(k * 1.4, t.seed, T, fade * 0.8);
        break;
      case 'lily':
        this.lily(k, t.seed, T, fade);
        break;
      case 'snow':
        this.snow(t.seed, T, fade);
        break;
      case 'lanterns':
        this.lanterns(k, t.seed, T, fade);
        break;
      case 'ribbon':
        this.ribbon(k, t.seed, T, fade);
        break;
      case 'creature':
        this.creature(t.creature!, k, t.seed, T);
        break;
      default:
        drawDeepOrnament(this, t.kind, k, t.seed, T, fade, t.reach * f.pxPerM * t.layer);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ ornaments

  blade(p: Path2D, x: number, y: number, ang: number, len: number, wid: number) {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const tx = x + ca * len;
    const ty = y + sa * len;
    const nx = -sa * wid;
    const ny = ca * wid;
    p.moveTo(x, y);
    p.bezierCurveTo(x + ca * len * 0.3 + nx, y + sa * len * 0.3 + ny, x + ca * len * 0.75 + nx * 0.8, y + sa * len * 0.75 + ny * 0.8, tx, ty);
    p.bezierCurveTo(x + ca * len * 0.75 - nx * 0.6, y + sa * len * 0.75 - ny * 0.6, x + ca * len * 0.3 - nx * 0.7, y + sa * len * 0.3 - ny * 0.7, x, y);
  }

  private kelp(k: number, seed: number, T: number, fade: number, halfH: number) {
    const r = stream(seed);
    const H = Math.max(halfH * 2, k * 2);
    const segs = 22;
    const pts: Array<[number, number]> = [];
    const phase = r() * TAU;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const sway = Math.sin(T * 0.55 + phase + u * 2.6) * k * 0.09 * u + Math.sin(T * 0.21 + phase * 2 + u * 5) * k * 0.025;
      pts.push([sway + Math.sin(u * 3 + phase) * k * 0.05, H / 2 - u * H]);
    }
    const stipe = new Path2D();
    stipe.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      stipe.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    this.stroke(stipe, 1.6, fade);
    const blades = new Path2D();
    const ribs = new Path2D();
    const floats: Array<[number, number]> = [];
    for (let i = 2; i < segs; i++) {
      const [bx, by] = pts[i];
      const side = i % 2 ? 1 : -1;
      const sway = Math.sin(T * 0.7 + phase + i * 0.5) * 0.25;
      const ang = -Math.PI / 2 + side * (0.75 + sway * 0.6);
      const len = k * (0.22 + r() * 0.12) * (1 - (i / segs) * 0.35);
      this.blade(blades, bx, by, ang, len, len * 0.16);
      ribs.moveTo(bx, by);
      ribs.lineTo(bx + Math.cos(ang) * len * 0.85, by + Math.sin(ang) * len * 0.85);
      floats.push([bx + Math.cos(ang) * k * 0.02, by + Math.sin(ang) * k * 0.02]);
    }
    this.stroke(blades, 1, fade * 0.9);
    this.stroke(ribs, 0.6, fade * 0.45);
    const fl = new Path2D();
    for (const [fx, fy] of floats) {
      fl.moveTo(fx + k * 0.016, fy);
      fl.arc(fx, fy, k * 0.016, 0, TAU);
    }
    this.stroke(fl, 0.8, fade * 0.8);
  }

  /** Two strands leaning in from the walls to meet in a pointed arch, with a rose of floats above. */
  private kelpArch(T: number, fade: number, seed: number) {
    const { w, U } = this.f;
    const r = stream(seed);
    const span = w * (0.42 + r() * 0.06);
    const H = U * 1.7;
    const lean = Math.sin(T * 0.3 + seed) * U * 0.03;
    const strand = (dir: number) => {
      const p = new Path2D();
      const bx = dir * span;
      const by = H * 0.55;
      const c1x = dir * span * 1.02;
      const c1y = -H * 0.25;
      const c2x = dir * span * 0.35 + lean;
      const c2y = -H * 0.55;
      const ax = lean;
      const ay = -H * 0.7;
      p.moveTo(bx, by);
      p.bezierCurveTo(c1x, c1y, c2x, c2y, ax, ay);
      this.stroke(p, 1.5, fade);
      const blades = new Path2D();
      for (let i = 1; i < 16; i++) {
        const u = i / 16;
        const m = 1 - u;
        const x = m * m * m * bx + 3 * m * m * u * c1x + 3 * m * u * u * c2x + u * u * u * ax;
        const y = m * m * m * by + 3 * m * m * u * c1y + 3 * m * u * u * c2y + u * u * u * ay;
        const side = i % 2 ? 1 : -1;
        const ang = (dir > 0 ? Math.PI : 0) + side * 0.9 - dir * (0.6 + u) + Math.sin(T * 0.6 + i) * 0.15;
        const len = U * 0.16 * (1 - u * 0.4);
        this.blade(blades, x, y, ang, len, len * 0.17);
      }
      this.stroke(blades, 0.9, fade * 0.8);
    };
    strand(-1);
    strand(1);
    // the rose window: a ring of floats with spokes, slowly turning
    const rose = new Path2D();
    const cx = lean;
    const cy = -H * 0.38;
    const R = U * 0.17;
    const turn = T * 0.04;
    rose.moveTo(cx + R, cy);
    rose.arc(cx, cy, R, 0, TAU);
    for (let i = 0; i < 7; i++) {
      const a = turn + (i / 7) * TAU;
      const fx = cx + Math.cos(a) * R;
      const fy = cy + Math.sin(a) * R;
      rose.moveTo(cx + Math.cos(a) * R * 0.25, cy + Math.sin(a) * R * 0.25);
      rose.lineTo(fx, fy);
      rose.moveTo(fx + R * 0.14, fy);
      rose.arc(fx, fy, R * 0.14, 0, TAU);
    }
    rose.moveTo(cx + R * 0.25, cy);
    rose.arc(cx, cy, R * 0.25, 0, TAU);
    this.stroke(rose, 0.8, fade * 0.55);
  }

  private shafts(k: number, seed: number, fade: number) {
    const { invert, U } = this.f;
    if (invert > 0.8) return;
    const r = stream(seed);
    const p = new Path2D();
    const n = 9;
    const wdt = U * (0.35 + r() * 0.3);
    const L = U * 2.4;
    const slant = U * 0.5;
    for (let i = 0; i < n; i++) {
      const x0 = -wdt / 2 + (wdt * i) / (n - 1);
      p.moveTo(x0, -L / 2);
      p.lineTo(x0 + slant, L / 2);
    }
    this.stroke(p, 0.5, fade * 0.35 * (1 - invert) + 0.04);
    void k;
  }

  fanBranch(p: Path2D, polyps: Array<[number, number]>, x: number, y: number, ang: number, len: number, depth: number, r: () => number) {
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    p.moveTo(x, y);
    p.quadraticCurveTo(x + Math.cos(ang + 0.2) * len * 0.5, y + Math.sin(ang + 0.2) * len * 0.5, x2, y2);
    if (depth <= 0) {
      polyps.push([x2, y2]);
      return;
    }
    const spread = 0.35 + r() * 0.25;
    this.fanBranch(p, polyps, x2, y2, ang - spread, len * (0.68 + r() * 0.12), depth - 1, r);
    this.fanBranch(p, polyps, x2, y2, ang + spread, len * (0.68 + r() * 0.12), depth - 1, r);
    if (r() < 0.25) polyps.push([x2, y2]);
  }

  private fan(k: number, seed: number, T: number, fade: number) {
    const r = stream(seed);
    const p = new Path2D();
    const polyps: Array<[number, number]> = [];
    const sway = Math.sin(T * 0.4 + seed) * 0.05;
    this.fanBranch(p, polyps, 0, k * 0.5, -Math.PI / 2 + sway, k * 0.28, 6, r);
    this.ledge(k, r, fade);
    this.stroke(p, 0.8, fade);
    const glow = this.f.pal.glow;
    for (const [x, y] of polyps) this.dot(x, y, 0.9, glow, fade * 0.8);
  }

  /** A shelf of rock under a growth, hatched below. */
  ledge(k: number, r: () => number, fade: number) {
    const p = new Path2D();
    const y = k * 0.5;
    p.moveTo(-k * 0.6, y + k * 0.02);
    for (let i = 1; i <= 8; i++) p.lineTo(-k * 0.6 + (k * 1.2 * i) / 8, y + (r() - 0.5) * k * 0.05);
    const hatch = new Path2D();
    for (let i = 0; i < 14; i++) {
      const hx = -k * 0.55 + (k * 1.1 * i) / 13;
      hatch.moveTo(hx, y + k * 0.04);
      hatch.lineTo(hx - k * 0.08, y + k * (0.12 + r() * 0.1));
    }
    this.stroke(p, 1.2, fade);
    this.stroke(hatch, 0.6, fade * 0.5);
  }

  private brain(k: number, seed: number, fade: number) {
    const r = stream(seed);
    const R = k * 0.32;
    const dome = new Path2D();
    dome.ellipse(0, k * 0.5, R, R * 0.8, 0, Math.PI, TAU);
    this.fill(dome, 0.6);
    this.stroke(dome, 1.1, fade);
    const { ctx } = this.f;
    ctx.save();
    ctx.clip(dome);
    const grooves = new Path2D();
    for (let i = 0; i < 9; i++) {
      const gy = k * 0.5 - R * 0.8 + (i / 8) * R * 0.85;
      const ph = r() * TAU;
      grooves.moveTo(-R, gy);
      for (let s = 1; s <= 24; s++) {
        const gx = -R + (2 * R * s) / 24;
        grooves.lineTo(gx, gy + Math.sin(s * 0.9 + ph) * R * 0.06 + Math.sin(s * 0.33 + ph * 2) * R * 0.05);
      }
    }
    this.stroke(grooves, 0.6, fade * 0.7);
    ctx.restore();
    this.ledge(k, r, fade);
  }

  private urchin(k: number, seed: number, T: number, fade: number) {
    const r = stream(seed);
    const R = k * 0.09;
    const cy = k * 0.5 - R * 0.7;
    const p = new Path2D();
    for (let i = 0; i < 34; i++) {
      const a = Math.PI + (i / 33) * Math.PI + (r() - 0.5) * 0.08 + Math.sin(T * 0.5 + i) * 0.02;
      const L = R * (2 + r() * 1.6);
      p.moveTo(Math.cos(a) * R, cy + Math.sin(a) * R);
      p.lineTo(Math.cos(a) * (R + L), cy + Math.sin(a) * (R + L));
    }
    const body = new Path2D();
    body.ellipse(0, cy, R, R * 0.85, 0, 0, TAU);
    this.stroke(p, 0.6, fade * 0.9);
    this.fill(body, 0.8);
    this.stroke(body, 1, fade);
    this.ledge(k * 0.6, r, fade);
  }

  /**
   * A small fish, drawn as the engravers drew specimens: a long tapering body,
   * an underslung jaw left a little open with needle teeth, an empty eye ring,
   * spines along the back and a forked tail. Lean, not round; nothing smiles.
   */
  fish(p: Path2D, x: number, y: number, ang: number, len: number) {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    // local (u along the body, head at +0.5; v across) to canvas
    const at = (u: number, v: number): [number, number] => [x + ca * u * len - sa * v * len, y + sa * u * len + ca * v * len];
    const back = (u: number) => 0.13 * Math.pow(Math.sin(Math.PI * (0.5 - u * 0.9 + 0.05)), 0.8);
    p.moveTo(...at(0.5, -0.01));
    for (let i = 1; i <= 8; i++) {
      const u = 0.5 - i / 8;
      p.lineTo(...at(u, -back(u) - 0.01));
    }
    // the forked tail
    p.lineTo(...at(-0.72, -0.17));
    p.lineTo(...at(-0.58, 0));
    p.lineTo(...at(-0.72, 0.17));
    for (let i = 8; i >= 1; i--) {
      const u = 0.5 - i / 8;
      p.lineTo(...at(u, back(u) * 0.85 + 0.01));
    }
    // the lower jaw, hanging open
    p.lineTo(...at(0.52, 0.07));
    p.lineTo(...at(0.34, 0.05));
    p.moveTo(...at(0.5, -0.01));
    p.lineTo(...at(0.33, 0.03));
    // needle teeth
    for (let t = 0; t < 3; t++) {
      const u = 0.36 + t * 0.05;
      p.moveTo(...at(u, 0.045));
      p.lineTo(...at(u + 0.01, 0.015));
    }
    // dorsal spines
    for (let t = 0; t < 5; t++) {
      const u = 0.15 - t * 0.08;
      const [bx, by] = at(u, -back(u) - 0.01);
      p.moveTo(bx, by);
      p.lineTo(...at(u - 0.05, -back(u) - 0.1));
    }
    // the gill line and the eye, an empty ring
    p.moveTo(...at(0.3, -0.09));
    p.quadraticCurveTo(...at(0.25, 0), ...at(0.29, 0.08));
    const [ex, ey] = at(0.39, -0.03);
    p.moveTo(ex + len * 0.035, ey);
    p.arc(ex, ey, len * 0.035, 0, TAU);
  }

  school(k: number, seed: number, T: number, fade: number, n: number) {
    const r = stream(seed);
    const p = new Path2D();
    const Rx = k * 0.55;
    const Ry = k * 0.22;
    for (let i = 0; i < n; i++) {
      const off = r() * TAU;
      const lane = 0.6 + r() * 0.5;
      const a = T * 0.35 + off;
      const x = Math.cos(a) * Rx * lane;
      const y = Math.sin(a) * Ry * lane + (r() - 0.5) * k * 0.1;
      const heading = Math.atan2(Math.cos(a) * Ry, -Math.sin(a) * Rx);
      this.fish(p, x, y, heading, k * (0.045 + r() * 0.02));
    }
    this.stroke(p, 0.7, fade);
  }

  bubbles(k: number, seed: number, T: number, fade: number) {
    const r = stream(seed);
    const p = new Path2D();
    const span = k * 1.6;
    for (let i = 0; i < 12; i++) {
      const sp = 0.25 + r() * 0.3;
      const y = span / 2 - (((T * sp * k * 0.35 + r() * span) % span) + span) % span;
      const x = Math.sin(T * 1.3 + i) * k * 0.02 + (r() - 0.5) * k * 0.08;
      const rad = k * (0.008 + r() * 0.014);
      p.moveTo(x + rad, y);
      p.arc(x, y, rad, 0, TAU);
    }
    this.stroke(p, 0.7, fade * 0.8);
  }

  /**
   * A jellyfish as a naturalist would draw it, not a cartoon: a thin glassy bell,
   * lopsided as it pulses, its radial canals and four horseshoe gonads showing
   * through like a face that is not one; frilled oral arms hanging in ribbons; and
   * a curtain of hair-fine tentacles far longer than the bell, beaded with stings.
   */
  jelly(k: number, seed: number, T: number, fade: number) {
    const r = stream(seed);
    const R = k * (0.11 + r() * 0.09);
    const beat = Math.sin(T * 1.4 + seed);
    const bw = R * (1 + beat * 0.07);
    const bh = R * (0.72 - beat * 0.08);
    const lean = Math.sin(T * 0.4 + seed) * 0.06;
    const tint = r() < 0.4 ? hueTurn(this.f.pal.glow, (T * 6 + seed) % 360) : this.f.pal.line;
    const col = mix(INK, tint, this.f.invert);
    const { ctx } = this.f;
    ctx.save();
    ctx.rotate(lean);
    // the bell: a thin double line, the inner one fainter, with a fringe of bulbs at the rim
    const bell = new Path2D();
    const rim: Array<[number, number]> = [];
    bell.moveTo(-bw, 0);
    bell.bezierCurveTo(-bw * 1.02, -bh * 1.25, bw * 1.02, -bh * 1.35, bw, 0);
    const n = 16;
    for (let i = n; i >= 0; i--) {
      const x = -bw + (2 * bw * i) / n;
      const y = Math.sin(i * 1.7 + T * 2) * R * 0.025 + R * 0.04;
      rim.push([x, y]);
      bell.lineTo(x, y);
    }
    const inner = new Path2D();
    inner.moveTo(-bw * 0.82, R * 0.02);
    inner.bezierCurveTo(-bw * 0.85, -bh * 0.98, bw * 0.85, -bh * 1.06, bw * 0.82, R * 0.02);
    this.fill(bell, 0.16);
    this.stroke(bell, 0.9, fade, col);
    this.stroke(inner, 0.4, fade * 0.5, col);
    // radial canals
    const canals = new Path2D();
    for (let i = 0; i < 16; i++) {
      const u = (i + 0.5) / 16;
      const x = -bw + 2 * bw * u;
      canals.moveTo(x * 0.15, -bh * 0.85);
      canals.quadraticCurveTo(x * 0.75, -bh * 0.55 * (1 - Math.abs(u - 0.5)), x * 0.97, R * 0.03);
    }
    this.stroke(canals, 0.3, fade * 0.45, col);
    // four horseshoe gonads, the thing that looks back
    const gon = new Path2D();
    for (let g = 0; g < 4; g++) {
      const gx = (g - 1.5) * bw * 0.34;
      const gy = -bh * 0.55 + Math.abs(g - 1.5) * bh * 0.12;
      gon.moveTo(gx - R * 0.09, gy + R * 0.06);
      gon.bezierCurveTo(gx - R * 0.12, gy - R * 0.12, gx + R * 0.12, gy - R * 0.12, gx + R * 0.09, gy + R * 0.06);
    }
    this.stroke(gon, 0.8, fade * 0.7, this.f.invert > 0.35 ? hueTurn(this.f.pal.accent, 330) : col);
    // the rim's tentacle bulbs and the tentacles, hair-fine, very long, beaded with stings
    const tent = new Path2D();
    const stings: Array<[number, number]> = [];
    rim.forEach(([x0, y0], i) => {
      if (i % 2) return;
      tent.moveTo(x0 + R * 0.015, y0);
      tent.arc(x0, y0, R * 0.015, 0, TAU);
      tent.moveTo(x0, y0);
      const L = R * (3 + r() * 5);
      for (let s = 1; s <= 16; s++) {
        const u = s / 16;
        const tx = x0 + Math.sin(T * 0.9 + i * 0.7 + u * 5) * R * 0.3 * u - lean * u * L;
        const ty = y0 + u * L;
        tent.lineTo(tx, ty);
        if (s % 4 === 0) stings.push([tx, ty]);
      }
    });
    this.stroke(tent, 0.3, fade * 0.65, col);
    // the oral arms: frilled ribbons, twisting, hanging from the centre
    const arms = new Path2D();
    for (let a = 0; a < 4; a++) {
      const off = (a - 1.5) * R * 0.12;
      const L = R * (1.6 + r() * 0.8);
      for (const side of [-1, 1]) {
        arms.moveTo(off, R * 0.04);
        for (let s = 1; s <= 18; s++) {
          const u = s / 18;
          const twist = Math.sin(u * 9 + T * 1.3 + a);
          arms.lineTo(off + Math.sin(T * 0.7 + a + u * 3) * R * 0.25 * u + side * R * 0.06 * twist * (0.4 + u), R * 0.04 + u * L);
        }
      }
    }
    this.stroke(arms, 0.5, fade * 0.85, col);
    if (this.f.invert > 0.35) for (const [x, y] of stings) this.dot(x, y, 0.6, tint, fade * 0.5);
    ctx.restore();
  }

  private chain(k: number, seed: number, T: number, fade: number) {
    const r = stream(seed);
    const p = new Path2D();
    const L = k * 2.2;
    const n = 28;
    const beads: Array<[number, number]> = [];
    p.moveTo(0, -L / 2);
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const x = Math.sin(T * 0.5 + u * 5 + seed) * k * 0.12;
      const y = -L / 2 + u * L;
      p.lineTo(x, y);
      if (i % 2 === 0) beads.push([x, y]);
    }
    this.stroke(p, 0.6, fade);
    const glow = this.f.pal.glow;
    for (const [x, y] of beads) this.dot(x, y, 1 + r() * 0.8, glow, fade * 0.7);
  }

  private lily(k: number, seed: number, T: number, fade: number) {
    const r = stream(seed);
    const H = k * 1.1;
    const stalk = new Path2D();
    const sway = Math.sin(T * 0.3 + seed) * k * 0.08;
    stalk.moveTo(0, H * 0.6);
    stalk.quadraticCurveTo(sway * 0.3, 0, sway, -H * 0.4);
    const seg = new Path2D();
    for (let i = 1; i < 14; i++) {
      const u = i / 14;
      const x = sway * u * u;
      const y = H * 0.6 - u * H;
      seg.moveTo(x - k * 0.012, y);
      seg.lineTo(x + k * 0.012, y);
    }
    this.stroke(stalk, 1, fade);
    this.stroke(seg, 0.6, fade * 0.7);
    const arms = new Path2D();
    const cx = sway;
    const cy = -H * 0.4;
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + ((i - 4.5) / 4.5) * 1.3 + Math.sin(T * 0.6 + i) * 0.06;
      const L = k * (0.22 + r() * 0.06);
      const ex = cx + Math.cos(a) * L;
      const ey = cy + Math.sin(a) * L;
      const bend = (i - 4.5) * k * 0.012;
      arms.moveTo(cx, cy);
      arms.quadraticCurveTo(cx + Math.cos(a) * L * 0.6 + bend, cy + Math.sin(a) * L * 0.6, ex, ey + L * 0.25);
      for (let s = 2; s < 9; s++) {
        const u = s / 9;
        const px = cx + (ex - cx) * u + bend * u;
        const py = cy + (ey + L * 0.25 - cy) * u - L * 0.12 * Math.sin(u * Math.PI);
        arms.moveTo(px, py);
        arms.lineTo(px + Math.cos(a + 1.2) * L * 0.08, py + Math.sin(a + 1.2) * L * 0.08);
        arms.moveTo(px, py);
        arms.lineTo(px + Math.cos(a - 1.2) * L * 0.08, py + Math.sin(a - 1.2) * L * 0.08);
      }
    }
    this.stroke(arms, 0.55, fade);
  }

  snow(seed: number, T: number, fade: number) {
    const { w, h, ctx, invert } = this.f;
    const r = stream(seed);
    const col = mix(INK, this.f.pal.fog, invert);
    ctx.fillStyle = rgba(mix(col, [1, 1, 1], 0.3 * invert), fade * 0.5);
    for (let i = 0; i < 40; i++) {
      const x = (r() - 0.5) * w * 2;
      const y = (r() - 0.5) * h * 0.5 + ((T * (4 + r() * 6)) % (h * 0.5));
      const s = Math.max(0.8, this.f.px * (0.5 + r()));
      ctx.fillRect(x, y, s, s);
    }
  }

  private lanterns(k: number, seed: number, T: number, fade: number) {
    const r = stream(seed);
    const p = new Path2D();
    const lights: Array<[number, number]> = [];
    const n = 5 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * k * 0.9 + Math.sin(T * 0.4 + i) * k * 0.05;
      const y = (r() - 0.5) * k * 0.5;
      const L = k * (0.08 + r() * 0.03);
      this.fish(p, x, y, Math.PI + Math.sin(T * 0.3 + i) * 0.1, L);
      for (let j = 0; j < 4; j++) lights.push([x - L * 0.3 + (j * L * 0.18), y + L * 0.12]);
    }
    this.stroke(p, 0.6, fade * 0.8);
    const tint = hueTurn(this.f.pal.glow, 20);
    for (const [x, y] of lights) this.dot(x, y, 0.55, tint, fade * (0.6 + 0.4 * Math.sin(T * 2 + x)));
  }

  private ribbon(k: number, seed: number, T: number, fade: number) {
    const p = new Path2D();
    const q = new Path2D();
    const L = k * 1.4;
    for (let i = 0; i <= 30; i++) {
      const u = i / 30;
      const y = -L / 2 + u * L;
      const x = Math.sin(T * 0.7 + u * 6 + seed) * k * 0.08;
      const wd = k * 0.03 * Math.sin(u * Math.PI);
      if (i === 0) {
        p.moveTo(x - wd, y);
        q.moveTo(x + wd, y);
      } else {
        p.lineTo(x - wd, y);
        q.lineTo(x + wd, y);
      }
    }
    this.stroke(p, 0.7, fade);
    this.stroke(q, 0.7, fade * 0.6);
  }

  // ------------------------------------------------------------ creatures

  private creature(kind: CreatureKind, k: number, seed: number, T: number) {
    const { ctx, invert, pal } = this.f;
    // a little held light round every creature, breathing on the seven-second cycle, so the eye finds it
    if (invert > 0.35) {
      const r = k * 0.55;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, rgba(pal.glow, 0.1 + 0.05 * Math.sin(T * (TAU / 7))));
      g.addColorStop(1, rgba(pal.glow, 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    this.weight = 1.35;
    try {
      this.creatureBody(kind, k, seed, T);
    } finally {
      this.weight = 1;
    }
  }

  private creatureBody(kind: CreatureKind, k: number, seed: number, T: number) {
    switch (kind) {
      case 'herald':
        return this.herald(k, T);
      case 'seadragon':
        return this.seadragon(k, T);
      case 'nautilus':
        return this.nautilus(k, T);
      case 'sprats':
        return this.sprats(k, seed, T);
      case 'angler':
        return this.angler(k, T);
      case 'alarm':
        return this.alarm(k, T);
      case 'siphonophore':
        return this.siphonophore(k, T);
      case 'vampire':
        return this.vampire(k, T);
      case 'moray':
      case 'gulper':
        return this.silhouette(kind, k, T);
      default:
        return drawDeepCreature(this, kind, k, seed, T);
    }
  }

  /** Comb jelly: eight comb rows, each a run of dashes passing the rainbow along. */
  private herald(k: number, T: number) {
    const R = k * 0.2;
    const body = new Path2D();
    body.ellipse(0, 0, R * 0.78, R, 0, 0, TAU);
    this.fill(body, 0.5);
    this.stroke(body, 1, 0.8);
    const lobes = new Path2D();
    lobes.moveTo(-R * 0.5, R * 0.75);
    lobes.quadraticCurveTo(-R * 0.75, R * 1.35, -R * 0.15, R * 1.2);
    lobes.moveTo(R * 0.5, R * 0.75);
    lobes.quadraticCurveTo(R * 0.75, R * 1.35, R * 0.15, R * 1.2);
    this.stroke(lobes, 0.8, 0.6);
    const { ctx, invert } = this.f;
    for (let row = 0; row < 8; row++) {
      const lon = ((row + 0.5) / 8) * Math.PI - Math.PI / 2;
      const xs = Math.sin(lon);
      for (let d = 0; d < 16; d++) {
        const u = d / 15;
        const lat = -Math.PI / 2 + 0.25 + u * (Math.PI - 0.5);
        const x = Math.cos(lat) * xs * R * 0.74;
        const y = Math.sin(lat) * R * 0.95;
        const wave = (T * 3 - d * 0.55 + row * 0.4) % TAU;
        const lit = 0.25 + 0.75 * Math.max(0, Math.sin(wave));
        const col = invert > 0.35 ? prism((T * 90 + d * 24 + row * 45) % 360) : INK;
        ctx.globalCompositeOperation = invert > 0.35 ? 'lighter' : 'source-over';
        ctx.strokeStyle = rgba(col, lit * (invert > 0.35 ? 0.95 : 0.6));
        ctx.lineWidth = this.f.px * 1.6;
        ctx.beginPath();
        ctx.moveTo(x - R * 0.04, y);
        ctx.lineTo(x + R * 0.04, y);
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    const tent = new Path2D();
    for (const side of [-1, 1]) {
      tent.moveTo(side * R * 0.25, R * 0.2);
      for (let s = 1; s <= 30; s++) {
        const u = s / 30;
        const x = side * (R * 0.25 + u * R * 1.6) + Math.sin(T * 0.8 + u * 7) * R * 0.25 * u;
        const y = R * 0.2 + u * R * 3.2;
        tent.lineTo(x, y);
        if (s % 3 === 0) {
          tent.moveTo(x, y);
          tent.lineTo(x + side * R * 0.15, y + R * 0.18);
          tent.moveTo(x, y);
        }
      }
    }
    this.stroke(tent, 0.5, 0.6);
  }

  private seadragon(k: number, T: number) {
    const L = k * 0.75;
    const spine: Array<[number, number]> = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      spine.push([-L / 2 + u * L, Math.sin(u * 4.2 + 0.6) * L * 0.12 + Math.sin(T * 0.4 + u * 3) * L * 0.02 + (u > 0.75 ? (u - 0.75) * L * 0.4 : 0)]);
    }
    const body = new Path2D();
    const belly = new Path2D();
    spine.forEach(([x, y], i) => {
      const u = i / 20;
      const th = L * 0.045 * Math.sin(Math.min(1, u * 1.3) * Math.PI) + L * 0.008;
      if (i === 0) {
        body.moveTo(x, y - th);
        belly.moveTo(x, y + th);
      } else {
        body.lineTo(x, y - th);
        belly.lineTo(x, y + th);
      }
    });
    // the long tube of a snout
    const [hx, hy] = spine[0];
    const snout = new Path2D();
    snout.moveTo(hx, hy - L * 0.02);
    snout.lineTo(hx - L * 0.2, hy - L * 0.05);
    snout.moveTo(hx, hy + L * 0.02);
    snout.lineTo(hx - L * 0.2, hy - L * 0.03);
    this.stroke(body, 1, 0.9);
    this.stroke(belly, 1, 0.9);
    this.stroke(snout, 0.9, 0.9);
    // leafy lobes: the disguise
    const leaves = new Path2D();
    const veins = new Path2D();
    [3, 6, 9, 12, 15, 18].forEach((i, j) => {
      const [x, y] = spine[i];
      for (const side of [-1, 1]) {
        const ang = side * (Math.PI / 2 + 0.35) + Math.sin(T * 0.7 + j) * 0.18 - (side < 0 ? Math.PI : 0) * 0;
        const len = L * (0.16 + (j % 2) * 0.06);
        this.blade(leaves, x, y, side < 0 ? -Math.PI / 2 - 0.4 + Math.sin(T * 0.6 + j) * 0.15 : Math.PI / 2 + 0.4 + Math.sin(T * 0.6 + j) * 0.15, len, len * 0.3);
        veins.moveTo(x, y);
        veins.lineTo(x + Math.cos(ang) * len * 0.1, y + Math.sin(ang) * len * 0.1);
      }
    });
    this.stroke(leaves, 0.8, 0.75);
    this.stroke(veins, 0.5, 0.4);
    const eye = new Path2D();
    eye.arc(hx + L * 0.02, hy - L * 0.01, L * 0.012, 0, TAU);
    this.stroke(eye, 0.6, 0.8);
  }

  private nautilus(k: number, T: number) {
    const R = k * 0.3;
    const a = 0.17; // growth of the logarithmic spiral
    const shell = new Path2D();
    const turns = 2.6 * TAU;
    const pt = (th: number) => {
      const rr = R * 0.06 * Math.exp(a * th);
      return [Math.cos(th) * rr, Math.sin(th) * rr] as [number, number];
    };
    const scale = R / (R * 0.06 * Math.exp(a * turns));
    const P = (th: number) => {
      const [x, y] = pt(th);
      return [x * scale, y * scale] as [number, number];
    };
    let [sx, sy] = P(0);
    shell.moveTo(sx, sy);
    for (let th = 0.05; th <= turns; th += 0.05) {
      [sx, sy] = P(th);
      shell.lineTo(sx, sy);
    }
    // the outer whorl back to the aperture
    const inner = (th: number) => P(th - TAU);
    const septa = new Path2D();
    const stripes = new Path2D();
    for (let th = TAU; th <= turns; th += 0.32) {
      const [ox, oy] = P(th);
      const [ix, iy] = inner(th);
      septa.moveTo(ix, iy);
      septa.quadraticCurveTo((ox + ix) / 2 + (oy - iy) * 0.25, (oy + iy) / 2 - (ox - ix) * 0.25, ox, oy);
    }
    // the tiger stripes run across the outer whorl
    for (let th = turns - TAU * 0.9; th <= turns - 0.3; th += 0.16) {
      const [ox, oy] = P(th);
      const [ix, iy] = inner(th);
      const m = 0.45 + 0.25 * Math.sin(th * 3);
      stripes.moveTo(ox, oy);
      stripes.lineTo(ox + (ix - ox) * m, oy + (iy - oy) * m);
    }
    const outline = new Path2D();
    outline.addPath(shell);
    this.fill(outline, 0.6);
    this.stroke(shell, 1.2, 0.9);
    this.stroke(septa, 0.6, 0.55);
    this.stroke(stripes, 0.9, 0.5);
    // the hood and the ninety arms
    const [ax, ay] = P(turns);
    const [bx, by] = inner(turns);
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const arms = new Path2D();
    for (let i = 0; i < 26; i++) {
      const u = i / 25;
      const sx2 = ax + (bx - ax) * u;
      const sy2 = ay + (by - ay) * u;
      arms.moveTo(sx2, sy2);
      const L = R * (0.4 + 0.3 * Math.sin(i * 1.7));
      const ang = Math.atan2(my, mx) + (u - 0.5) * 1.4 + Math.sin(T * 0.9 + i * 0.6) * 0.25;
      arms.quadraticCurveTo(sx2 + Math.cos(ang) * L * 0.6, sy2 + Math.sin(ang) * L * 0.6 + R * 0.05, sx2 + Math.cos(ang + 0.4) * L, sy2 + Math.sin(ang + 0.4) * L);
    }
    this.stroke(arms, 0.5, 0.6);
    const eye = new Path2D();
    eye.arc(mx * 0.95, my * 0.95 - R * 0.1, R * 0.05, 0, TAU);
    this.stroke(eye, 0.7, 0.8);
  }

  /** The choir: a great school turning in a ring, which now and then opens like a mouth. */
  private sprats(k: number, seed: number, T: number) {
    const r = stream(seed);
    const p = new Path2D();
    const n = 120;
    const open = Math.max(0, Math.sin(T * (TAU / 14))) ** 3;
    for (let i = 0; i < n; i++) {
      const off = (i / n) * TAU + r() * 0.3;
      const lane = 0.7 + r() * 0.4;
      const a = T * 0.3 + off;
      const gap = 1 - open * 0.5 * Math.max(0, Math.cos(a - Math.PI / 2)) ** 4;
      const x = Math.cos(a) * k * 0.45 * lane * gap;
      const y = Math.sin(a) * k * 0.45 * lane * gap;
      this.fish(p, x, y, a + Math.PI / 2, k * 0.04);
    }
    this.stroke(p, 0.6, 0.85);
  }

  private angler(k: number, T: number) {
    const R = k * 0.2;
    const body = new Path2D();
    body.moveTo(-R * 1.1, -R * 0.1);
    body.bezierCurveTo(-R * 0.9, -R * 1.1, R * 0.7, -R * 1.0, R * 1.2, -R * 0.1);
    body.quadraticCurveTo(R * 1.7, R * 0.2, R * 2.0, -R * 0.3);
    body.lineTo(R * 2.05, R * 0.55);
    body.quadraticCurveTo(R * 1.6, R * 0.2, R * 1.2, R * 0.5);
    body.bezierCurveTo(R * 0.6, R * 1.0, -R * 0.6, R * 1.0, -R * 1.1, R * 0.3);
    const jaw = new Path2D();
    jaw.moveTo(-R * 1.1, -R * 0.1);
    jaw.quadraticCurveTo(-R * 1.25, R * 0.15, -R * 1.1, R * 0.3);
    this.fill(body, 0.75);
    this.stroke(body, 1.1, 0.9);
    this.stroke(jaw, 1, 0.9);
    const teeth = new Path2D();
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      const x = -R * 1.12 + u * R * 0.5;
      teeth.moveTo(x, -R * 0.05 + u * R * 0.05);
      teeth.lineTo(x - R * 0.04, R * 0.12 + (i % 2) * R * 0.08);
      teeth.moveTo(x, R * 0.28);
      teeth.lineTo(x - R * 0.03, R * 0.12 - (i % 2) * R * 0.06);
    }
    this.stroke(teeth, 0.6, 0.85);
    // hatching on the flank
    const hatch = new Path2D();
    for (let i = 0; i < 12; i++) {
      const x = -R * 0.5 + i * R * 0.13;
      hatch.moveTo(x, R * 0.3);
      hatch.lineTo(x + R * 0.18, R * 0.75);
    }
    this.stroke(hatch, 0.5, 0.4);
    // the rod and its lamp
    const sway = Math.sin(T * 0.8) * R * 0.15;
    const lx = -R * 1.5 + sway;
    const ly = -R * 1.3 + Math.cos(T * 0.6) * R * 0.08;
    const rod = new Path2D();
    rod.moveTo(-R * 0.2, -R * 0.85);
    rod.bezierCurveTo(-R * 0.2, -R * 1.8, lx + R * 0.2, -R * 1.9, lx, ly);
    this.stroke(rod, 0.8, 0.9);
    const lamp = hueTurn(this.f.pal.accent, Math.sin(T * 0.5) * 25);
    this.dot(lx, ly, 2.4 + Math.sin(T * 2.2) * 0.5, lamp, 1);
    const eye = new Path2D();
    eye.arc(-R * 0.55, -R * 0.35, R * 0.09, 0, TAU);
    this.stroke(eye, 0.7, 0.8);
  }

  /** Atolla: a red disc in life, a ring of light when bitten. Here the ring keeps turning. */
  private alarm(k: number, T: number) {
    const R = k * 0.22;
    const disc = new Path2D();
    disc.ellipse(0, 0, R, R * 0.35, 0, 0, TAU);
    const dome = new Path2D();
    dome.ellipse(0, -R * 0.08, R * 0.45, R * 0.22, 0, Math.PI, TAU);
    this.fill(disc, 0.6);
    this.stroke(disc, 1, 0.85);
    this.stroke(dome, 0.9, 0.8);
    const lappets = new Path2D();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      lappets.moveTo(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.19);
      lappets.lineTo(Math.cos(a) * R, Math.sin(a) * R * 0.35);
    }
    this.stroke(lappets, 0.5, 0.55);
    // the alarm: pinwheels of blue racing round the rim
    const blue = hueTurn([0.25, 0.55, 1], Math.sin(T * 0.3) * 30);
    const alarm = 0.55 + 0.45 * Math.max(0, Math.sin(T * 0.9));
    for (let i = 0; i < 16; i++) {
      const a = T * 3.2 + (i / 16) * TAU;
      const lit = Math.max(0, Math.sin(a * 2 - T * 5)) * alarm;
      if (lit < 0.05) continue;
      this.dot(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.27, 1.6, blue, lit);
    }
    // its one long trailing tentacle
    const tent = new Path2D();
    tent.moveTo(R * 0.6, R * 0.2);
    for (let s = 1; s <= 40; s++) {
      const u = s / 40;
      tent.lineTo(R * 0.6 + Math.sin(T * 0.6 + u * 5) * R * 0.5 * u + u * R * 0.4, R * 0.2 + u * R * 5);
    }
    this.stroke(tent, 0.6, 0.6);
    const fringe = new Path2D();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI;
      fringe.moveTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.32);
      fringe.lineTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.32 + R * (0.4 + 0.2 * Math.sin(T + i)));
    }
    this.stroke(fringe, 0.45, 0.45);
  }

  /** A town that agreed to swim: a long glowing line of bells and hanging lures. */
  private siphonophore(k: number, T: number) {
    const L = k * 3.6;
    const spine: Array<[number, number]> = [];
    for (let i = 0; i <= 60; i++) {
      const u = i / 60;
      spine.push([Math.sin(T * 0.25 + u * 4) * k * 0.18 + Math.sin(u * 11 + T * 0.4) * k * 0.03, -L / 2 + u * L]);
    }
    const p = new Path2D();
    p.moveTo(...spine[0]);
    for (const [x, y] of spine.slice(1)) p.lineTo(x, y);
    this.stroke(p, 0.9, 0.9);
    // swimming bells at the head
    const bells = new Path2D();
    for (let i = 0; i < 6; i++) {
      const [x, y] = spine[i];
      for (const side of [-1, 1]) {
        bells.moveTo(x, y);
        bells.bezierCurveTo(x + side * k * 0.09, y - k * 0.02, x + side * k * 0.1, y + k * 0.06, x, y + k * 0.05);
      }
    }
    this.stroke(bells, 0.8, 0.85);
    const tent = new Path2D();
    const glow = this.f.pal.glow;
    for (let i = 8; i < spine.length; i += 3) {
      const [x, y] = spine[i];
      const L2 = k * (0.18 + 0.12 * Math.sin(i));
      tent.moveTo(x, y);
      const ex = x + Math.sin(T * 0.7 + i) * k * 0.06 + k * 0.05;
      tent.quadraticCurveTo(x + k * 0.08, y + L2 * 0.4, ex, y + L2);
      this.dot(ex, y + L2, 0.9, hueTurn(glow, (i * 9 + T * 15) % 360), 0.75);
      this.dot(x, y, 1.1, glow, 0.6 + 0.4 * Math.sin(T * 2 - i * 0.3));
    }
    this.stroke(tent, 0.45, 0.6);
  }

  /** The vampire squid, cloak open; every so often it turns inside out and becomes all spines. */
  private vampire(k: number, T: number) {
    const R = k * 0.22;
    const inside = Math.max(0, Math.sin(T * (TAU / 21))) ** 4;
    const mantle = new Path2D();
    mantle.moveTo(0, -R * 1.2);
    mantle.bezierCurveTo(R * 0.55, -R * 1.1, R * 0.5, -R * 0.2, R * 0.35, 0);
    mantle.lineTo(-R * 0.35, 0);
    mantle.bezierCurveTo(-R * 0.5, -R * 0.2, -R * 0.55, -R * 1.1, 0, -R * 1.2);
    const fins = new Path2D();
    fins.moveTo(R * 0.42, -R * 0.85);
    fins.quadraticCurveTo(R * 0.85, -R * 1.0, R * 0.48, -R * 0.55);
    fins.moveTo(-R * 0.42, -R * 0.85);
    fins.quadraticCurveTo(-R * 0.85, -R * 1.0, -R * 0.48, -R * 0.55);
    // the web between the arms: wide open, or pulled up over the body
    const web = new Path2D();
    const arms = new Path2D();
    const cirri = new Path2D();
    const tips: Array<[number, number]> = [];
    const spread = 1 - inside;
    for (let i = 0; i < 8; i++) {
      const u = i / 7 - 0.5;
      const a = Math.PI / 2 + u * (2.4 * spread + 0.5) + Math.sin(T * 0.5 + i) * 0.05;
      const L = R * (1.3 + 0.2 * spread);
      const ex = Math.cos(a) * L;
      const ey = Math.sin(a) * L * (spread * 0.9 + 0.1) - inside * R * 1.3;
      arms.moveTo(0, 0);
      arms.quadraticCurveTo(ex * 0.5, ey * 0.5 + R * 0.2 * spread, ex, ey);
      tips.push([ex, ey]);
      for (let s = 2; s < 8; s++) {
        const v = s / 8;
        const cx = ex * v;
        const cy = ey * v + R * 0.2 * spread * Math.sin(v * Math.PI);
        cirri.moveTo(cx, cy);
        cirri.lineTo(cx + Math.cos(a + 1.5) * R * 0.1, cy + Math.sin(a + 1.5) * R * 0.1);
      }
    }
    web.moveTo(...tips[0]);
    for (let i = 1; i < tips.length; i++) {
      const [px, py] = tips[i - 1];
      const [x, y] = tips[i];
      web.quadraticCurveTo((px + x) / 2 * 0.7, (py + y) / 2 * 0.7, x, y);
    }
    this.fill(mantle, 0.7);
    this.stroke(mantle, 1.1, 0.9);
    this.stroke(fins, 0.9, 0.8);
    this.stroke(arms, 0.8, 0.85);
    this.stroke(web, 0.7, 0.6);
    this.stroke(cirri, 0.5, 0.5 + inside * 0.4);
    const glow = this.f.pal.glow;
    for (const [x, y] of tips) this.dot(x, y, 1.2, glow, 0.6 + 0.4 * Math.sin(T * 1.5 + x));
    const eyeL = new Path2D();
    eyeL.arc(R * 0.18, -R * 0.15, R * 0.1, 0, TAU);
    eyeL.moveTo(-R * 0.08, -R * 0.15);
    eyeL.arc(-R * 0.18, -R * 0.15, R * 0.1, 0, TAU);
    this.stroke(eyeL, 0.7, 0.8);
  }

  /** The hostile two, as a far shape for the bestiary: never more than a third of them. */
  private silhouette(kind: CreatureKind, k: number, T: number) {
    if (kind === 'moray') this.morayHead(k, T, 0.5);
    else this.gulperMouth(k, T, 0.5);
  }

  /** A moray's head: the jaw, the needle teeth, and the second jaw coming forward. */
  morayHead(k: number, T: number, open: number) {
    const R = k * 0.5;
    const gape = 0.12 + open * 0.6;
    const breathe = Math.sin(T * 1.3) * R * 0.02;
    const dark = mix(this.f.pal.ground, [0, 0, 0], 0.55);
    const edge = mix(this.line, this.f.pal.accent, 0.5);
    const corner: [number, number] = [0.55 * R, 0];
    // the upper jaw and skull, running off to the right
    const upper = new Path2D();
    upper.moveTo(2.8 * R, -0.85 * R);
    upper.bezierCurveTo(1.6 * R, -0.95 * R + breathe, 0.2 * R, -0.75 * R, -0.75 * R, -0.12 * R - gape * 0.45 * R);
    upper.quadraticCurveTo(-0.1 * R, -0.08 * R - gape * 0.2 * R, corner[0], corner[1] - 0.02 * R);
    upper.lineTo(2.8 * R, -0.05 * R);
    upper.closePath();
    // the lower jaw, dropped open
    const lower = new Path2D();
    lower.moveTo(corner[0], corner[1] + 0.02 * R);
    lower.quadraticCurveTo(-0.1 * R, 0.1 * R + gape * 0.3 * R, -0.6 * R, 0.12 * R + gape * 0.7 * R);
    lower.bezierCurveTo(-0.2 * R, 0.5 * R + gape * 0.5 * R, 0.9 * R, 0.75 * R, 2.8 * R, 0.8 * R);
    lower.lineTo(2.8 * R, 0.05 * R);
    lower.closePath();
    this.fill(upper, 0.94, dark);
    this.fill(lower, 0.94, dark);
    // the mottling of its hide, inside the shapes
    const { ctx } = this.f;
    const mottle = new Path2D();
    for (let i = 0; i < 60; i++) {
      const x = 0.1 * R + (i % 10) * 0.28 * R + (Math.floor(i / 10) % 2) * 0.14 * R;
      const y = -0.8 * R + Math.floor(i / 10) * 0.3 * R;
      const rr = R * (0.04 + 0.03 * Math.abs(Math.sin(i * 1.7)));
      mottle.moveTo(x + rr, y);
      mottle.arc(x, y, rr, 0, TAU);
    }
    ctx.save();
    const both = new Path2D();
    both.addPath(upper);
    both.addPath(lower);
    ctx.clip(both);
    this.stroke(mottle, 0.7, 0.35);
    ctx.restore();
    this.stroke(upper, 2.2, 1, edge);
    this.stroke(lower, 2.2, 1, edge);
    // needle teeth along both jaws, pointing into the gape
    const teeth = new Path2D();
    const bone = mix(this.line, [1, 0.97, 0.9], 0.5);
    for (let i = 0; i < 9; i++) {
      const u = (i + 0.5) / 9;
      const ux = -0.7 * R + u * 1.2 * R;
      const uy = -0.12 * R - gape * 0.45 * R * (1 - u) - u * 0.0 * R + u * 0.1 * R - (1 - u) * 0.02 * R;
      const L = R * (0.08 + 0.14 * Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.abs(Math.sin(i * 2.3)))) * (0.6 + gape);
      teeth.moveTo(ux - R * 0.03, uy);
      teeth.lineTo(ux + R * 0.01, uy + L);
      teeth.lineTo(ux + R * 0.04, uy);
      const lx = -0.55 * R + u * 1.05 * R;
      const ly = 0.12 * R + gape * 0.7 * R * (1 - u) - u * 0.05 * R;
      teeth.moveTo(lx - R * 0.03, ly);
      teeth.lineTo(lx + R * 0.01, ly - L * 0.9);
      teeth.lineTo(lx + R * 0.04, ly);
    }
    this.fill(teeth, 0.9, bone);
    this.stroke(teeth, 0.7, 0.9, bone);
    // the second jaw, deep in the throat, sliding forward when it means it
    const inner = new Path2D();
    const fx = corner[0] - open * R * 0.55;
    inner.moveTo(fx + R * 0.3, -R * 0.14);
    inner.quadraticCurveTo(fx - R * 0.05, 0, fx + R * 0.3, R * 0.14);
    for (let i = 0; i < 5; i++) {
      const v = i / 4;
      inner.moveTo(fx + R * 0.05 + v * R * 0.2, -R * 0.1 + v * R * 0.05);
      inner.lineTo(fx + v * R * 0.2, 0);
      inner.moveTo(fx + R * 0.05 + v * R * 0.2, R * 0.1 - v * R * 0.05);
      inner.lineTo(fx + v * R * 0.2, 0);
    }
    this.stroke(inner, 1.2, 0.5 + open * 0.5, this.f.pal.accent);
    // an empty ring where the eye would be
    const eye = new Path2D();
    eye.arc(-0.2 * R, -0.5 * R, R * 0.07, 0, TAU);
    this.stroke(eye, 1.4, 1, edge);
  }

  /** A gulper's mouth from below: a net of jaw, far wider than the eel behind it. */
  gulperMouth(k: number, T: number, open: number) {
    const R = k * 0.9;
    const g = 0.3 + open * 0.7;
    const rim = new Path2D();
    rim.ellipse(0, 0, R, R * 0.5 * g, 0, 0, TAU);
    this.fill(rim, 0.92, mix(this.water, [0, 0, 0], 0.5));
    this.stroke(rim, 1.5, 0.95);
    const folds = new Path2D();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      folds.moveTo(Math.cos(a) * R, Math.sin(a) * R * 0.5 * g);
      folds.lineTo(Math.cos(a) * R * 0.35, Math.sin(a) * R * 0.18 * g);
    }
    this.stroke(folds, 0.6, 0.45);
    const throat = new Path2D();
    throat.ellipse(0, 0, R * 0.3, R * 0.14 * g, 0, 0, TAU);
    this.stroke(throat, 0.9, 0.7);
    // the tail's pink lure, flicking somewhere off to the side
    const lx = R * 1.15 + Math.sin(T * 1.7) * R * 0.1;
    const ly = -R * 0.6 + Math.cos(T * 1.3) * R * 0.1;
    this.dot(lx, ly, 2, hueTurn(this.f.pal.accent, 300), 0.9);
  }

  /** A tentacle reaching in from one side: its tip at (tx, ty) in canvas pixels; curl 0..1 wraps it. */
  tentacle(side: -1 | 1, tx: number, ty: number, curl: number, T: number, a = 1) {
    const { w, h, ctx, U } = this.f;
    const bx = side < 0 ? -w * 0.1 : w * 1.1;
    const by = ty + h * 0.25;
    const pts: Array<[number, number]> = [];
    const n = 48;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const ex = bx + (tx - bx) * u;
      const ey = by + (ty - by) * u - Math.sin(u * Math.PI) * h * 0.18;
      const wob = Math.sin(T * 1.2 + u * 6) * U * 0.04 * u;
      // near the tip it curls round on itself
      const c = Math.max(0, u - 0.7) / 0.3;
      const ang = c * c * (2.5 + curl * 6) * -side;
      const rr = c * U * 0.12 * (1 + curl);
      pts.push([ex + wob + Math.sin(ang) * rr, ey + (1 - Math.cos(ang)) * rr]);
    }
    const top = new Path2D();
    const bottom = new Path2D();
    const suckers = new Path2D();
    for (let i = 0; i <= n; i++) {
      const [x, y] = pts[i];
      const [nx2, ny2] = pts[Math.min(n, i + 1)];
      const [px2, py2] = pts[Math.max(0, i - 1)];
      let dx = nx2 - px2;
      let dy = ny2 - py2;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d;
      dy /= d;
      const th = U * 0.09 * (1 - i / n) + U * 0.004;
      const ox = -dy * th;
      const oy = dx * th;
      if (i === 0) {
        top.moveTo(x + ox, y + oy);
        bottom.moveTo(x - ox, y - oy);
      } else {
        top.lineTo(x + ox, y + oy);
        bottom.lineTo(x - ox, y - oy);
      }
      if (i % 2 === 0 && i < n - 1) {
        const sr = th * 0.45;
        const sx = x - ox * 0.55;
        const sy = y - oy * 0.55;
        suckers.moveTo(sx + sr, sy);
        suckers.arc(sx, sy, sr, 0, TAU);
      }
    }
    const body = new Path2D();
    body.addPath(top);
    const fillShape = new Path2D();
    fillShape.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts) fillShape.lineTo(x, y);
    ctx.save();
    ctx.globalAlpha = a;
    this.stroke(top, 1.4, 0.95);
    this.stroke(bottom, 1.2, 0.9);
    this.stroke(suckers, 0.7, 0.75, this.f.pal.accent);
    ctx.restore();
    void body;
    void fillShape;
  }
}
