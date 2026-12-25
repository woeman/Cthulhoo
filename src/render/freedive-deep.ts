// The deeper plates of the Free Dive: the scenery and the creatures of zones 3
// to 10, and the ring of teeth. Same kit as freedive-ink.ts (lines first, fills
// only to hide what is behind a body, empty rings for eyes, slow sines, nothing
// bounces), but the deeper it goes the less the drawings agree with anatomy:
// past the trench they stop pretending to be animals at all.

import type { CreatureKind, Ornament } from '../game/freedive';
import type { Ink } from './freedive-ink';
import { hueTurn } from './freedive-ink';
import { drawBelowCreature, drawBelowOrnament } from './freedive-below';
import type { RGB } from './palette';

const TAU = Math.PI * 2;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function stream(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return ((a >>> 0) % 100000) / 100000;
  };
}

const ring = (p: Path2D, x: number, y: number, r: number) => {
  p.moveTo(x + r, y);
  p.arc(x, y, r, 0, TAU);
};

const oval = (x: number, y: number, rx: number, ry: number, rot = 0) => {
  const p = new Path2D();
  p.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  return p;
};

/** A row of empty eye rings, for the things that watch. */
function eyes(ink: Ink, pts: Array<[number, number, number]>, a = 1, col?: RGB) {
  const p = new Path2D();
  for (const [x, y, r] of pts) ring(p, x, y, r);
  ink.fill(p, 0.9);
  ink.stroke(p, 1.1, a, col);
}

/** A lit point that only shows on the dark plate. */
function lamp(ink: Ink, x: number, y: number, r: number, col: RGB, a = 1) {
  ink.dot(x, y, r, col, a);
}

// ============================================================== ornaments

export function drawDeepOrnament(ink: Ink, kind: Ornament['kind'] | 'creature', k: number, seed: number, T: number, fade: number, span: number) {
  const r = stream(seed);
  switch (kind) {
    case 'sponge':
      return sponge(ink, k, r, T, fade);
    case 'glasstree':
      return glasstree(ink, k, r, T, fade);
    case 'ribs':
      return ribs(ink, k, r, fade);
    case 'vertebrae':
      return vertebrae(ink, k, r, T, fade);
    case 'bonefield':
      return bonefield(ink, k, r, fade);
    case 'lake':
      return lake(ink, k, r, T, fade);
    case 'mussels':
      return mussels(ink, k, r, fade);
    case 'mist':
      return mist(ink, k, r, T, fade);
    case 'chimney':
      return chimney(ink, k, r, T, fade);
    case 'tubeworms':
      return tubeworms(ink, k, r, T, fade);
    case 'shimmer':
      return shimmer(ink, k, r, T, fade);
    case 'stair':
      return stair(ink, k, r, fade);
    case 'monolith':
      return monolith(ink, k, r, T, fade);
    case 'roots':
      return roots(ink, k, r, T, fade, span);
    case 'slab':
      return slab(ink, k, r, fade);
    case 'crack':
      return crack(ink, k, r, T, fade);
    case 'pipes':
      return pipes(ink, k, r, T, fade);
    case 'rings':
      return rings(ink, k, r, T, fade);
    case 'mandala':
      return mandala(ink, k, r, T, fade);
    case 'watcher':
      return watcher(ink, k, r, T, fade);
    case 'tendril':
      return tendril(ink, k, r, T, fade, span);
    case 'motes':
      return motes(ink, k, r, T, fade);
    case 'reef':
      return reef(ink, k, r, T, fade);
    case 'coldreef':
      return coldreef(ink, k, r, T, fade);
    case 'creature':
      return;
    default:
      drawBelowOrnament(ink, kind, k, seed, T, fade, span);
  }
}

/** Glass sponge: a lattice vase of silica, the Venus flower basket. */
function sponge(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const H = k * (0.5 + r() * 0.3);
  const W = H * 0.22;
  const p = new Path2D();
  const n = 9;
  const prof = (v: number) => W * (0.55 + 0.6 * Math.sin(v * Math.PI * 0.9 + 0.2)) * (1 + Math.sin(T * 0.3) * 0.01);
  for (let i = 0; i <= n; i++) {
    const v = i / n;
    const y = H * 0.5 - v * H;
    const w = prof(v);
    p.moveTo(-w, y);
    p.lineTo(w, y);
  }
  for (let j = -3; j <= 3; j++) {
    for (let i = 0; i < n; i++) {
      const v0 = i / n;
      const v1 = (i + 1) / n;
      const u0 = (j + (i % 2 ? 0.5 : 0)) / 3.5;
      const u1 = (j + (i % 2 ? 0 : 0.5)) / 3.5;
      p.moveTo(prof(v0) * u0, H * 0.5 - v0 * H);
      p.lineTo(prof(v1) * u1, H * 0.5 - v1 * H);
    }
  }
  const rim = oval(0, -H * 0.5, prof(1), W * 0.15);
  ink.stroke(p, 0.45, fade * 0.8);
  ink.stroke(rim, 0.8, fade);
  // the two shrimps that live inside it all their lives
  lamp(ink, -W * 0.15, -H * 0.1, 1.1, ink.f.pal.glow, fade * 0.7);
  lamp(ink, W * 0.2, H * 0.05, 1.1, ink.f.pal.glow, fade * 0.7);
}

/** A tree of glass threads, branching and lit at the tips. */
function glasstree(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const p = new Path2D();
  const tips: Array<[number, number]> = [];
  const grow = (x: number, y: number, ang: number, len: number, d: number) => {
    const sw = Math.sin(T * 0.4 + d + x * 0.01) * 0.04;
    const ex = x + Math.cos(ang + sw) * len;
    const ey = y + Math.sin(ang + sw) * len;
    p.moveTo(x, y);
    p.lineTo(ex, ey);
    if (d > 0) {
      grow(ex, ey, ang - 0.45 - r() * 0.2, len * 0.7, d - 1);
      grow(ex, ey, ang + 0.45 + r() * 0.2, len * 0.7, d - 1);
    } else tips.push([ex, ey]);
  };
  grow(0, k * 0.35, -Math.PI / 2, k * 0.2, 4);
  ink.stroke(p, 0.5, fade * 0.85);
  const glow = hueTurn(ink.f.pal.glow, 160);
  tips.forEach(([x, y], i) => lamp(ink, x, y, 0.9, glow, fade * (0.4 + 0.4 * Math.sin(T + i))));
}

/** The ribs of a whale fall, curving up out of the dark like a cathedral roof. */
function ribs(ink: Ink, k: number, r: () => number, fade: number) {
  const p = new Path2D();
  const n = 5 + Math.floor(r() * 4);
  const L = k * 1.1;
  const spine = new Path2D();
  spine.moveTo(-L * 0.5, k * 0.2);
  spine.quadraticCurveTo(0, k * 0.14, L * 0.5, k * 0.22);
  for (let i = 0; i < n; i++) {
    const x = -L * 0.45 + (i / (n - 1)) * L * 0.9;
    const hgt = k * (0.32 + 0.18 * Math.sin((i / (n - 1)) * Math.PI));
    p.moveTo(x, k * 0.18);
    p.bezierCurveTo(x - k * 0.12, k * 0.05, x - k * 0.1, -hgt * 0.8, x + k * 0.04, -hgt);
    p.moveTo(x + k * 0.03, k * 0.18);
    p.bezierCurveTo(x - k * 0.08, k * 0.05, x - k * 0.06, -hgt * 0.78, x + k * 0.04, -hgt);
  }
  ink.stroke(spine, 1.6, fade);
  ink.stroke(p, 0.9, fade * 0.9);
}

/** A run of vertebrae, each with its little flowers of bone-eating worms. */
function vertebrae(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const n = 5 + Math.floor(r() * 4);
  const p = new Path2D();
  const flowers = new Path2D();
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * k * 0.12;
    const y = Math.sin(i * 0.7) * k * 0.03;
    const b = oval(x, y, k * 0.045, k * 0.035);
    p.addPath(b);
    p.moveTo(x, y - k * 0.035);
    p.lineTo(x - k * 0.01, y - k * 0.09);
    p.moveTo(x - k * 0.04, y);
    p.lineTo(x - k * 0.08, y + k * 0.03);
    p.moveTo(x + k * 0.04, y);
    p.lineTo(x + k * 0.08, y + k * 0.03);
    if (r() < 0.6) {
      for (let j = 0; j < 4; j++) {
        const fx = x + (j - 1.5) * k * 0.012;
        const top = y - k * (0.05 + r() * 0.04);
        flowers.moveTo(fx, y - k * 0.03);
        flowers.quadraticCurveTo(fx + Math.sin(T + j) * k * 0.01, top + k * 0.02, fx, top);
        ring(flowers, fx, top, k * 0.006);
      }
    }
  }
  ink.fill(p, 0.7);
  ink.stroke(p, 0.8, fade);
  ink.stroke(flowers, 0.5, fade * 0.8, hueTurn(ink.f.pal.accent, 330));
}

/** A field of small bones on the floor, half sunk. */
function bonefield(ink: Ink, k: number, r: () => number, fade: number) {
  const p = new Path2D();
  const floor = new Path2D();
  floor.moveTo(-k * 0.9, k * 0.05);
  floor.bezierCurveTo(-k * 0.3, k * 0.02, k * 0.3, k * 0.08, k * 0.9, k * 0.04);
  for (let i = 0; i < 16; i++) {
    const x = (r() - 0.5) * k * 1.6;
    const y = k * 0.04 + (r() - 0.5) * k * 0.04;
    const a = (r() - 0.5) * 1.2;
    const L = k * (0.04 + r() * 0.07);
    const dx = Math.cos(a) * L;
    const dy = Math.sin(a) * L;
    p.moveTo(x - dx, y - dy);
    p.lineTo(x + dx, y + dy);
    ring(p, x - dx, y - dy, k * 0.008);
    ring(p, x + dx, y + dy, k * 0.008);
  }
  ink.stroke(floor, 0.7, fade * 0.6);
  ink.stroke(p, 0.7, fade * 0.85);
}

/** A brine pool: a lake on the sea floor, heavier than the sea, with a shore. */
function lake(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const W = k * (0.9 + r() * 0.3);
  const H = W * 0.16;
  const surf = oval(0, 0, W * 0.5, H * 0.5);
  ink.fill(surf, 0.85, mix(ink.water, [0, 0, 0], 0.35));
  const shore = new Path2D();
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * TAU;
    const x = Math.cos(a) * W * 0.52;
    const y = Math.sin(a) * H * 0.55;
    ring(shore, x, y, k * (0.008 + r() * 0.01));
  }
  const ripples = new Path2D();
  for (let j = 1; j < 4; j++) {
    const s = ((T * 0.08 + j / 3) % 1) * 0.9;
    ripples.addPath(oval(0, 0, W * 0.5 * s, H * 0.5 * s));
  }
  ink.stroke(surf, 1, fade);
  ink.stroke(shore, 0.5, fade * 0.7);
  ink.stroke(ripples, 0.4, fade * 0.35, ink.f.pal.glow);
}

/** Mussels crowded round the shore of a brine lake. */
function mussels(ink: Ink, k: number, r: () => number, fade: number) {
  const p = new Path2D();
  for (let i = 0; i < 22; i++) {
    const x = (r() - 0.5) * k * 0.9;
    const y = (r() - 0.5) * k * 0.08;
    const a = r() * TAU;
    const L = k * (0.03 + r() * 0.02);
    p.addPath(oval(x, y, L, L * 0.45, a));
    p.moveTo(x - Math.cos(a) * L, y - Math.sin(a) * L);
    p.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
  }
  ink.fill(p, 0.6);
  ink.stroke(p, 0.55, fade * 0.85);
}

/** Black smoke from a vent, drawn as slow rising billows. */
function mist(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const p = new Path2D();
  for (let i = 0; i < 9; i++) {
    const v = ((i / 9 + T * 0.03) % 1);
    const y = k * 0.4 - v * k * 0.9;
    const x = Math.sin(v * 5 + r() * 0.3 + T * 0.2) * k * 0.08 * (1 + v * 2);
    const rr = k * (0.05 + v * 0.13);
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * TAU + v * 3;
      p.moveTo(x + Math.cos(a) * rr + rr * 0.5, y + Math.sin(a) * rr * 0.6);
      p.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.6, rr * 0.5, 0, Math.PI * 1.3);
    }
  }
  ink.stroke(p, 0.5, fade * 0.45);
}

/** A vent chimney: a stack of mineral, shimmering hot water at its mouth. */
function chimney(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const H = k * (0.6 + r() * 0.4);
  const p = new Path2D();
  p.moveTo(-k * 0.13, H * 0.5);
  for (let i = 1; i <= 8; i++) {
    const v = i / 8;
    p.lineTo(-k * (0.13 - v * 0.08) + (r() - 0.5) * k * 0.03, H * 0.5 - v * H);
  }
  p.lineTo(k * 0.05, -H * 0.5);
  for (let i = 7; i >= 0; i--) {
    const v = i / 8;
    p.lineTo(k * (0.13 - v * 0.08) + (r() - 0.5) * k * 0.03, H * 0.5 - v * H);
  }
  p.closePath();
  const bands = new Path2D();
  for (let i = 1; i < 8; i++) {
    const y = H * 0.5 - (i / 8) * H;
    bands.moveTo(-k * 0.1, y);
    bands.lineTo(k * 0.1, y + (r() - 0.5) * k * 0.02);
  }
  ink.fill(p, 0.85);
  ink.stroke(p, 1.1, fade);
  ink.f.ctx.save();
  ink.f.ctx.clip(p);
  ink.stroke(bands, 0.5, fade * 0.5);
  ink.f.ctx.restore();
  lamp(ink, -k * 0.02, -H * 0.5, 2.2, ink.f.pal.accent, fade * (0.6 + 0.3 * Math.sin(T * 2)));
  mist(ink, k * 0.6, r, T, fade * 0.8);
}

/** Giant tube worms: white tubes with red plumes, swaying together. */
function tubeworms(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const p = new Path2D();
  const plumes = new Path2D();
  const n = 6 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const bx = (i - n / 2) * k * 0.05 + (r() - 0.5) * k * 0.02;
    const L = k * (0.25 + r() * 0.3);
    const sw = Math.sin(T * 0.5 + i * 0.6) * k * 0.03;
    const tx = bx + sw;
    const ty = k * 0.3 - L;
    p.moveTo(bx - k * 0.01, k * 0.3);
    p.quadraticCurveTo(bx - k * 0.01, k * 0.3 - L * 0.5, tx - k * 0.01, ty);
    p.moveTo(bx + k * 0.01, k * 0.3);
    p.quadraticCurveTo(bx + k * 0.01, k * 0.3 - L * 0.5, tx + k * 0.01, ty);
    for (let j = 0; j < 5; j++) {
      const a = -Math.PI / 2 + (j - 2) * 0.35;
      plumes.moveTo(tx, ty);
      plumes.quadraticCurveTo(tx + Math.cos(a) * k * 0.03, ty + Math.sin(a) * k * 0.02, tx + Math.cos(a) * k * 0.05, ty + Math.sin(a) * k * 0.05);
    }
  }
  ink.stroke(p, 0.6, fade);
  ink.stroke(plumes, 0.9, fade, hueTurn(ink.f.pal.accent, 350));
}

/** Heat haze over a vent: a wavering grid of lines. */
function shimmer(ink: Ink, k: number, _r: () => number, T: number, fade: number) {
  const p = new Path2D();
  for (let j = 0; j < 7; j++) {
    const y = (j - 3) * k * 0.05;
    for (let i = 0; i <= 24; i++) {
      const u = i / 24 - 0.5;
      const x = u * k * 0.6;
      const yy = y + Math.sin(u * 14 + T * 3 + j) * k * 0.008;
      if (i === 0) p.moveTo(x, yy);
      else p.lineTo(x, yy);
    }
  }
  ink.stroke(p, 0.4, fade * 0.3, ink.f.pal.glow);
}

/** Steps cut into the wall of the trench, going down. Nobody cut them. */
function stair(ink: Ink, k: number, r: () => number, fade: number) {
  const p = new Path2D();
  const n = 7 + Math.floor(r() * 5);
  const sw = k * 0.14;
  const sh = k * 0.07;
  let x = -n * sw * 0.25;
  let y = -n * sh * 0.5;
  p.moveTo(x - sw, y);
  for (let i = 0; i < n; i++) {
    p.lineTo(x, y);
    p.lineTo(x, y + sh);
    // the step's worn face, and the impossible second shadow
    p.moveTo(x, y + sh);
    p.lineTo(x + sw * 0.5, y + sh);
    p.lineTo(x + sw * 0.5, y + sh * 0.6);
    p.moveTo(x, y + sh);
    x += sw * 0.5;
    y += sh;
  }
  ink.stroke(p, 1, fade);
}

/** A standing stone too tall and too smooth, with marks that are not quite letters. */
function monolith(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const H = k * (0.55 + r() * 0.35);
  const W = H * 0.18;
  const lean = (r() - 0.5) * 0.08;
  const p = new Path2D();
  p.moveTo(-W * 0.5, H * 0.5);
  p.lineTo(-W * 0.42 + lean * H, -H * 0.5);
  p.lineTo(W * 0.42 + lean * H, -H * 0.48);
  p.lineTo(W * 0.5, H * 0.5);
  p.closePath();
  ink.fill(p, 0.92, mix(ink.water, [0, 0, 0], 0.4));
  ink.stroke(p, 1.2, fade);
  const marks = new Path2D();
  for (let i = 0; i < 9; i++) {
    const y = -H * 0.35 + i * H * 0.07;
    const x = lean * H * (0.5 - (y + H * 0.5) / H) * -1;
    const g = Math.floor(r() * 4);
    if (g === 0) ring(marks, x, y, W * 0.08);
    else if (g === 1) {
      marks.moveTo(x - W * 0.12, y - W * 0.08);
      marks.lineTo(x, y + W * 0.08);
      marks.lineTo(x + W * 0.12, y - W * 0.08);
    } else if (g === 2) {
      marks.moveTo(x - W * 0.12, y);
      marks.lineTo(x + W * 0.12, y);
      marks.moveTo(x, y - W * 0.1);
      marks.lineTo(x, y + W * 0.1);
    } else {
      marks.moveTo(x - W * 0.1, y + W * 0.08);
      marks.quadraticCurveTo(x, y - W * 0.14, x + W * 0.1, y + W * 0.08);
    }
  }
  const glow = 0.35 + 0.35 * Math.max(0, Math.sin(T * (TAU / 7)));
  ink.stroke(marks, 0.8, fade * glow, ink.f.pal.accent);
}

/** Roots hanging from somewhere above, where nothing grows. */
function roots(ink: Ink, k: number, r: () => number, T: number, fade: number, span: number) {
  const p = new Path2D();
  const L = Math.max(span, k);
  for (let i = 0; i < 5; i++) {
    let x = (r() - 0.5) * k * 0.6;
    let y = -L;
    p.moveTo(x, y);
    const segs = 10;
    for (let s = 1; s <= segs; s++) {
      x += (r() - 0.5) * k * 0.08 + Math.sin(T * 0.3 + i + s) * k * 0.004;
      y += (L * (1 + r() * 0.4)) / segs;
      p.lineTo(x, y);
      if (r() < 0.25) {
        p.moveTo(x, y);
        p.lineTo(x + (r() - 0.5) * k * 0.15, y + k * 0.06);
        p.moveTo(x, y);
      }
    }
  }
  ink.stroke(p, 0.7, fade * 0.8);
}

/** A paving slab, square, on its edge in the open water. */
function slab(ink: Ink, k: number, r: () => number, fade: number) {
  const s = k * (0.25 + r() * 0.2);
  const a = (r() - 0.5) * 0.6;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const pt = (x: number, y: number): [number, number] => [x * ca - y * sa, x * sa + y * ca];
  const c = [pt(-s, -s * 0.15), pt(s, -s * 0.15), pt(s, s * 0.15), pt(-s, s * 0.15)];
  const p = new Path2D();
  p.moveTo(...c[0]);
  for (let i = 1; i < 4; i++) p.lineTo(...c[i]);
  p.closePath();
  const d = pt(0, -s * 0.25);
  const top = new Path2D();
  top.moveTo(...c[0]);
  top.lineTo(c[0][0] + d[0] * 0.5 + s * 0.1, c[0][1] + d[1] - s * 0.12);
  top.lineTo(c[1][0] + d[0] * 0.5 + s * 0.1, c[1][1] + d[1] - s * 0.12);
  top.lineTo(...c[1]);
  ink.fill(p, 0.85);
  ink.stroke(p, 1, fade);
  ink.stroke(top, 0.7, fade * 0.7);
}

/** A crack in the floor with light under it, wider than it was a moment ago. */
function crack(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const p = new Path2D();
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 12; i++) pts.push([(i / 12 - 0.5) * k * 1.2, (r() - 0.5) * k * 0.05]);
  const open = k * (0.006 + 0.008 * (0.5 + 0.5 * Math.sin(T * (TAU / 14))));
  p.moveTo(pts[0][0], pts[0][1]);
  pts.forEach(([x, y], i) => p.lineTo(x, y - open * Math.sin((i / 12) * Math.PI)));
  for (let i = pts.length - 1; i >= 0; i--) p.lineTo(pts[i][0], pts[i][1] + open * Math.sin((i / 12) * Math.PI));
  p.closePath();
  const { ctx } = ink.f;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(${Math.round(ink.f.pal.accent[0] * 255)},${Math.round(ink.f.pal.accent[1] * 255)},${Math.round(ink.f.pal.accent[2] * 255)},${(0.5 * fade).toFixed(3)})`;
  ctx.fill(p);
  ctx.globalCompositeOperation = 'source-over';
  ink.stroke(p, 0.8, fade);
}

/** Pipes, like an organ's, rising out of the floor. They breathe. */
function pipes(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const n = 5 + Math.floor(r() * 5);
  const p = new Path2D();
  const mouths = new Path2D();
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * k * 0.07;
    const H = k * (0.3 + 0.5 * Math.sin(((i + 0.5) / n) * Math.PI)) * (0.8 + r() * 0.3);
    p.moveTo(x - k * 0.025, k * 0.4);
    p.lineTo(x - k * 0.025, k * 0.4 - H);
    p.moveTo(x + k * 0.025, k * 0.4);
    p.lineTo(x + k * 0.025, k * 0.4 - H);
    mouths.addPath(oval(x, k * 0.4 - H, k * 0.025, k * 0.008 + k * 0.006 * Math.max(0, Math.sin(T * 0.8 + i))));
    p.moveTo(x - k * 0.025, k * 0.4 - H * 0.3);
    p.lineTo(x, k * 0.4 - H * 0.34);
    p.lineTo(x + k * 0.025, k * 0.4 - H * 0.3);
  }
  ink.stroke(p, 0.8, fade);
  ink.stroke(mouths, 0.9, fade, ink.f.pal.glow);
}

/** Rings of standing stones seen from above, as if the floor were a wall. */
function rings(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const p = new Path2D();
  const n = 3 + Math.floor(r() * 3);
  for (let j = 1; j <= n; j++) {
    const R = (j / n) * k * 0.45;
    const m = 6 + j * 4;
    const spin = T * 0.02 * (j % 2 ? 1 : -1);
    for (let i = 0; i < m; i++) {
      const a = (i / m) * TAU + spin;
      p.addPath(oval(Math.cos(a) * R, Math.sin(a) * R * 0.5, k * 0.012, k * 0.02));
    }
  }
  ink.stroke(p, 0.7, fade * 0.8);
}

/** A slow mandala of lines: the deep drawing itself. */
function mandala(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const p = new Path2D();
  const petals = 6 + Math.floor(r() * 7);
  const R = k * (0.3 + r() * 0.2);
  const spin = T * 0.05;
  for (let j = 0; j < 3; j++) {
    const rr = R * (0.4 + j * 0.3);
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TAU + spin * (j % 2 ? -1 : 1);
      const b = a + Math.PI / petals;
      p.moveTo(Math.cos(a) * rr * 0.5, Math.sin(a) * rr * 0.5);
      p.quadraticCurveTo(Math.cos(a) * rr * 1.1, Math.sin(a) * rr * 1.1, Math.cos(b) * rr, Math.sin(b) * rr);
    }
    ring(p, 0, 0, rr * 0.5);
  }
  const col = hueTurn(ink.f.pal.glow, (T * 12) % 360);
  ink.stroke(p, 0.6, fade * 0.6, ink.f.invert > 0.35 ? col : undefined);
  eyes(ink, [[0, 0, R * 0.1]], fade);
}

/** An eye. Just an eye, in the dark, the size of a door. It closes when you look at it. */
function watcher(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const W = k * (0.25 + r() * 0.25);
  const cyc = (T + r() * 30) % 11;
  const open = cyc < 0.4 ? 1 - cyc / 0.4 : cyc < 0.8 ? (cyc - 0.4) / 0.4 : 1;
  const lid = new Path2D();
  lid.moveTo(-W, 0);
  lid.quadraticCurveTo(0, -W * 0.55 * open, W, 0);
  lid.quadraticCurveTo(0, W * 0.55 * open, -W, 0);
  ink.fill(lid, 0.9, mix(ink.water, [0, 0, 0], 0.4));
  ink.stroke(lid, 1.2, fade);
  if (open > 0.2) {
    const iris = new Path2D();
    const look = Math.sin(T * 0.21) * W * 0.25;
    ring(iris, look, 0, W * 0.26 * open);
    ring(iris, look, 0, W * 0.1 * open);
    ink.stroke(iris, 1, fade, ink.f.pal.accent);
  }
  const lashes = new Path2D();
  for (let i = 1; i < 8; i++) {
    const u = i / 8 - 0.5;
    const x = u * 2 * W;
    const y = -W * 0.55 * open * (1 - 4 * u * u) * 0.5;
    lashes.moveTo(x, y);
    lashes.lineTo(x * 1.15, y - W * 0.15);
  }
  ink.stroke(lashes, 0.6, fade * 0.7);
}

/** A long feeler coming up from below, slow, sure of itself. */
function tendril(ink: Ink, k: number, r: () => number, T: number, fade: number, span: number) {
  const L = Math.max(span * 1.4, k * 1.2);
  const p = new Path2D();
  const q = new Path2D();
  const ph = r() * 10;
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const y = L * 0.5 - u * L;
    const x = Math.sin(u * 4 + T * 0.4 + ph) * k * 0.12 * u + Math.sin(u * 11 + T) * k * 0.01;
    const w = k * 0.04 * (1 - u) + k * 0.003;
    if (i === 0) {
      p.moveTo(x - w, y);
      q.moveTo(x + w, y);
    } else {
      p.lineTo(x - w, y);
      q.lineTo(x + w, y);
    }
  }
  ink.stroke(p, 0.9, fade);
  ink.stroke(q, 0.9, fade * 0.8);
}

/** Motes of light drifting in a slow spiral, too orderly to be snow. */
function motes(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const n = 24;
  const base = r() * 360;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU * 3 + T * 0.1;
    const R = k * 0.05 + (i / n) * k * 0.4;
    const col = hueTurn(ink.f.pal.glow, base + i * 15);
    lamp(ink, Math.cos(a) * R, Math.sin(a) * R * 0.7, 0.9, col, fade * (0.3 + 0.4 * Math.sin(T * 1.3 + i)));
  }
}

// ============================================================== creatures

export function drawDeepCreature(ink: Ink, kind: CreatureKind, k: number, seed: number, T: number) {
  const r = stream(seed + 99);
  switch (kind) {
    case 'shrimps':
      return shrimps(ink, k, T);
    case 'barreleye':
      return barreleye(ink, k, T);
    case 'dumbo':
      return dumbo(ink, k, T);
    case 'dragonfish':
      return dragonfish(ink, k, T);
    case 'osedax':
      return osedax(ink, k, T);
    case 'hagfish':
      return hagfish(ink, k, T);
    case 'isopod':
      return isopod(ink, k, T);
    case 'sleeper':
      return sleeper(ink, k, T);
    case 'brittlestar':
      return brittlestar(ink, k, T);
    case 'seapig':
      return seapig(ink, k, T);
    case 'tripod':
      return tripod(ink, k, T);
    case 'brine':
      return brineMaw(ink, k, T);
    case 'yeti':
      return yeti(ink, k, T);
    case 'pompeii':
      return pompeii(ink, k, T);
    case 'scalyfoot':
      return scalyfoot(ink, k, T);
    case 'ember':
      return ringMaw(ink, k, T, 0.5, 30);
    case 'snailfish':
      return snailfish(ink, k, T);
    case 'amphipod':
      return amphipod(ink, k, T);
    case 'xeno':
      return xeno(ink, k, r, T);
    case 'keeper':
      return keeper(ink, k, T);
    case 'chicken':
      return chicken(ink, k, T);
    case 'orphanlure':
      return orphanlure(ink, k, T);
    case 'steeple':
      return steeple(ink, k, T);
    case 'pavement':
      return ringMaw(ink, k, T, 0.5, 0);
    case 'hymnal':
      return hymnal(ink, k, T);
    case 'listener':
      return listener(ink, k, T);
    case 'mirroreel':
      return mirroreel(ink, k, T);
    case 'cantor':
      return cantor(ink, k, T, 0.5);
    case 'finger':
      return finger(ink, k, T);
    case 'watchers':
      return watchers(ink, k, T);
    case 'lastdiver':
      return lastdiver(ink, k, T);
    case 'tide':
      return ringMaw(ink, k, T, 0.5, 200);
    case 'cuttle':
      return cuttle(ink, k, T);
    case 'mantis':
      return mantis(ink, k, T);
    case 'pyrosome':
      return pyrosome(ink, k, T);
    case 'hatchet':
      return hatchet(ink, k, T);
    case 'giantsquid':
      return giantsquid(ink, k, T);
    case 'oarfish':
      return oarfish(ink, k, T);
    case 'faceless':
      return faceless(ink, k, T);
    case 'ghostshark':
      return ghostshark(ink, k, T);
    case 'bellman':
      return bellman(ink, k, T);
    case 'cradle':
      return cradle(ink, k, T);
    case 'puppet':
      return puppet(ink, k, T);
    case 'echo':
      return echo(ink, k, T);
    default:
      drawBelowCreature(ink, kind, k, T);
  }
}

/** Two shrimps in a glass house, too big now to ever leave it. */
function shrimps(ink: Ink, k: number, T: number) {
  sponge(ink, k * 0.9, stream(3), T, 0.9);
  const p = new Path2D();
  for (const [x, y, s] of [[-0.04, -0.02, 1], [0.05, 0.08, -1]] as const) {
    const cx = x * k;
    const cy = y * k;
    p.moveTo(cx - s * k * 0.05, cy);
    p.quadraticCurveTo(cx, cy - k * 0.03, cx + s * k * 0.05, cy + k * 0.01);
    p.moveTo(cx - s * k * 0.05, cy);
    p.lineTo(cx - s * k * 0.12, cy - k * 0.04 + Math.sin(T * 2) * k * 0.01);
  }
  ink.stroke(p, 0.8, 0.9, ink.f.pal.accent);
}

/** Barreleye: a clear dome of a head, and two green tube-eyes inside it, turning. */
function barreleye(ink: Ink, k: number, T: number) {
  const R = k * 0.2;
  const body = new Path2D();
  body.moveTo(-R * 1.6, 0);
  body.bezierCurveTo(-R * 1.2, -R * 0.35, R * 0.2, -R * 0.4, R * 0.6, -R * 0.1);
  body.lineTo(R * 0.6, R * 0.15);
  body.bezierCurveTo(R * 0.2, R * 0.35, -R * 1.2, R * 0.3, -R * 1.6, 0);
  body.moveTo(-R * 1.6, 0);
  body.lineTo(-R * 2, -R * 0.25);
  body.lineTo(-R * 1.95, R * 0.2);
  body.closePath();
  ink.fill(body, 0.8);
  ink.stroke(body, 1, 0.95);
  const dome = new Path2D();
  dome.ellipse(R * 0.1, -R * 0.25, R * 0.55, R * 0.45, 0, Math.PI, TAU);
  ink.stroke(dome, 0.7, 0.55, ink.f.pal.glow);
  const look = (Math.sin(T * 0.3) * 0.5 + 0.5) * 1.3;
  const tubes = new Path2D();
  for (const dx of [-0.1, 0.18]) {
    const bx = R * dx;
    const by = -R * 0.2;
    const ex = bx + Math.sin(look) * R * 0.3;
    const ey = by - Math.cos(look) * R * 0.3;
    tubes.moveTo(bx, by);
    tubes.lineTo(ex, ey);
    lamp(ink, ex, ey, 1.6, hueTurn(ink.f.pal.glow, 100), 0.9);
  }
  ink.stroke(tubes, 2.2, 0.8, hueTurn(ink.f.pal.glow, 100));
  eyes(ink, [[R * 0.5, 0, R * 0.04]], 0.7);
}

/** Dumbo octopus: a pale bell with two ear fins, rowing slowly. */
function dumbo(ink: Ink, k: number, T: number) {
  const R = k * 0.18;
  const flap = Math.sin(T * 1.2) * 0.5;
  const bell = new Path2D();
  bell.moveTo(-R * 0.7, R * 0.2);
  bell.bezierCurveTo(-R * 0.9, -R * 1.1, R * 0.9, -R * 1.1, R * 0.7, R * 0.2);
  const web = new Path2D();
  web.moveTo(-R * 0.7, R * 0.2);
  for (let i = 0; i <= 8; i++) {
    const u = i / 8 - 0.5;
    const x = u * R * 1.8;
    const y = R * (0.2 + 0.55 * (1 - Math.abs(u) * 1.4)) + Math.sin(T * 1.2 + i) * R * 0.04;
    web.quadraticCurveTo(x - R * 0.1, y + R * 0.15, x, y);
  }
  const ears = new Path2D();
  for (const s of [-1, 1]) {
    ears.moveTo(s * R * 0.55, -R * 0.55);
    ears.quadraticCurveTo(s * R * (1.2 + flap * 0.1), -R * (0.9 + flap * 0.4), s * R * 0.95, -R * 0.2);
    ears.closePath();
  }
  const shape = new Path2D();
  shape.addPath(bell);
  shape.addPath(web);
  ink.fill(shape, 0.7);
  ink.stroke(bell, 1, 0.95);
  ink.stroke(web, 0.8, 0.8);
  ink.fill(ears, 0.6);
  ink.stroke(ears, 0.9, 0.9);
  eyes(ink, [[-R * 0.3, -R * 0.35, R * 0.08], [R * 0.3, -R * 0.35, R * 0.08]]);
}

/** Dragonfish: long and black, a chin barbel, and a red lamp it alone can see by. */
function dragonfish(ink: Ink, k: number, T: number) {
  const R = k * 0.25;
  const p = new Path2D();
  const n = 20;
  const top: Array<[number, number]> = [];
  const bot: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = R * 1.4 - u * R * 3;
    const y = Math.sin(u * 5 + T * 1.2) * R * 0.08 * u;
    const w = R * 0.16 * Math.sin(Math.min(1, u * 1.4 + 0.15) * Math.PI) + R * 0.02;
    top.push([x, y - w]);
    bot.push([x, y + w]);
  }
  p.moveTo(...top[0]);
  top.forEach((pt) => p.lineTo(...pt));
  for (let i = bot.length - 1; i >= 0; i--) p.lineTo(...bot[i]);
  p.closePath();
  ink.fill(p, 0.95, mix(ink.water, [0, 0, 0], 0.6));
  ink.stroke(p, 1.1, 0.95);
  const jaw = new Path2D();
  jaw.moveTo(R * 1.4, 0);
  jaw.lineTo(R * 1.05, R * 0.12);
  for (let i = 0; i < 4; i++) {
    jaw.moveTo(R * (1.35 - i * 0.08), -R * 0.02);
    jaw.lineTo(R * (1.32 - i * 0.08), R * 0.08);
  }
  const barbel = new Path2D();
  barbel.moveTo(R * 1.1, R * 0.14);
  barbel.bezierCurveTo(R * 0.9, R * 0.7, R * 1.6, R * 0.6 + Math.sin(T) * R * 0.1, R * 1.5, R * 0.95);
  ink.stroke(jaw, 0.8, 0.9);
  ink.stroke(barbel, 0.6, 0.8);
  lamp(ink, R * 1.5, R * 0.95, 1.8, ink.f.pal.accent, 0.9);
  lamp(ink, R * 1.15, -R * 0.06, 2, [0.9, 0.15, 0.1], 0.95);
  for (let i = 0; i < 10; i++) lamp(ink, R * (0.9 - i * 0.22), R * 0.12, 0.6, ink.f.pal.glow, 0.6);
}

/** Bone flowers: red plumes rooted in a bone, no mouth, no gut. */
function osedax(ink: Ink, k: number, T: number) {
  const bone = new Path2D();
  bone.moveTo(-k * 0.3, k * 0.08);
  bone.quadraticCurveTo(0, k * 0.04, k * 0.3, k * 0.08);
  bone.lineTo(k * 0.3, k * 0.14);
  bone.quadraticCurveTo(0, k * 0.1, -k * 0.3, k * 0.14);
  bone.closePath();
  ring(bone, -k * 0.32, k * 0.11, k * 0.04);
  ring(bone, k * 0.32, k * 0.11, k * 0.04);
  ink.fill(bone, 0.9);
  ink.stroke(bone, 1, 0.95);
  const plumes = new Path2D();
  const red = hueTurn(ink.f.pal.accent, 340);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * k * 0.06;
    const h = k * (0.12 + 0.06 * Math.sin(i * 2.1));
    const sw = Math.sin(T * 0.7 + i) * k * 0.02;
    plumes.moveTo(x, k * 0.08);
    plumes.quadraticCurveTo(x + sw * 0.5, k * 0.08 - h * 0.6, x + sw, k * 0.08 - h);
    for (let j = 0; j < 4; j++) {
      const a = -Math.PI / 2 + (j - 1.5) * 0.5;
      plumes.moveTo(x + sw, k * 0.08 - h);
      plumes.lineTo(x + sw + Math.cos(a) * k * 0.03, k * 0.08 - h + Math.sin(a) * k * 0.03);
    }
  }
  ink.stroke(plumes, 0.8, 0.95, red);
}

/** Hagfish: an eel with no jaw, wrapped in its own veil of slime. */
function hagfish(ink: Ink, k: number, T: number) {
  const R = k * 0.25;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 30; i++) {
    const u = i / 30;
    pts.push([R * 1.2 - u * R * 2.6, Math.sin(u * 7 - T * 1.5) * R * 0.18 + Math.sin(u * 2.3) * R * 0.3]);
  }
  const body = new Path2D();
  body.moveTo(...pts[0]);
  pts.forEach((p) => body.lineTo(...p));
  const veil = new Path2D();
  for (let j = 0; j < 4; j++) {
    const off = R * (0.18 + j * 0.12);
    veil.moveTo(pts[0][0], pts[0][1] - off);
    pts.forEach(([x, y], i) => veil.lineTo(x, y - off * (1 + Math.sin(i * 0.4 + T + j) * 0.25)));
  }
  ink.stroke(veil, 0.5, 0.35, ink.f.pal.glow);
  ink.stroke(body, 5.2, 0.9);
  ink.stroke(body, 3.2, 1, ink.water);
  const whisk = new Path2D();
  for (let i = 0; i < 3; i++) {
    whisk.moveTo(...pts[0]);
    whisk.lineTo(pts[0][0] + R * 0.12, pts[0][1] + (i - 1) * R * 0.06);
  }
  ink.stroke(whisk, 0.6, 0.9);
}

/** Giant isopod: a woodlouse the size of a cat, plated, praying, patient. */
function isopod(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  const shell = oval(0, 0, R * 1.2, R * 0.55);
  ink.fill(shell, 0.9);
  ink.stroke(shell, 1.1, 0.95);
  const plates = new Path2D();
  for (let i = 1; i < 8; i++) {
    const x = -R * 1.2 + (i / 8) * R * 2.4;
    const hh = R * 0.55 * Math.sqrt(1 - (x / (R * 1.2)) ** 2);
    plates.moveTo(x, -hh);
    plates.quadraticCurveTo(x + R * 0.06, 0, x, hh);
  }
  ink.stroke(plates, 0.7, 0.8);
  const legs = new Path2D();
  for (let i = 0; i < 7; i++) {
    const x = -R * 0.9 + i * R * 0.3;
    const sw = Math.sin(T * 2 + i * 0.8) * R * 0.05;
    legs.moveTo(x, R * 0.45);
    legs.lineTo(x + sw - R * 0.05, R * 0.75);
  }
  legs.moveTo(R * 1.15, -R * 0.1);
  legs.quadraticCurveTo(R * 1.6, -R * 0.5, R * 1.7, -R * 0.2);
  legs.moveTo(R * 1.15, R * 0.05);
  legs.quadraticCurveTo(R * 1.6, -R * 0.2, R * 1.75, R * 0.05);
  ink.stroke(legs, 0.8, 0.9);
  eyes(ink, [[R * 0.95, -R * 0.25, R * 0.1]], 1, ink.f.pal.glow);
}

/** Greenland shark: old, slow, scarred, its eye clouded by a parasite. */
function sleeper(ink: Ink, k: number, T: number) {
  const R = k * 0.32;
  const sw = Math.sin(T * 0.4) * R * 0.05;
  const body = new Path2D();
  body.moveTo(R * 1.4, 0);
  body.bezierCurveTo(R * 1.2, -R * 0.42, -R * 0.4, -R * 0.45, -R * 1.3, -R * 0.05 + sw);
  body.lineTo(-R * 1.8, -R * 0.45 + sw);
  body.lineTo(-R * 1.65, R * 0.05 + sw);
  body.lineTo(-R * 1.75, R * 0.3 + sw);
  body.lineTo(-R * 1.3, R * 0.08 + sw);
  body.bezierCurveTo(-R * 0.4, R * 0.4, R * 1.1, R * 0.35, R * 1.4, 0);
  body.moveTo(-R * 0.1, -R * 0.4);
  body.lineTo(-R * 0.3, -R * 0.72);
  body.lineTo(-R * 0.45, -R * 0.4);
  ink.fill(body, 0.95, mix(ink.water, [0, 0, 0], 0.5));
  ink.stroke(body, 1.3, 1);
  const scars = new Path2D();
  for (let i = 0; i < 6; i++) {
    const x = R * (0.8 - i * 0.3);
    scars.moveTo(x, -R * 0.2);
    scars.lineTo(x - R * 0.1, R * 0.05);
  }
  ink.stroke(scars, 0.5, 0.6);
  eyes(ink, [[R * 1.05, -R * 0.1, R * 0.06]], 1, ink.f.pal.glow);
  // the parasite trailing from its eye
  const tag = new Path2D();
  tag.moveTo(R * 1.05, -R * 0.04);
  tag.quadraticCurveTo(R * 1.0, R * 0.2, R * 1.1 + Math.sin(T) * R * 0.04, R * 0.32);
  ink.stroke(tag, 0.6, 0.8, ink.f.pal.accent);
}

/** Brittle star: five thin arms, writhing, the disc small and pale. */
function brittlestar(ink: Ink, k: number, T: number) {
  const R = k * 0.06;
  const p = new Path2D();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    let x = Math.cos(a) * R;
    let y = Math.sin(a) * R;
    p.moveTo(x, y);
    let ang = a;
    for (let s = 0; s < 14; s++) {
      ang += Math.sin(T * 1.1 + i * 1.3 + s * 0.4) * 0.18;
      x += Math.cos(ang) * R * 0.38;
      y += Math.sin(ang) * R * 0.38;
      p.lineTo(x, y);
    }
  }
  const disc = new Path2D();
  ring(disc, 0, 0, R);
  ink.stroke(p, 1.4, 0.95);
  ink.fill(disc, 0.9);
  ink.stroke(disc, 1, 1);
}

/** Sea pigs: little pink sausages on legs that are tubes of water, grazing in a herd. */
function seapig(ink: Ink, k: number, T: number) {
  const p = new Path2D();
  for (let j = 0; j < 3; j++) {
    const ox = (j - 1) * k * 0.22;
    const oy = (j % 2) * k * 0.05;
    const R = k * (0.08 - j * 0.01);
    const b = oval(ox, oy, R, R * 0.5);
    p.addPath(b);
    for (let i = 0; i < 5; i++) {
      const x = ox - R * 0.8 + i * R * 0.4;
      p.moveTo(x, oy + R * 0.45);
      p.lineTo(x + Math.sin(T + i + j) * R * 0.08, oy + R * 0.75);
    }
    for (let i = 0; i < 3; i++) {
      p.moveTo(ox - R * 0.2 + i * R * 0.25, oy - R * 0.45);
      p.quadraticCurveTo(ox - R * 0.3 + i * R * 0.3, oy - R * 0.9, ox - R * 0.1 + i * R * 0.3 + Math.sin(T * 0.8 + i) * R * 0.1, oy - R * 1.0);
    }
  }
  ink.fill(p, 0.5);
  ink.stroke(p, 0.9, 0.95, ink.f.invert > 0.35 ? hueTurn(ink.f.pal.accent, 330) : undefined);
}

/** Tripod fish: standing on three long fin rays, facing the current, waiting. */
function tripod(ink: Ink, k: number, T: number) {
  const R = k * 0.16;
  const body = new Path2D();
  body.moveTo(R * 1.1, -R * 0.6);
  body.bezierCurveTo(R * 0.8, -R * 0.9, -R * 0.8, -R * 0.85, -R * 1.2, -R * 0.65);
  body.lineTo(-R * 1.5, -R * 0.85);
  body.lineTo(-R * 1.45, -R * 0.45);
  body.lineTo(-R * 1.2, -R * 0.55);
  body.bezierCurveTo(-R * 0.8, -R * 0.4, R * 0.8, -R * 0.35, R * 1.1, -R * 0.6);
  ink.fill(body, 0.85);
  ink.stroke(body, 1, 0.95);
  const legs = new Path2D();
  legs.moveTo(R * 0.3, -R * 0.45);
  legs.lineTo(R * 0.6, R * 1.6);
  legs.moveTo(R * 0.1, -R * 0.45);
  legs.lineTo(-R * 0.3, R * 1.6);
  legs.moveTo(-R * 1.4, -R * 0.6);
  legs.lineTo(-R * 1.9, R * 1.6);
  // the feelers held up, forward, into the current
  legs.moveTo(R * 0.5, -R * 0.8);
  legs.quadraticCurveTo(R * 1.2, -R * 1.6, R * 1.9 + Math.sin(T * 0.6) * R * 0.1, -R * 1.5);
  legs.moveTo(R * 0.4, -R * 0.8);
  legs.quadraticCurveTo(R * 1.0, -R * 1.8, R * 1.7 + Math.sin(T * 0.6 + 1) * R * 0.1, -R * 1.85);
  ink.stroke(legs, 0.7, 0.9);
  eyes(ink, [[R * 0.85, -R * 0.62, R * 0.05]], 0.8);
}

/** The Lake That Keeps: its body is a brine pool, with a mouth. */
function brineMaw(ink: Ink, k: number, T: number) {
  lake(ink, k * 1.2, stream(5), T, 1);
  const p = new Path2D();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI + Math.PI;
    const x = Math.cos(a) * k * 0.4;
    const y = Math.sin(a) * k * 0.06;
    p.moveTo(x - k * 0.015, y);
    p.lineTo(x, y - k * 0.06 - Math.sin(i * 1.7) * k * 0.02);
    p.lineTo(x + k * 0.015, y);
  }
  ink.stroke(p, 0.9, 0.9);
  eyes(ink, [[-k * 0.2, -k * 0.12, k * 0.02], [k * 0.22, -k * 0.13, k * 0.02]], 1, ink.f.pal.accent);
}

/** Yeti crab: pale, its long arms furred with bacteria it waves to feed. */
function yeti(ink: Ink, k: number, T: number) {
  const R = k * 0.12;
  const shell = oval(0, 0, R, R * 0.7);
  ink.fill(shell, 0.85);
  ink.stroke(shell, 1, 0.95);
  const arms = new Path2D();
  const fur = new Path2D();
  for (const s of [-1, 1]) {
    const wave = Math.sin(T * 1.4 + s) * 0.3;
    const ex = s * R * 2.4;
    const ey = -R * (0.8 + wave);
    arms.moveTo(s * R * 0.8, -R * 0.2);
    arms.quadraticCurveTo(s * R * 1.6, -R * 1.2, ex, ey);
    for (let i = 0; i < 18; i++) {
      const u = i / 17;
      const x = s * R * 0.8 + (ex - s * R * 0.8) * u;
      const y = -R * 0.2 + (ey + R * 0.2) * u - Math.sin(u * Math.PI) * R * 0.6;
      fur.moveTo(x, y);
      fur.lineTo(x + Math.sin(i + T) * R * 0.05, y + R * 0.18);
    }
    for (let i = 0; i < 3; i++) {
      arms.moveTo(s * R * (0.4 + i * 0.25), R * 0.5);
      arms.lineTo(s * R * (0.7 + i * 0.35), R * 1.1);
    }
  }
  ink.stroke(arms, 1, 0.95);
  ink.stroke(fur, 0.4, 0.7);
}

/** Pompeii worm: a tube on a hot chimney, its fleecy back out in the heat. */
function pompeii(ink: Ink, k: number, T: number) {
  const R = k * 0.15;
  const tube = new Path2D();
  tube.moveTo(-R * 0.25, R * 1.2);
  tube.lineTo(-R * 0.2, -R * 0.3);
  tube.moveTo(R * 0.25, R * 1.2);
  tube.lineTo(R * 0.2, -R * 0.3);
  for (let i = 0; i < 6; i++) {
    tube.moveTo(-R * 0.23, R * (1 - i * 0.25));
    tube.lineTo(R * 0.23, R * (1 - i * 0.25));
  }
  ink.stroke(tube, 0.9, 0.95);
  const head = new Path2D();
  const out = 0.5 + 0.5 * Math.sin(T * 0.6);
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.25;
    head.moveTo(0, -R * 0.3);
    head.quadraticCurveTo(Math.cos(a) * R * 0.5, -R * 0.3 + Math.sin(a) * R * 0.4, Math.cos(a) * R * (0.6 + out * 0.3), -R * 0.3 + Math.sin(a) * R * (0.7 + out * 0.3));
  }
  ink.stroke(head, 0.8, 0.95, hueTurn(ink.f.pal.accent, 350));
  shimmer(ink, k * 0.5, stream(2), T, 0.7);
}

/** Scaly-foot snail: a shell, and a foot armoured with scales of iron. */
function scalyfoot(ink: Ink, k: number, T: number) {
  const R = k * 0.13;
  const shell = new Path2D();
  let a = 0;
  let rr = R * 0.05;
  shell.moveTo(0, -R * 0.3);
  for (let i = 0; i < 60; i++) {
    a += 0.22;
    rr *= 1.045;
    shell.lineTo(Math.cos(a) * rr, -R * 0.3 + Math.sin(a) * rr);
  }
  const foot = new Path2D();
  foot.moveTo(-R * 1.3, R * 0.5);
  foot.quadraticCurveTo(0, R * 0.1, R * 1.4, R * 0.5);
  foot.quadraticCurveTo(0, R * 0.8, -R * 1.3, R * 0.5);
  ink.fill(foot, 0.9);
  ink.stroke(foot, 1, 0.95);
  const scales = new Path2D();
  for (let i = 0; i < 14; i++) {
    const x = -R * 1.1 + i * R * 0.18;
    const y = R * 0.5 + Math.sin(i) * R * 0.04;
    scales.moveTo(x, y - R * 0.1);
    scales.lineTo(x + R * 0.08, y);
    scales.lineTo(x, y + R * 0.1);
  }
  ink.stroke(scales, 0.7, 0.9, [0.6, 0.62, 0.66]);
  ink.fill(shell, 0.85);
  ink.stroke(shell, 0.9, 0.95);
  void T;
}

/** A ring of teeth, a lamprey's disc the size of the screen, closing. Used by three hostiles. */
export function ringMaw(ink: Ink, k: number, T: number, close: number, hue: number) {
  const R = k * 0.5;
  const inner = R * (1 - close * 0.75);
  const dark = mix(ink.f.pal.ground, [0, 0, 0], 0.6);
  const lip = new Path2D();
  ring(lip, 0, 0, R);
  ring(lip, 0, 0, inner * 0.92);
  ink.f.ctx.save();
  ink.f.ctx.fillStyle = `rgba(${Math.round(dark[0] * 255)},${Math.round(dark[1] * 255)},${Math.round(dark[2] * 255)},0.92)`;
  ink.f.ctx.fill(lip, 'evenodd');
  ink.f.ctx.restore();
  const edge = mix(ink.line, hueTurn(ink.f.pal.accent, hue), 0.55);
  const teeth = new Path2D();
  const bone = mix(ink.line, [1, 0.97, 0.9], 0.5);
  for (let row = 0; row < 3; row++) {
    const rr = inner + (R - inner) * (0.15 + row * 0.3);
    const n = 16 + row * 6;
    const spin = T * 0.05 * (row % 2 ? -1 : 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + spin + row * 0.2;
      const L = (R - inner) * 0.22 * (0.7 + 0.3 * Math.sin(i * 2.7));
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      teeth.moveTo(ca * rr - sa * L * 0.25, sa * rr + ca * L * 0.25);
      teeth.lineTo(ca * (rr - L), sa * (rr - L));
      teeth.lineTo(ca * rr + sa * L * 0.25, sa * rr - ca * L * 0.25);
    }
  }
  ink.fill(teeth, 0.9, bone);
  ink.stroke(teeth, 0.6, 0.9, bone);
  const rim = new Path2D();
  ring(rim, 0, 0, R);
  ring(rim, 0, 0, inner * 0.92);
  ink.stroke(rim, 2, 1, edge);
  const throat = new Path2D();
  for (let j = 1; j < 4; j++) ring(throat, 0, 0, inner * 0.9 * (j / 4) * (0.9 + 0.1 * Math.sin(T * 2 + j)));
  ink.stroke(throat, 0.7, 0.5, edge);
}

/** Snailfish: pale, soft, tadpole-shaped, the deepest fish there is. */
function snailfish(ink: Ink, k: number, T: number) {
  const R = k * 0.16;
  const p = new Path2D();
  const n = 24;
  const top: Array<[number, number]> = [];
  const bot: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = R * 1.0 - u * R * 3;
    const y = Math.sin(u * 4 - T * 1.1) * R * 0.12 * u;
    const w = R * 0.5 * Math.pow(1 - u, 1.3) + R * 0.02;
    top.push([x, y - w]);
    bot.push([x, y + w]);
  }
  p.moveTo(...top[0]);
  top.forEach((pt) => p.lineTo(...pt));
  for (let i = bot.length - 1; i >= 0; i--) p.lineTo(...bot[i]);
  p.closePath();
  ink.fill(p, 0.45);
  ink.stroke(p, 0.9, 0.85, ink.f.invert > 0.35 ? mix(ink.line, [1, 0.85, 0.85], 0.4) : undefined);
  // you can see its insides through it
  const gut = oval(R * 0.2, R * 0.05, R * 0.3, R * 0.16);
  ink.stroke(gut, 0.5, 0.4, ink.f.pal.accent);
  eyes(ink, [[R * 0.7, -R * 0.12, R * 0.05]], 0.7);
}

/** Supergiant amphipod: a flea as long as a hand, pale, curled. */
function amphipod(ink: Ink, k: number, T: number) {
  const R = k * 0.15;
  const p = new Path2D();
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * 1.05 - (i / 8) * Math.PI * 1.1;
    const x = Math.cos(a) * R;
    const y = -Math.sin(a) * R * 0.75;
    p.addPath(oval(x, y, R * 0.2, R * 0.28, a));
  }
  ink.fill(p, 0.8);
  ink.stroke(p, 0.8, 0.95);
  const legs = new Path2D();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * 1.0 - (i / 7) * Math.PI;
    const x = Math.cos(a) * R * 0.75;
    const y = -Math.sin(a) * R * 0.55;
    legs.moveTo(x, y);
    legs.lineTo(x * 0.6, y + R * 0.5 + Math.sin(T * 3 + i) * R * 0.05);
  }
  legs.moveTo(R * 1.1, 0);
  legs.quadraticCurveTo(R * 1.6, -R * 0.6, R * 1.9, -R * 0.4);
  ink.stroke(legs, 0.6, 0.85);
  eyes(ink, [[R * 1.0, -R * 0.15, R * 0.06]], 0.8);
}

/** Xenophyophore: one single cell, as big as a fist, built up into a crumbling lace. */
function xeno(ink: Ink, k: number, r: () => number, T: number) {
  const R = k * 0.18;
  const p = new Path2D();
  for (let i = 0; i < 26; i++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * R;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.8;
    const s = R * (0.08 + r() * 0.12);
    p.moveTo(x - s, y);
    p.quadraticCurveTo(x, y - s * 1.3, x + s, y);
    p.quadraticCurveTo(x, y + s * 0.6, x - s, y);
  }
  const outline = oval(0, 0, R * 1.05, R * 0.85);
  ink.fill(outline, 0.6);
  ink.stroke(outline, 0.6, 0.4);
  ink.stroke(p, 0.6, 0.9);
  lamp(ink, 0, 0, 1.4, ink.f.pal.glow, 0.4 + 0.3 * Math.sin(T * (TAU / 7)));
}

/** The Keeper of the Stair: a figure on the steps, never seen whole. Too many joints. */
function keeper(ink: Ink, k: number, T: number) {
  stair(ink, k * 0.8, stream(11), 0.6);
  const R = k * 0.3;
  const p = new Path2D();
  const sway = Math.sin(T * 0.3) * R * 0.04;
  p.moveTo(sway, -R * 1.2);
  p.bezierCurveTo(R * 0.25 + sway, -R * 0.8, R * 0.3, R * 0.2, R * 0.15, R * 0.6);
  p.lineTo(-R * 0.15, R * 0.6);
  p.bezierCurveTo(-R * 0.3, R * 0.2, -R * 0.25 + sway, -R * 0.8, sway, -R * 1.2);
  ink.fill(p, 0.95, mix(ink.water, [0, 0, 0], 0.6));
  ink.stroke(p, 1.1, 0.9);
  const arm = new Path2D();
  let x = R * 0.2;
  let y = -R * 0.6;
  arm.moveTo(x, y);
  for (let i = 0; i < 6; i++) {
    const a = 0.4 + i * 0.5 + Math.sin(T * 0.5 + i) * 0.1;
    x += Math.cos(a) * R * 0.18;
    y += Math.sin(a) * R * 0.18;
    arm.lineTo(x, y);
    ring(arm, x, y, R * 0.02);
    arm.moveTo(x, y);
  }
  ink.stroke(arm, 0.8, 0.85);
  lamp(ink, sway, -R * 1.0, 1.2, ink.f.pal.accent, 0.8);
}

/** The headless chicken monster: a sea cucumber dancing, red and see-through. */
function chicken(ink: Ink, k: number, T: number) {
  const R = k * 0.18;
  const flex = Math.sin(T * 0.9) * 0.3;
  const body = new Path2D();
  body.moveTo(-R * 0.4, -R * 0.8);
  body.bezierCurveTo(-R * 0.9, -R * 0.2, -R * 0.6, R * 0.6 + flex * R * 0.2, 0, R * 0.8);
  body.bezierCurveTo(R * 0.6, R * 0.6 - flex * R * 0.2, R * 0.9, -R * 0.2, R * 0.4, -R * 0.8);
  body.quadraticCurveTo(0, -R * (0.6 + flex * 0.2), -R * 0.4, -R * 0.8);
  // the veil it swims with
  const veil = new Path2D();
  veil.moveTo(-R * 0.4, -R * 0.8);
  veil.quadraticCurveTo(-R * 1.1, -R * (1.2 + flex * 0.4), -R * 0.2, -R * 1.25);
  veil.quadraticCurveTo(R * 0.6, -R * (1.4 - flex * 0.3), R * 0.4, -R * 0.8);
  const red = hueTurn(ink.f.pal.accent, 345);
  ink.fill(body, 0.4);
  ink.stroke(body, 1, 0.95, ink.f.invert > 0.35 ? red : undefined);
  ink.stroke(veil, 0.8, 0.7, ink.f.invert > 0.35 ? red : undefined);
  const gut = new Path2D();
  gut.moveTo(-R * 0.1, -R * 0.6);
  gut.bezierCurveTo(R * 0.3, -R * 0.2, -R * 0.3, R * 0.2, R * 0.05, R * 0.6);
  ink.stroke(gut, 0.7, 0.7);
}

/** The Lure With No Fish: a lamp on a stalk, and the stalk goes back into nothing. */
function orphanlure(ink: Ink, k: number, T: number) {
  const R = k * 0.2;
  const stalk = new Path2D();
  stalk.moveTo(-R * 2.5, R * 0.8);
  stalk.bezierCurveTo(-R * 1.2, R * 0.9, -R * 0.4, -R * 1.2, 0, -R * 0.4);
  ink.stroke(stalk, 0.9, 0.7);
  const bulb = new Path2D();
  ring(bulb, 0, -R * 0.35, R * 0.1);
  ink.stroke(bulb, 0.9, 1);
  const pulse = 0.6 + 0.4 * Math.sin(T * (TAU / 7));
  lamp(ink, 0, -R * 0.35, 3.2 * pulse, ink.f.pal.glow, 1);
  const fil = new Path2D();
  for (let i = 0; i < 3; i++) {
    fil.moveTo(0, -R * 0.25);
    fil.quadraticCurveTo((i - 1) * R * 0.2, R * 0.0, (i - 1) * R * 0.3 + Math.sin(T + i) * R * 0.05, R * 0.25);
  }
  ink.stroke(fil, 0.5, 0.7);
}

/** The Inverted Steeple: a church spire hanging point-down, ringing without a bell. */
function steeple(ink: Ink, k: number, T: number) {
  const R = k * 0.3;
  const sway = Math.sin(T * 0.25) * 0.05;
  const ctx = ink.f.ctx;
  ctx.save();
  ctx.rotate(sway);
  const p = new Path2D();
  p.moveTo(-R * 0.35, -R * 1.2);
  p.lineTo(R * 0.35, -R * 1.2);
  p.lineTo(R * 0.35, -R * 0.3);
  p.lineTo(0, R * 1.3);
  p.lineTo(-R * 0.35, -R * 0.3);
  p.closePath();
  ink.fill(p, 0.92, mix(ink.water, [0, 0, 0], 0.45));
  ink.stroke(p, 1.1, 1);
  const win = new Path2D();
  win.moveTo(-R * 0.12, -R * 0.6);
  win.lineTo(-R * 0.12, -R * 0.9);
  win.quadraticCurveTo(0, -R * 1.05, R * 0.12, -R * 0.9);
  win.lineTo(R * 0.12, -R * 0.6);
  win.closePath();
  ink.stroke(win, 0.9, 0.9, ink.f.pal.accent);
  const lines = new Path2D();
  lines.moveTo(-R * 0.35, -R * 0.3);
  lines.lineTo(R * 0.35, -R * 0.3);
  for (let i = 1; i < 5; i++) {
    const y = -R * 0.3 + i * R * 0.3;
    const w = R * 0.35 * (1 - i / 5.3);
    lines.moveTo(-w, y);
    lines.lineTo(w, y);
  }
  ink.stroke(lines, 0.6, 0.6);
  ctx.restore();
  lamp(ink, 0, -R * 0.75, 2, ink.f.pal.accent, 0.5 + 0.3 * Math.sin(T * 1.7));
}

/** The Hymnal: a book drifting open, its pages turning by themselves. */
function hymnal(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  const turn = (T * 0.25) % 1;
  const p = new Path2D();
  p.moveTo(0, R * 0.4);
  p.quadraticCurveTo(-R * 0.6, R * 0.2, -R * 1.1, R * 0.35);
  p.lineTo(-R * 1.1, -R * 0.45);
  p.quadraticCurveTo(-R * 0.6, -R * 0.6, 0, -R * 0.4);
  p.quadraticCurveTo(R * 0.6, -R * 0.6, R * 1.1, -R * 0.45);
  p.lineTo(R * 1.1, R * 0.35);
  p.quadraticCurveTo(R * 0.6, R * 0.2, 0, R * 0.4);
  p.closePath();
  p.moveTo(0, -R * 0.4);
  p.lineTo(0, R * 0.4);
  ink.fill(p, 0.85);
  ink.stroke(p, 1, 0.95);
  const page = new Path2D();
  const a = turn * Math.PI;
  const ex = Math.cos(a) * R * 1.05;
  page.moveTo(0, -R * 0.4);
  page.quadraticCurveTo(ex * 0.5, -R * 0.55 - Math.sin(a) * R * 0.4, ex, -R * 0.45 - Math.sin(a) * R * 0.25);
  page.lineTo(ex, R * 0.35 - Math.sin(a) * R * 0.25);
  page.quadraticCurveTo(ex * 0.5, R * 0.2 - Math.sin(a) * R * 0.4, 0, R * 0.4);
  ink.stroke(page, 0.8, 0.8);
  // staves of music with no notes, only eyes
  const st = new Path2D();
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const y = -R * 0.25 + i * R * 0.12;
      st.moveTo(s * R * 0.15, y);
      st.lineTo(s * R * 0.95, y);
    }
  }
  ink.stroke(st, 0.4, 0.5);
  eyes(ink, [[-R * 0.5, -R * 0.07, R * 0.04], [R * 0.4, R * 0.05, R * 0.04], [R * 0.7, -R * 0.18, R * 0.04]], 0.9, ink.f.pal.accent);
}

/** The Many-Ringed Listener: ear upon ear, opening like a flower. */
function listener(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  const p = new Path2D();
  for (let j = 0; j < 5; j++) {
    const rr = R * (0.2 + j * 0.2) * (1 + Math.sin(T * 0.5 - j * 0.7) * 0.04);
    p.moveTo(rr, 0);
    p.arc(0, 0, rr, 0.35, TAU - 0.35);
  }
  ink.stroke(p, 1, 0.9);
  const ears = new Path2D();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + T * 0.03;
    const x = Math.cos(a) * R * 1.1;
    const y = Math.sin(a) * R * 1.1;
    ears.moveTo(x, y - R * 0.1);
    ears.bezierCurveTo(x + R * 0.12, y - R * 0.14, x + R * 0.12, y + R * 0.06, x, y + R * 0.1);
    ears.moveTo(x + R * 0.04, y - R * 0.04);
    ears.quadraticCurveTo(x + R * 0.07, y, x + R * 0.03, y + R * 0.04);
  }
  ink.stroke(ears, 0.8, 0.85, ink.f.pal.glow);
}

/** The Mirror Eel: an eel and its reflection, swimming against each other. */
function mirroreel(ink: Ink, k: number, T: number) {
  const R = k * 0.3;
  for (const s of [-1, 1]) {
    const p = new Path2D();
    for (let i = 0; i <= 30; i++) {
      const u = i / 30;
      const x = (u - 0.5) * R * 3 * s;
      const y = s * (R * 0.2 + Math.sin(u * 6 + T * 1.2 * s) * R * 0.1);
      if (i === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    ink.stroke(p, 3.6, 0.9);
    ink.stroke(p, 2, 1, ink.water);
    eyes(ink, [[R * 1.45 * s, s * (R * 0.2 + Math.sin(3 + T * 1.2 * s) * R * 0.1) - R * 0.02, R * 0.04]], 1, ink.f.pal.glow);
  }
  const seam = new Path2D();
  seam.moveTo(-R * 1.8, 0);
  seam.lineTo(R * 1.8, 0);
  ink.stroke(seam, 0.4, 0.4, ink.f.pal.glow);
}

/** The Cantor: a throat that sings, all mouth and pleats, coming down at you. */
export function cantor(ink: Ink, k: number, T: number, open: number) {
  const R = k * 0.45;
  const g = 0.3 + open * 0.7;
  const body = new Path2D();
  body.moveTo(-R * 0.7, -R * 1.6);
  body.bezierCurveTo(-R * 0.8, -R * 0.6, -R * 1.1, 0, -R * 0.9 * g - R * 0.2, R * 0.2);
  body.quadraticCurveTo(0, R * (0.2 + g * 0.9), R * 0.9 * g + R * 0.2, R * 0.2);
  body.bezierCurveTo(R * 1.1, 0, R * 0.8, -R * 0.6, R * 0.7, -R * 1.6);
  body.closePath();
  ink.fill(body, 0.94, mix(ink.water, [0, 0, 0], 0.55));
  ink.stroke(body, 1.8, 1, mix(ink.line, ink.f.pal.accent, 0.4));
  const pleats = new Path2D();
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * R * 0.18;
    pleats.moveTo(x * 0.7, -R * 1.5);
    pleats.quadraticCurveTo(x * 1.1, -R * 0.6, x * (0.9 + g * 0.3), R * 0.2);
  }
  ink.stroke(pleats, 0.6, 0.55);
  const mouth = oval(0, R * 0.25, R * 0.8 * g, R * 0.25 * g);
  ink.fill(mouth, 0.96, [0, 0, 0]);
  const teeth = new Path2D();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const x = Math.cos(a) * R * 0.8 * g;
    const y = R * 0.25 + Math.sin(a) * R * 0.25 * g;
    teeth.moveTo(x, y);
    teeth.lineTo(x * 0.82, R * 0.25 + (y - R * 0.25) * 0.6);
  }
  ink.stroke(teeth, 1, 0.95, mix(ink.line, [1, 0.97, 0.9], 0.5));
  // the song, as rings coming off it
  const song = new Path2D();
  for (let j = 0; j < 3; j++) {
    const s = ((T * 0.6 + j / 3) % 1);
    song.addPath(oval(0, R * 0.25, R * (0.9 + s * 1.2), R * (0.3 + s * 0.5)));
  }
  ink.stroke(song, 0.6, 0.35, ink.f.pal.accent);
}

/** The Dreamer's Finger: a single vast finger, coming up out of the floor, pointing. */
function finger(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  const bend = Math.sin(T * 0.15) * 0.08;
  const p = new Path2D();
  p.moveTo(-R * 0.45, R * 2);
  p.bezierCurveTo(-R * 0.5, R * 0.6, -R * 0.4 + bend * R, -R * 0.8, -R * 0.2 + bend * R * 2, -R * 1.4);
  p.quadraticCurveTo(bend * R * 2, -R * 1.65, R * 0.2 + bend * R * 2, -R * 1.4);
  p.bezierCurveTo(R * 0.4 + bend * R, -R * 0.8, R * 0.5, R * 0.6, R * 0.45, R * 2);
  ink.fill(p, 0.93, mix(ink.water, [0, 0, 0], 0.4));
  ink.stroke(p, 1.2, 1);
  const k1 = new Path2D();
  for (const y of [-R * 0.55, R * 0.45]) {
    for (let i = 0; i < 3; i++) {
      k1.moveTo(-R * 0.35, y + i * R * 0.06);
      k1.quadraticCurveTo(0, y + i * R * 0.06 - R * 0.05, R * 0.35, y + i * R * 0.06);
    }
  }
  const nail = new Path2D();
  nail.moveTo(-R * 0.13 + bend * R * 2, -R * 1.35);
  nail.quadraticCurveTo(bend * R * 2, -R * 1.55, R * 0.13 + bend * R * 2, -R * 1.35);
  nail.lineTo(R * 0.12 + bend * R * 2, -R * 1.12);
  nail.lineTo(-R * 0.12 + bend * R * 2, -R * 1.12);
  nail.closePath();
  ink.stroke(k1, 0.6, 0.6);
  ink.stroke(nail, 0.9, 0.85, ink.f.pal.accent);
}

/** The Watchers: a sky of eyes, opening one after another as you pass. */
function watchers(ink: Ink, k: number, T: number) {
  const r = stream(77);
  for (let i = 0; i < 9; i++) {
    const x = (r() - 0.5) * k * 1.0;
    const y = (r() - 0.5) * k * 0.6;
    const W = k * (0.04 + r() * 0.05);
    const cyc = (T * 0.6 + i * 1.7) % 6;
    const open = cyc < 0.3 ? 1 - cyc / 0.3 : cyc < 0.6 ? (cyc - 0.3) / 0.3 : 1;
    const lid = new Path2D();
    lid.moveTo(x - W, y);
    lid.quadraticCurveTo(x, y - W * 0.6 * open, x + W, y);
    lid.quadraticCurveTo(x, y + W * 0.6 * open, x - W, y);
    ink.fill(lid, 0.9, mix(ink.water, [0, 0, 0], 0.4));
    ink.stroke(lid, 0.9, 0.95);
    if (open > 0.3) {
      const iris = new Path2D();
      ring(iris, x, y, W * 0.28 * open);
      ink.stroke(iris, 0.9, 1, ink.f.pal.accent);
    }
  }
}

/** The Last Diver: an old brass helmet suit, standing, the glass dark. Its lamp still on. */
function lastdiver(ink: Ink, k: number, T: number) {
  const R = k * 0.2;
  const drift = Math.sin(T * 0.3) * R * 0.05;
  const helm = new Path2D();
  ring(helm, drift, -R * 1.1, R * 0.45);
  const port = new Path2D();
  ring(port, drift + R * 0.05, -R * 1.1, R * 0.22);
  const suit = new Path2D();
  suit.moveTo(-R * 0.5 + drift, -R * 0.7);
  suit.quadraticCurveTo(-R * 0.7, 0, -R * 0.45, R * 0.4);
  suit.lineTo(-R * 0.5, R * 1.4);
  suit.lineTo(-R * 0.1, R * 1.4);
  suit.lineTo(0, R * 0.6);
  suit.lineTo(R * 0.1, R * 1.4);
  suit.lineTo(R * 0.5, R * 1.4);
  suit.lineTo(R * 0.45, R * 0.4);
  suit.quadraticCurveTo(R * 0.7, 0, R * 0.5 + drift, -R * 0.7);
  suit.closePath();
  suit.moveTo(-R * 0.55, -R * 0.4);
  suit.quadraticCurveTo(-R * 0.95, R * 0.1, -R * 0.8, R * 0.55);
  suit.moveTo(R * 0.55, -R * 0.4);
  suit.quadraticCurveTo(R * 0.95, R * 0.1, R * 0.8, R * 0.55);
  ink.fill(suit, 0.88);
  ink.stroke(suit, 1, 0.95);
  ink.fill(helm, 0.9);
  ink.stroke(helm, 1.2, 1);
  ink.fill(port, 0.96, [0, 0, 0]);
  ink.stroke(port, 1.2, 1, ink.f.pal.accent);
  const bolts = new Path2D();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    ring(bolts, drift + R * 0.05 + Math.cos(a) * R * 0.3, -R * 1.1 + Math.sin(a) * R * 0.3, R * 0.025);
  }
  ink.stroke(bolts, 0.6, 0.8);
  const hose = new Path2D();
  hose.moveTo(drift - R * 0.3, -R * 1.45);
  hose.bezierCurveTo(-R * 0.8, -R * 2.2, R * 0.4, -R * 2.6, -R * 0.2, -R * 3.4);
  ink.stroke(hose, 1.2, 0.6);
  lamp(ink, drift + R * 0.4, -R * 1.45, 2.2, ink.f.pal.glow, 0.6 + 0.3 * Math.sin(T * 0.9));
}

// ------------------------------------------------------------ the third batch

/** A body drawn as a run of points along a spine, with a width at each point: the outline of a fish or a worm. */
function tube(pts: Array<[number, number]>, widths: number[]): Path2D {
  const p = new Path2D();
  const top: Array<[number, number]> = [];
  const bot: Array<[number, number]> = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[Math.min(pts.length - 1, i + 1)];
    const [px, py] = pts[Math.max(0, i - 1)];
    let dx = nx - px;
    let dy = ny - py;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    top.push([x - dy * widths[i], y + dx * widths[i]]);
    bot.push([x + dy * widths[i], y - dx * widths[i]]);
  }
  p.moveTo(...top[0]);
  top.forEach((q) => p.lineTo(...q));
  for (let i = bot.length - 1; i >= 0; i--) p.lineTo(...bot[i]);
  p.closePath();
  return p;
}

/** Flamboyant cuttlefish: walking on its arms, bands of colour rolling over it. */
function cuttle(ink: Ink, k: number, T: number) {
  const R = k * 0.16;
  const body = oval(0, -R * 0.2, R * 1.1, R * 0.5);
  ink.fill(body, 0.85);
  ink.stroke(body, 1, 0.95);
  const fin = new Path2D();
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const x = -R * 1.05 + u * R * 2.1;
    const y = -R * 0.2 + Math.sqrt(Math.max(0, 1 - ((x / (R * 1.1)) ** 2))) * R * 0.55 + Math.sin(u * 14 - T * 4) * R * 0.04;
    if (i === 0) fin.moveTo(x, y);
    else fin.lineTo(x, y);
  }
  ink.stroke(fin, 0.6, 0.8);
  const { ctx } = ink.f;
  ctx.save();
  ctx.clip(body);
  for (let b = 0; b < 8; b++) {
    const x = -R * 1.3 + (((b / 8 + T * 0.25) % 1) * R * 2.6);
    const band = new Path2D();
    band.moveTo(x, -R * 0.8);
    band.quadraticCurveTo(x + R * 0.15, -R * 0.2, x, R * 0.4);
    ink.stroke(band, 3, 0.55, hueTurn(ink.f.pal.accent, b * 40));
  }
  ctx.restore();
  const arms = new Path2D();
  for (let i = 0; i < 4; i++) {
    const step = Math.sin(T * 1.6 + i * 1.5);
    const bx = R * (0.7 + i * 0.12);
    arms.moveTo(bx, 0);
    arms.quadraticCurveTo(bx + R * 0.3, R * 0.3, bx + R * (0.4 + step * 0.1), R * 0.65);
  }
  for (let i = 0; i < 3; i++) {
    arms.moveTo(R * 1.05, -R * 0.15 + i * R * 0.08);
    arms.quadraticCurveTo(R * 1.4, -R * 0.2 + i * R * 0.1, R * 1.55, -R * 0.1 + i * R * 0.12);
  }
  ink.stroke(arms, 0.9, 0.95);
  eyes(ink, [[R * 0.75, -R * 0.35, R * 0.08]]);
}

/** Mantis shrimp: armoured segments, club arms folded, eyes on stalks looking two ways. */
function mantis(ink: Ink, k: number, T: number) {
  const R = k * 0.14;
  const segs = new Path2D();
  for (let i = 0; i < 7; i++) {
    const x = R * (0.9 - i * 0.32);
    segs.addPath(oval(x, Math.sin(i * 0.5 + T) * R * 0.03, R * 0.2, R * (0.32 - i * 0.02)));
  }
  const tail = new Path2D();
  tail.moveTo(-R * 1.15, 0);
  tail.lineTo(-R * 1.6, -R * 0.3);
  tail.lineTo(-R * 1.7, 0);
  tail.lineTo(-R * 1.6, R * 0.3);
  tail.closePath();
  ink.fill(segs, 0.8);
  const col = ink.f.invert > 0.35 ? hueTurn(ink.f.pal.accent, 120) : undefined;
  ink.stroke(segs, 0.9, 0.95, col);
  ink.stroke(tail, 0.9, 0.95, col);
  const strike = Math.max(0, Math.sin(T * 0.7)) ** 12;
  const club = new Path2D();
  club.moveTo(R * 1.0, R * 0.2);
  club.lineTo(R * (1.3 + strike * 0.6), R * 0.55);
  club.lineTo(R * (1.6 + strike * 0.9), R * (0.35 - strike * 0.3));
  ring(club, R * (1.6 + strike * 0.9), R * (0.35 - strike * 0.3), R * 0.08);
  ink.stroke(club, 1.4, 1);
  const stalks = new Path2D();
  for (const s2 of [-1, 1]) {
    const ex = R * (1.25 + Math.sin(T * 0.9 + s2) * 0.08);
    const ey = -R * (0.5 + s2 * 0.12);
    stalks.moveTo(R * 1.05, -R * 0.15);
    stalks.lineTo(ex, ey);
    stalks.addPath(oval(ex, ey, R * 0.09, R * 0.06, s2 * 0.5));
  }
  ink.stroke(stalks, 0.9, 1, ink.f.pal.glow);
  if (strike > 0.5) lamp(ink, R * (1.65 + strike * 0.9), R * (0.35 - strike * 0.3), 3, ink.f.pal.glow, strike);
}

/** Pyrosome: a long sleeve of thousands of glowing animals; light ripples along it when touched. */
function pyrosome(ink: Ink, k: number, T: number) {
  const L = k * 0.75;
  const W = k * 0.07;
  const sleeve = new Path2D();
  sleeve.moveTo(-L / 2, -W * 0.8);
  sleeve.quadraticCurveTo(0, -W * 1.1, L / 2, -W);
  sleeve.lineTo(L / 2, W);
  sleeve.quadraticCurveTo(0, W * 1.1, -L / 2, W * 0.6);
  sleeve.closePath();
  ink.fill(sleeve, 0.5);
  ink.stroke(sleeve, 0.9, 0.85);
  ink.stroke(oval(L / 2, 0, W * 0.3, W), 0.9, 0.9);
  for (let i = 0; i < 46; i++) {
    const u = (i % 23) / 22;
    const row = i < 23 ? -0.45 : 0.45;
    const x = -L / 2 + u * L;
    const y = row * W * (0.7 + u * 0.3);
    const wave = Math.max(0, Math.sin(u * 9 - T * 3)) ** 3;
    lamp(ink, x, y, 0.8 + wave, hueTurn(ink.f.pal.glow, 200), 0.25 + 0.75 * wave);
  }
}

/** Hatchetfish: thin as a blade of silver, its belly a row of lights. */
function hatchet(ink: Ink, k: number, T: number) {
  const R = k * 0.12;
  const p = new Path2D();
  p.moveTo(R * 0.8, -R * 0.4);
  p.lineTo(-R * 0.4, -R * 0.5);
  p.lineTo(-R * 0.7, -R * 0.2);
  p.lineTo(-R * 1.1, -R * 0.35);
  p.lineTo(-R * 1.1, R * 0.05);
  p.lineTo(-R * 0.7, -R * 0.05);
  p.quadraticCurveTo(-R * 0.2, R * 0.9, R * 0.3, R * 0.6);
  p.quadraticCurveTo(R * 0.75, R * 0.3, R * 0.8, -R * 0.4);
  ink.fill(p, 0.85, ink.f.invert > 0.35 ? mix(ink.water, [0.8, 0.85, 0.9], 0.25) : undefined);
  ink.stroke(p, 1, 0.95);
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    lamp(ink, -R * 0.55 + u * R * 1.1, R * (0.1 + Math.sin(u * Math.PI) * 0.55), 0.9, ink.f.pal.glow, 0.6 + 0.3 * Math.sin(T + i));
  }
  eyes(ink, [[R * 0.45, -R * 0.2, R * 0.16]], 1);
}

/** Giant squid: you only see the eye, then the arms going away into the dark. */
function giantsquid(ink: Ink, k: number, T: number) {
  const R = k * 0.38;
  const mantle = new Path2D();
  mantle.moveTo(-R * 2.2, 0);
  mantle.bezierCurveTo(-R * 1.4, -R * 0.55, -R * 0.2, -R * 0.6, R * 0.35, -R * 0.4);
  mantle.lineTo(R * 0.35, R * 0.4);
  mantle.bezierCurveTo(-R * 0.2, R * 0.6, -R * 1.4, R * 0.55, -R * 2.2, 0);
  ink.fill(mantle, 0.92, mix(ink.water, [0, 0, 0], 0.4));
  ink.stroke(mantle, 1.1, 0.9);
  const arms = new Path2D();
  for (let i = 0; i < 8; i++) {
    const a = (i - 3.5) * 0.12;
    arms.moveTo(R * 0.35, a * R * 2);
    for (let s2 = 1; s2 <= 12; s2++) {
      const u = s2 / 12;
      arms.lineTo(R * (0.35 + u * 2.2), a * R * 2 * (1 + u) + Math.sin(T * 0.8 + i + u * 5) * R * 0.12 * u);
    }
  }
  ink.stroke(arms, 1.3, 0.85);
  const iris = new Path2D();
  ring(iris, R * 0.05, -R * 0.05, R * 0.27);
  ink.fill(iris, 0.95, [0, 0, 0]);
  ink.stroke(iris, 1.6, 1, ink.f.pal.glow);
  const look = Math.sin(T * 0.15) * R * 0.05;
  const pupil = new Path2D();
  ring(pupil, R * 0.05 + look, -R * 0.05, R * 0.12);
  ink.stroke(pupil, 1, 0.9, ink.f.pal.accent);
}

/** Oarfish: a silver ribbon standing upright, a red crest along its whole length. */
function oarfish(ink: Ink, k: number, T: number) {
  const L = k * 1.1;
  const pts: Array<[number, number]> = [];
  const wd: number[] = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    pts.push([Math.sin(u * 5 - T * 0.8) * k * 0.05 * u, -L * 0.5 + u * L]);
    wd.push(k * 0.035 * (1 - u * 0.85) + k * 0.004);
  }
  const body = tube(pts, wd);
  ink.fill(body, 0.85);
  ink.stroke(body, 1, 0.95);
  const crest = new Path2D();
  for (let i = 0; i <= 40; i++) {
    const [x, y] = pts[i];
    crest.moveTo(x - wd[i], y);
    crest.lineTo(x - wd[i] - k * (i < 4 ? 0.09 : 0.025) * (1 + Math.sin(T * 3 + i) * 0.2), y - k * 0.012);
  }
  ink.stroke(crest, 0.7, 0.95, hueTurn(ink.f.pal.accent, 350));
  eyes(ink, [[pts[1][0] + wd[1] * 0.3, pts[1][1], k * 0.012]], 1);
}

/** The faceless cusk eel: soft, grey, and where a face should be, nothing. */
function faceless(ink: Ink, k: number, T: number) {
  const pts: Array<[number, number]> = [];
  const wd: number[] = [];
  for (let i = 0; i <= 30; i++) {
    const u = i / 30;
    pts.push([k * 0.35 - u * k * 0.8, Math.sin(u * 4 - T * 1.1) * k * 0.025 * u]);
    wd.push(k * 0.07 * Math.sin(Math.min(1, u * 1.2 + 0.25) * Math.PI) * (1 - u * 0.5) + k * 0.004);
  }
  const body = tube(pts, wd);
  ink.fill(body, 0.85);
  ink.stroke(body, 1, 0.9);
  const fin = new Path2D();
  for (let i = 4; i <= 30; i++) {
    fin.lineTo(pts[i][0], pts[i][1] - wd[i] - k * 0.015);
  }
  ink.stroke(fin, 0.5, 0.6);
  // the snout where the face should be: smooth, two small holes
  const nose = new Path2D();
  ring(nose, k * 0.36, -k * 0.012, k * 0.005);
  ring(nose, k * 0.36, k * 0.012, k * 0.005);
  ink.stroke(nose, 0.6, 0.8);
}

/** Ghost shark: a huge pale eye, wing fins, a whip tail, and its lateral lines like stitches. */
function ghostshark(ink: Ink, k: number, T: number) {
  const R = k * 0.2;
  const flap = Math.sin(T * 0.9) * 0.25;
  const pts: Array<[number, number]> = [];
  const wd: number[] = [];
  for (let i = 0; i <= 30; i++) {
    const u = i / 30;
    pts.push([R * 1.2 - u * R * 3.6, Math.sin(u * 3 - T * 0.9) * R * 0.08 * u]);
    wd.push(R * 0.38 * Math.sin(Math.min(1, u * 1.6 + 0.2) * Math.PI) * (1 - u * 0.7) + R * 0.01);
  }
  const body = tube(pts, wd);
  const wing = new Path2D();
  wing.moveTo(R * 0.6, R * 0.2);
  wing.quadraticCurveTo(R * 0.2, R * (1.1 + flap), -R * 0.5, R * (0.9 + flap));
  wing.quadraticCurveTo(-R * 0.1, R * 0.35, R * 0.1, R * 0.25);
  ink.fill(body, 0.85);
  ink.stroke(body, 1, 0.95);
  ink.fill(wing, 0.7);
  ink.stroke(wing, 0.9, 0.9);
  const stitch = new Path2D();
  for (let i = 3; i < 22; i++) {
    const [x, y] = pts[i];
    stitch.moveTo(x - R * 0.04, y - R * 0.05);
    stitch.lineTo(x + R * 0.04, y + R * 0.05);
  }
  ink.stroke(stitch, 0.7, 0.8, ink.f.pal.accent);
  eyes(ink, [[R * 0.85, -R * 0.1, R * 0.13]], 1, ink.f.pal.glow);
}

/** The Bellman: a tall robed figure, swinging a bell with no tongue. */
function bellman(ink: Ink, k: number, T: number) {
  const R = k * 0.25;
  const robe = new Path2D();
  robe.moveTo(0, -R * 1.3);
  robe.bezierCurveTo(R * 0.3, -R * 1.2, R * 0.35, -R * 0.2, R * 0.55, R * 1.4);
  robe.lineTo(-R * 0.55, R * 1.4);
  robe.bezierCurveTo(-R * 0.35, -R * 0.2, -R * 0.3, -R * 1.2, 0, -R * 1.3);
  ink.fill(robe, 0.93, mix(ink.water, [0, 0, 0], 0.5));
  ink.stroke(robe, 1.1, 0.9);
  const hood = new Path2D();
  hood.moveTo(-R * 0.18, -R * 0.95);
  hood.quadraticCurveTo(0, -R * 1.45, R * 0.18, -R * 0.95);
  hood.quadraticCurveTo(0, -R * 0.85, -R * 0.18, -R * 0.95);
  ink.fill(hood, 0.98, [0, 0, 0]);
  const swing = Math.sin(T * 1.3) * 0.5;
  const hx = R * 0.3;
  const hy = -R * 0.35;
  const bx = hx + Math.sin(swing) * R * 0.7;
  const by = hy + Math.cos(swing) * R * 0.7;
  const arm = new Path2D();
  arm.moveTo(R * 0.15, -R * 0.6);
  arm.lineTo(hx, hy);
  arm.lineTo(bx, by - R * 0.15);
  ink.stroke(arm, 1, 0.9);
  const bell = new Path2D();
  bell.moveTo(bx - R * 0.12, by - R * 0.15);
  bell.quadraticCurveTo(bx - R * 0.14, by + R * 0.1, bx - R * 0.25, by + R * 0.2);
  bell.lineTo(bx + R * 0.25, by + R * 0.2);
  bell.quadraticCurveTo(bx + R * 0.14, by + R * 0.1, bx + R * 0.12, by - R * 0.15);
  bell.closePath();
  ink.fill(bell, 0.9);
  ink.stroke(bell, 1.1, 1, ink.f.pal.accent);
  const peal = Math.abs(Math.cos(T * 1.3));
  if (peal > 0.9) {
    const rings = new Path2D();
    for (let j = 1; j < 4; j++) ring(rings, bx, by, R * 0.3 * j * (1 + (1 - peal) * 8));
    ink.stroke(rings, 0.5, 0.4, ink.f.pal.accent);
  }
}

/** The Empty Cradle: rocking slowly in open water, a blanket trailing like weed. */
function cradle(ink: Ink, k: number, T: number) {
  const R = k * 0.2;
  const rock = Math.sin(T * 0.7) * 0.18;
  const { ctx } = ink.f;
  ctx.save();
  ctx.rotate(rock);
  const p = new Path2D();
  p.moveTo(-R, -R * 0.2);
  p.lineTo(-R * 0.85, R * 0.35);
  p.lineTo(R * 0.85, R * 0.35);
  p.lineTo(R, -R * 0.2);
  p.moveTo(-R * 1.15, R * 0.35);
  p.quadraticCurveTo(0, R * 0.75, R * 1.15, R * 0.35);
  for (let i = 0; i < 9; i++) {
    const x = -R * 0.85 + i * R * 0.21;
    p.moveTo(x, -R * 0.15);
    p.lineTo(x, R * 0.35);
  }
  p.moveTo(-R, -R * 0.2);
  p.lineTo(R, -R * 0.2);
  const hood = new Path2D();
  hood.moveTo(R * 0.4, -R * 0.2);
  hood.quadraticCurveTo(R * 0.9, -R * 0.9, R * 1.05, -R * 0.2);
  ink.stroke(p, 1, 0.95);
  ink.stroke(hood, 1, 0.9);
  const cloth = new Path2D();
  cloth.moveTo(-R * 0.8, -R * 0.1);
  for (let i = 1; i <= 12; i++) cloth.lineTo(-R * (0.8 + i * 0.1), -R * 0.1 + R * 0.12 * i + Math.sin(T + i * 0.6) * R * 0.08);
  ink.stroke(cloth, 1.6, 0.55);
  ctx.restore();
}

/** The One on Strings: a jointed shape, too many limbs, hung from threads that go up out of sight. */
function puppet(ink: Ink, k: number, T: number) {
  const R = k * 0.25;
  const top = -k * 1.2;
  const joints: Array<[number, number]> = [];
  const body: Array<[number, number]> = [
    [0, -R * 0.9],
    [0, -R * 0.2],
    [0, R * 0.5],
  ];
  for (let i = 0; i < 6; i++) {
    const s2 = i % 2 ? 1 : -1;
    const lvl = Math.floor(i / 2);
    const lift = Math.sin(T * 0.9 + i * 1.7) * 0.4;
    joints.push([s2 * R * (0.45 + lvl * 0.1), -R * (0.6 - lvl * 0.55) - lift * R * 0.3]);
    joints.push([s2 * R * (0.75 + lvl * 0.1), -R * (0.2 - lvl * 0.55) - lift * R * 0.6]);
  }
  const strings = new Path2D();
  [body[0], ...joints.filter((_, i) => i % 2 === 1)].forEach(([x, y], i) => {
    strings.moveTo(x, y);
    strings.lineTo(x * 0.4 + Math.sin(T * 0.3 + i) * R * 0.05, top);
  });
  ink.stroke(strings, 0.4, 0.5);
  const limbs = new Path2D();
  limbs.moveTo(...body[0]);
  body.forEach((p) => limbs.lineTo(...p));
  for (let i = 0; i < 6; i++) {
    const lvl = Math.floor(i / 2);
    const [ax, ay] = body[Math.min(2, lvl)];
    limbs.moveTo(ax, ay);
    limbs.lineTo(...joints[i * 2]);
    limbs.lineTo(...joints[i * 2 + 1]);
  }
  ink.stroke(limbs, 1.6, 0.95);
  const knots = new Path2D();
  [...body, ...joints].forEach(([x, y]) => ring(knots, x, y, R * 0.035));
  ink.fill(knots, 0.9);
  ink.stroke(knots, 0.8, 1);
  const head = new Path2D();
  head.addPath(oval(0, -R * 1.1, R * 0.16, R * 0.2));
  ink.fill(head, 0.9);
  ink.stroke(head, 1, 1);
  eyes(ink, [[-R * 0.06, -R * 1.12, R * 0.035], [R * 0.06, -R * 1.12, R * 0.035]], 1, ink.f.pal.accent);
}

/** Your Echo: the outline of a diver, you, a breath behind, dotted like a trace on a chart. */
function echo(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  const { ctx } = ink.f;
  ctx.save();
  ctx.setLineDash([R * 0.08, R * 0.06]);
  const p = new Path2D();
  ring(p, 0, -R * 1.0, R * 0.25);
  p.moveTo(-R * 0.2, -R * 0.75);
  p.quadraticCurveTo(-R * 0.4, 0, -R * 0.25, R * 0.4);
  p.lineTo(-R * 0.35 + Math.sin(T) * R * 0.1, R * 1.3);
  p.moveTo(R * 0.2, -R * 0.75);
  p.quadraticCurveTo(R * 0.4, 0, R * 0.25, R * 0.4);
  p.lineTo(R * 0.35 - Math.sin(T) * R * 0.1, R * 1.3);
  p.moveTo(-R * 0.25, -R * 0.55);
  p.lineTo(-R * 0.7, -R * 0.1 + Math.sin(T * 0.7) * R * 0.1);
  p.moveTo(R * 0.25, -R * 0.55);
  p.lineTo(R * 0.7, -R * 0.1 - Math.sin(T * 0.7) * R * 0.1);
  const a = 0.45 + 0.35 * Math.sin(T * (TAU / 7));
  ink.stroke(p, 1.1, a, ink.f.pal.glow);
  ctx.restore();
  lamp(ink, R * 0.12, -R * 1.25, 1.6, ink.f.pal.glow, a);
}

// ------------------------------------------------------------ reefs

/**
 * A coral reef in the last of the light, engraved: a mound of rock and old coral,
 * staghorn branching up out of it, a table coral on its stalk, brain domes, anemones
 * reaching, and small hard fish keeping close to the holes. It sits low on its side.
 */
function reef(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const W = k * (0.9 + r() * 0.4);
  // the mound: old coral rock, lumpy, rounded, falling away at the sides
  const base = new Path2D();
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    const x = (u - 0.5) * W * 1.2;
    const y = k * 0.32 - Math.pow(Math.sin(u * Math.PI), 0.7) * k * (0.2 + r() * 0.07);
    pts.push([x, y]);
  }
  base.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    base.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  base.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  ink.fill(base, 0.55);
  ink.stroke(base, 1, fade);
  // its grain, hatched
  const hatch = new Path2D();
  for (let i = 1; i < pts.length - 1; i += 1) {
    const [x, y] = pts[i];
    hatch.moveTo(x, y + k * 0.015);
    hatch.lineTo(x - k * 0.03, y + k * 0.06 + r() * k * 0.04);
  }
  ink.stroke(hatch, 0.5, fade * 0.5);
  const pits = new Path2D();
  for (let i = 0; i < 26; i++) ring(pits, (r() - 0.5) * W * 0.9, k * (0.2 + r() * 0.1), k * (0.004 + r() * 0.008));
  ink.stroke(pits, 0.5, fade * 0.6);
  // staghorn: forking branches with blunt tips
  const stag = new Path2D();
  const tips: Array<[number, number]> = [];
  const grow = (x: number, y: number, a: number, L: number, d: number) => {
    const sw = Math.sin(T * 0.25 + x * 0.02) * 0.02;
    const ex = x + Math.cos(a + sw) * L;
    const ey = y + Math.sin(a + sw) * L;
    stag.moveTo(x, y);
    stag.lineTo(ex, ey);
    if (d > 0) {
      grow(ex, ey, a - 0.35 - r() * 0.25, L * 0.75, d - 1);
      if (r() < 0.8) grow(ex, ey, a + 0.3 + r() * 0.25, L * 0.72, d - 1);
    } else tips.push([ex, ey]);
  };
  const clumps = 2 + Math.floor(r() * 2);
  for (let c = 0; c < clumps; c++) grow((r() - 0.5) * W * 0.8, k * 0.08, -Math.PI / 2 + (r() - 0.5) * 0.5, k * (0.09 + r() * 0.04), 3);
  ink.stroke(stag, 2.2, fade);
  ink.stroke(stag, 1, fade, ink.water);
  const caps = new Path2D();
  tips.forEach(([x, y]) => ring(caps, x, y, k * 0.008));
  ink.stroke(caps, 0.7, fade);
  // a table coral: a flat plate on a stalk, ribbed underneath
  const tx = (r() - 0.5) * W * 0.6;
  const tw = k * (0.18 + r() * 0.08);
  const table = new Path2D();
  table.moveTo(tx, k * 0.08);
  table.lineTo(tx, -k * 0.1);
  table.addPath(oval(tx, -k * 0.11, tw, tw * 0.13));
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - 0.5;
    table.moveTo(tx, -k * 0.1);
    table.lineTo(tx + u * tw * 1.9, -k * 0.11 + tw * 0.08 * (1 - Math.abs(u)));
  }
  ink.fill(oval(tx, -k * 0.11, tw, tw * 0.13), 0.8);
  ink.stroke(table, 0.8, fade);
  // anemones: a column and a crown of tentacles that reach and draw back
  const an = new Path2D();
  for (let a = 0; a < 3; a++) {
    const ax = (r() - 0.5) * W;
    const ay = k * (0.03 + r() * 0.06);
    const reach = 0.75 + 0.25 * Math.sin(T * 0.8 + a * 2);
    an.moveTo(ax - k * 0.02, ay + k * 0.05);
    an.lineTo(ax - k * 0.025, ay);
    an.moveTo(ax + k * 0.02, ay + k * 0.05);
    an.lineTo(ax + k * 0.025, ay);
    for (let t = 0; t < 14; t++) {
      const ang = -Math.PI / 2 + (t - 6.5) * 0.2;
      const L = k * 0.07 * reach;
      an.moveTo(ax, ay);
      an.quadraticCurveTo(ax + Math.cos(ang) * L * 0.6 + Math.sin(T + t) * k * 0.006, ay + Math.sin(ang) * L * 0.6, ax + Math.cos(ang) * L, ay + Math.sin(ang) * L);
    }
  }
  ink.stroke(an, 0.6, fade, ink.f.invert > 0.35 ? hueTurn(ink.f.pal.accent, 300) : undefined);
  // brain domes, ridged
  const dome = new Path2D();
  for (let b = 0; b < 2; b++) {
    const bx = (r() - 0.5) * W;
    const R = k * (0.05 + r() * 0.03);
    dome.moveTo(bx - R, k * 0.12);
    dome.quadraticCurveTo(bx, k * 0.12 - R * 1.6, bx + R, k * 0.12);
    for (let i = 1; i < 4; i++) {
      dome.moveTo(bx - R * (1 - i * 0.25), k * 0.12);
      dome.quadraticCurveTo(bx + Math.sin(i * 3) * R * 0.2, k * 0.12 - R * (1.6 - i * 0.4), bx + R * (1 - i * 0.25), k * 0.12);
    }
  }
  ink.stroke(dome, 0.7, fade);
  // fish keeping close, darting
  const fishes = new Path2D();
  for (let f = 0; f < 5; f++) {
    const a = T * 0.5 + f * 1.3;
    const fx = Math.cos(a) * W * 0.35 + (r() - 0.5) * k * 0.1;
    const fy = -k * 0.15 + Math.sin(a * 1.3) * k * 0.05;
    ink.fish(fishes, fx, fy, Math.sin(a) > 0 ? Math.PI : 0, k * 0.06);
  }
  ink.stroke(fishes, 0.7, fade * 0.9);
}

/**
 * A cold-water coral reef, below the light: white branching Lophelia, each tip a
 * cup with a polyp in it, old dead coral grey underneath, and the long arms of a
 * squat lobster feeling out from a crevice.
 */
function coldreef(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const W = k * (0.8 + r() * 0.4);
  const rubble = new Path2D();
  for (let i = 0; i < 30; i++) {
    const x = (r() - 0.5) * W;
    const y = k * (0.18 + r() * 0.1);
    const a = r() * Math.PI;
    const L = k * (0.02 + r() * 0.03);
    rubble.moveTo(x - Math.cos(a) * L, y - Math.sin(a) * L);
    rubble.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
  }
  ink.stroke(rubble, 0.6, fade * 0.6);
  const live = new Path2D();
  const cups: Array<[number, number, number]> = [];
  const grow = (x: number, y: number, a: number, L: number, d: number) => {
    let cx = x;
    let cy = y;
    let ca = a;
    for (let s = 0; s < 3; s++) {
      ca += (r() - 0.5) * 0.7;
      const nx = cx + Math.cos(ca) * L;
      const ny = cy + Math.sin(ca) * L;
      live.moveTo(cx, cy);
      live.lineTo(nx, ny);
      cups.push([nx, ny, ca]);
      cx = nx;
      cy = ny;
    }
    if (d > 0) {
      grow(cx, cy, ca - 0.5, L * 0.85, d - 1);
      grow(cx, cy, ca + 0.5, L * 0.85, d - 1);
    }
  };
  for (let c = 0; c < 3; c++) grow((r() - 0.5) * W * 0.8, k * 0.2, -Math.PI / 2 + (r() - 0.5) * 0.6, k * 0.035, 3);
  ink.stroke(live, 1.1, fade);
  const cupP = new Path2D();
  const polyp = new Path2D();
  cups.forEach(([x, y, a], i) => {
    const w = k * 0.012;
    cupP.moveTo(x - Math.sin(a) * w, y + Math.cos(a) * w);
    cupP.lineTo(x + Math.cos(a) * w * 1.6 - Math.sin(a) * w * 1.3, y + Math.sin(a) * w * 1.6 + Math.cos(a) * w * 1.3);
    cupP.moveTo(x + Math.sin(a) * w, y - Math.cos(a) * w);
    cupP.lineTo(x + Math.cos(a) * w * 1.6 + Math.sin(a) * w * 1.3, y + Math.sin(a) * w * 1.6 - Math.cos(a) * w * 1.3);
    if (i % 2 === 0) {
      const open = 0.5 + 0.5 * Math.sin(T * 0.7 + i);
      for (let t = -2; t <= 2; t++) {
        polyp.moveTo(x + Math.cos(a) * w * 1.6, y + Math.sin(a) * w * 1.6);
        polyp.lineTo(x + Math.cos(a + t * 0.35) * w * (2.2 + open * 1.4), y + Math.sin(a + t * 0.35) * w * (2.2 + open * 1.4));
      }
    }
  });
  ink.stroke(cupP, 0.6, fade);
  ink.stroke(polyp, 0.4, fade * 0.8, ink.f.pal.glow);
  // a squat lobster's arms, feeling out from under the coral
  const lob = new Path2D();
  const lx = (r() - 0.5) * W * 0.5;
  const ly = k * 0.2;
  for (const s2 of [-1, 1]) {
    const reach = 0.8 + 0.2 * Math.sin(T * 0.6 + s2);
    lob.moveTo(lx, ly);
    lob.lineTo(lx + s2 * k * 0.08 * reach, ly - k * 0.03);
    lob.lineTo(lx + s2 * k * 0.16 * reach, ly - k * 0.01);
    lob.moveTo(lx + s2 * k * 0.16 * reach, ly - k * 0.01);
    lob.lineTo(lx + s2 * k * 0.19 * reach, ly - k * 0.03);
  }
  ink.stroke(lob, 0.9, fade, ink.f.invert > 0.35 ? hueTurn(ink.f.pal.accent, 350) : undefined);
  eyes(ink, [[lx - k * 0.01, ly - k * 0.015, k * 0.006], [lx + k * 0.01, ly - k * 0.015, k * 0.006]], fade);
}
