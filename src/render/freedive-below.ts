// Below the city: the scenery and creatures of the six zones from 10 to 16 km
// (the Hanging Bells, the Lampless Reach, the Glass Harmonium, the Upside Sea,
// the Hush and the Lung of the World). Same kit as freedive-ink.ts and
// freedive-deep.ts: lines first, fills only to hide what is behind a body, empty
// rings for eyes, slow sines on the seven-second breath, nothing bounces. Down
// here the things are made, not born: bells, glass, statues, a lung.

import type { CreatureKind, Ornament } from '../game/freedive';
import type { Ink } from './freedive-ink';
import { hueTurn } from './freedive-ink';
import type { RGB } from './palette';

const TAU = Math.PI * 2;
/** The seven-second breath, in radians a second. */
const BREATH = TAU / 7;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = (c: RGB, a: number) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const BRONZE: RGB = [0.86, 0.62, 0.34];
const BONE: RGB = [1, 0.97, 0.9];

function stream(seed: number) {
  let a = (seed * 2246822519) >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return ((a >>> 0) % 100000) / 100000;
  };
}

const ring = (p: Path2D, x: number, y: number, r: number) => {
  p.moveTo(x + r, y);
  p.arc(x, y, Math.max(0.1, r), 0, TAU);
};

const oval = (x: number, y: number, rx: number, ry: number, rot = 0) => {
  const p = new Path2D();
  p.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  return p;
};

/** A bell's outline, mouth down, its crown at y = -R. */
function bellShape(R: number, flare = 1): Path2D {
  const p = new Path2D();
  p.moveTo(-R * 0.32, -R);
  p.bezierCurveTo(-R * 0.62, -R * 0.95, -R * 0.55, -R * 0.2, -R * 0.7 * flare, R * 0.55);
  p.quadraticCurveTo(-R * 0.95 * flare, R * 0.8, -R * flare, R * 0.85);
  p.quadraticCurveTo(0, R * 0.7, R * flare, R * 0.85);
  p.quadraticCurveTo(R * 0.95 * flare, R * 0.8, R * 0.7 * flare, R * 0.55);
  p.bezierCurveTo(R * 0.55, -R * 0.2, R * 0.62, -R * 0.95, R * 0.32, -R);
  p.closePath();
  return p;
}

/** Engraver's hatching down one side of a body, to give it a dark flank. */
function hatch(ink: Ink, clip: Path2D, x0: number, x1: number, y0: number, y1: number, gap: number, a: number) {
  const { ctx } = ink.f;
  ctx.save();
  ctx.clip(clip);
  const p = new Path2D();
  for (let x = x0; x < x1; x += gap) {
    p.moveTo(x, y0);
    p.lineTo(x + (y1 - y0) * 0.25, y1);
  }
  ink.stroke(p, 0.45, a);
  ctx.restore();
}

// ============================================================== ornaments

export function drawBelowOrnament(ink: Ink, kind: Ornament['kind'], k: number, seed: number, T: number, fade: number, span: number): boolean {
  const r = stream(seed);
  switch (kind) {
    case 'bells':
      bells(ink, k, r, T, fade, span);
      return true;
    case 'veil':
      veil(ink, k, r, T, fade, span);
      return true;
    case 'organ':
      organ(ink, k, r, T, fade);
      return true;
    case 'upsnow':
      upsnow(ink, r, T, fade);
      return true;
    case 'hanging':
      hanging(ink, k, r, T, fade, span);
      return true;
    case 'statue':
      statue(ink, k, r, fade);
      return true;
    case 'alveoli':
      alveoli(ink, k, r, T, fade);
      return true;
  }
  return false;
}

/** A drowned bell on a chain from somewhere above, swinging very slowly, with no tongue. */
function bells(ink: Ink, k: number, r: () => number, T: number, fade: number, span: number) {
  const R = k * (0.12 + r() * 0.12);
  const swing = Math.sin(T * (0.25 + r() * 0.1) + r() * 6) * 0.09;
  const top = -Math.max(span, k);
  ink.f.ctx.rotate(swing);
  const chain = new Path2D();
  const links = Math.max(4, Math.floor((-top - R) / (R * 0.22)));
  for (let i = 0; i < links; i++) {
    const y = top + i * R * 0.22;
    chain.addPath(oval(0, y, i % 2 ? R * 0.04 : R * 0.07, R * 0.12));
  }
  ink.stroke(chain, 0.6, fade * 0.7);
  ink.f.ctx.translate(0, -R * 0.1);
  const body = bellShape(R, 1 + r() * 0.15);
  ink.fill(body, 0.85);
  hatch(ink, body, -R, R * 0.1, -R, R, R * 0.09, fade * 0.45);
  ink.stroke(body, 1.1, fade);
  const bands = new Path2D();
  bands.moveTo(-R * 0.5, -R * 0.55);
  bands.quadraticCurveTo(0, -R * 0.62, R * 0.5, -R * 0.55);
  bands.moveTo(-R * 0.74, R * 0.6);
  bands.quadraticCurveTo(0, R * 0.48, R * 0.74, R * 0.6);
  ink.stroke(bands, 0.6, fade * 0.8);
  // verdigris lettering round the waist: the name of a church that is not there now
  const words = new Path2D();
  for (let i = 0; i < 7; i++) {
    const x = -R * 0.42 + i * R * 0.14;
    words.moveTo(x, -R * 0.36);
    words.lineTo(x + R * 0.05, -R * 0.3 + (i % 2) * R * 0.04);
  }
  ink.stroke(words, 0.5, fade * 0.7, mix(ink.line, ink.f.pal.glow, 0.6));
  // the empty mouth, where the tongue should hang
  const mouth = oval(0, R * 0.78, R * 0.9, R * 0.1);
  ink.fill(mouth, 0.9, mix(ink.water, [0, 0, 0], 0.6));
}

/** A vast pale curtain hanging in the dark, moving like breath behind a sheet. */
function veil(ink: Ink, k: number, r: () => number, T: number, fade: number, span: number) {
  const Hh = Math.max(span, k * 0.8);
  const Wd = k * (0.5 + r() * 0.5);
  const folds = 9;
  const edge = (u: number, side: number) => side * Wd * 0.5 + Math.sin(u * 5 + T * 0.35 + side) * Wd * 0.08;
  const shape = new Path2D();
  shape.moveTo(edge(0, -1), -Hh);
  for (let i = 1; i <= 20; i++) shape.lineTo(edge(i / 20, -1), -Hh + (i / 20) * Hh * 2);
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    shape.lineTo(-Wd * 0.5 + u * Wd, Hh + Math.sin(u * 17 + T * 0.4) * k * 0.04 - (i % 3 === 1 ? k * 0.05 : 0));
  }
  for (let i = 20; i >= 0; i--) shape.lineTo(edge(i / 20, 1), -Hh + (i / 20) * Hh * 2);
  shape.closePath();
  ink.fill(shape, 0.22, mix(ink.water, ink.f.pal.fog, 0.35));
  const lines = new Path2D();
  for (let f = 1; f < folds; f++) {
    const x0 = -Wd * 0.5 + (f / folds) * Wd;
    lines.moveTo(x0, -Hh);
    for (let i = 1; i <= 16; i++) {
      const u = i / 16;
      lines.lineTo(x0 + Math.sin(u * 4 + T * 0.35 + f * 0.7) * Wd * 0.05 * u, -Hh + u * Hh * 2);
    }
  }
  ink.stroke(lines, 0.5, fade * 0.45, mix(ink.line, ink.f.pal.fog, 0.4));
  ink.stroke(shape, 0.7, fade * 0.6);
}

/** Pipes of glass grown in a row, graded like an organ's, each with a glint travelling up it. */
function organ(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const n = 5 + Math.floor(r() * 5);
  const w = k * 0.05;
  const glass = mix(ink.line, hueTurn(ink.f.pal.glow, 140), 0.35);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w * 1.35;
    const tall = k * (0.25 + 0.55 * Math.sin(((i + 0.5) / n) * Math.PI) * (0.8 + r() * 0.3));
    const p = new Path2D();
    p.moveTo(x - w / 2, k * 0.4);
    p.lineTo(x - w / 2, k * 0.4 - tall);
    p.lineTo(x, k * 0.4 - tall - w * 0.9);
    p.lineTo(x + w / 2, k * 0.4 - tall);
    p.lineTo(x + w / 2, k * 0.4);
    ink.fill(p, 0.35);
    ink.stroke(p, 0.8, fade, glass);
    const shine = new Path2D();
    shine.moveTo(x - w * 0.22, k * 0.38);
    shine.lineTo(x - w * 0.22, k * 0.42 - tall);
    ink.stroke(shine, 0.4, fade * 0.5, glass);
    const g = (T * 0.15 + i * 0.37) % 1;
    ink.dot(x, k * 0.4 - g * tall, 0.9, glass, fade * Math.sin(g * Math.PI) * 0.9);
  }
}

/** Snow falling upward. */
function upsnow(ink: Ink, r: () => number, T: number, fade: number) {
  const { w, h, ctx, invert, px } = ink.f;
  ctx.fillStyle = rgba(mix(ink.line, [1, 1, 1], 0.3 * invert), fade * 0.5);
  for (let i = 0; i < 40; i++) {
    const x = (r() - 0.5) * w * 2;
    const y = (r() - 0.5) * h * 0.5 - ((T * (5 + r() * 8)) % (h * 0.5));
    const s = Math.max(0.8, px * (0.5 + r()));
    ctx.fillRect(x, y, s, s);
  }
}

/** Towers hanging down from a ceiling that is not there: a city reflected in nothing. */
function hanging(ink: Ink, k: number, r: () => number, T: number, fade: number, span: number) {
  const n = 3 + Math.floor(r() * 4);
  const top = -Math.max(span, k * 0.6);
  const sway = Math.sin(T * 0.2 + r() * 5) * k * 0.01;
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * k * 1.1 + sway;
    const w = k * (0.06 + r() * 0.08);
    const L = k * (0.4 + r() * 0.7);
    const p = new Path2D();
    p.moveTo(x - w / 2, top);
    p.lineTo(x - w / 2, top + L);
    p.lineTo(x, top + L + w * 1.6);
    p.lineTo(x + w / 2, top + L);
    p.lineTo(x + w / 2, top);
    ink.fill(p, 0.9);
    hatch(ink, p, x, x + w, top, top + L + w * 2, w * 0.18, fade * 0.4);
    ink.stroke(p, 0.9, fade);
    // a few windows lit, the wrong way up
    for (let j = 0; j < 4; j++) {
      if (r() < 0.45) ink.dot(x + (r() - 0.5) * w * 0.5, top + L * (0.2 + r() * 0.7), 0.7, ink.f.pal.accent, fade * (0.5 + 0.4 * Math.sin(T + i + j)));
    }
  }
}

/** A diver kneeling in the silt, gone to stone, with no face under the hood. */
function statue(ink: Ink, k: number, r: () => number, fade: number) {
  const R = k * (0.14 + r() * 0.06);
  const lean = (r() - 0.5) * 0.2;
  ink.f.ctx.rotate(lean);
  const body = new Path2D();
  body.moveTo(-R * 0.3, -R * 1.2);
  body.bezierCurveTo(-R * 0.6, -R * 1.25, -R * 0.75, -R * 0.75, -R * 0.62, -R * 0.4);
  body.bezierCurveTo(-R * 0.9, -R * 0.05, -R * 0.9, R * 0.5, -R * 0.55, R * 0.62);
  body.lineTo(R * 0.85, R * 0.62);
  body.quadraticCurveTo(R * 0.9, R * 0.3, R * 0.45, R * 0.25);
  body.bezierCurveTo(R * 0.5, -R * 0.2, R * 0.4, -R * 0.7, R * 0.1, -R * 0.85);
  body.bezierCurveTo(R * 0.25, -R * 1.15, 0, -R * 1.3, -R * 0.3, -R * 1.2);
  body.closePath();
  ink.fill(body, 0.92);
  hatch(ink, body, -R, R * 0.2, -R * 1.4, R * 0.7, R * 0.08, fade * 0.5);
  ink.stroke(body, 1.1, fade);
  // the hood's opening, empty
  const hood = oval(-R * 0.05, -R * 0.95, R * 0.16, R * 0.2, 0.3);
  ink.fill(hood, 0.95, mix(ink.water, [0, 0, 0], 0.7));
  ink.stroke(hood, 0.6, fade * 0.8);
  // cracks
  const crack = new Path2D();
  let x = -R * 0.2;
  let y = -R * 0.6;
  crack.moveTo(x, y);
  for (let i = 0; i < 5; i++) {
    x += (r() - 0.4) * R * 0.25;
    y += R * 0.22;
    crack.lineTo(x, y);
  }
  ink.stroke(crack, 0.5, fade * 0.8);
  const silt = new Path2D();
  silt.moveTo(-R * 1.3, R * 0.64);
  silt.quadraticCurveTo(0, R * 0.52, R * 1.3, R * 0.66);
  ink.stroke(silt, 0.7, fade * 0.6);
}

/** Soft sacs in a cluster, filling and emptying on the seven-second breath, veined. */
function alveoli(ink: Ink, k: number, r: () => number, T: number, fade: number) {
  const n = 6 + Math.floor(r() * 6);
  const flesh = mix(ink.line, hueTurn(ink.f.pal.accent, -20), 0.45);
  const veins = new Path2D();
  const sacs = new Path2D();
  const stem: [number, number] = [0, k * 0.35];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + r() * 0.5;
    const d = k * (0.1 + r() * 0.2);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.8 - k * 0.05;
    const R = k * (0.05 + r() * 0.05) * (1 + 0.18 * Math.sin(T * BREATH + i * 0.4));
    ring(sacs, x, y, R);
    veins.moveTo(stem[0], stem[1]);
    veins.quadraticCurveTo(x * 0.4, (y + stem[1]) * 0.5, x, y + R);
    const v2 = new Path2D();
    v2.moveTo(x - R * 0.6, y);
    v2.quadraticCurveTo(x, y - R * 0.3, x + R * 0.5, y + R * 0.4);
    veins.addPath(v2);
  }
  ink.fill(sacs, 0.6, mix(ink.water, flesh, 0.12));
  ink.stroke(sacs, 1, fade, flesh);
  ink.stroke(veins, 0.5, fade * 0.7, flesh);
}

// ============================================================== creatures

export function drawBelowCreature(ink: Ink, kind: CreatureKind, k: number, T: number): boolean {
  switch (kind) {
    case 'tongue':
      tongue(ink, k, T);
      return true;
    case 'verger':
      verger(ink, k, T);
      return true;
    case 'carillon':
      carillon(ink, k, T);
      return true;
    case 'spinyfin':
      spinyfin(ink, k, T);
      return true;
    case 'blindwife':
      blindwife(ink, k, T);
      return true;
    case 'lampeater':
      lampeater(ink, k, T);
      return true;
    case 'tuner':
      tuner(ink, k, T);
      return true;
    case 'glasssquid':
      glasssquid(ink, k, T);
      return true;
    case 'shard':
      shard(ink, k, T);
      return true;
    case 'anchor':
      anchor(ink, k, T);
      return true;
    case 'upfish':
      upfish(ink, k, T);
      return true;
    case 'fallingup':
      fallingup(ink, k, T);
      return true;
    case 'kneeler':
      kneeler(ink, k, T);
      return true;
    case 'mute':
      mute(ink, k, T);
      return true;
    case 'hushmaw':
      hushmaw(ink, k, T);
      return true;
    case 'bellows':
      bellows(ink, k, T);
      return true;
    case 'cilia':
      cilia(ink, k, T);
      return true;
    case 'throat':
      throat(ink, k, T);
      return true;
    case 'belljelly':
      belljelly(ink, k, T);
      return true;
    case 'spitshrimp':
      spitshrimp(ink, k, T);
      return true;
    case 'diatom':
      diatom(ink, k, T);
      return true;
    case 'bubble':
      bubble(ink, k, T);
      return true;
    case 'otolith':
      otolith(ink, k, T);
      return true;
    case 'threeheart':
      threeheart(ink, k, T);
      return true;
  }
  return false;
}

/** The Bell's Tongue: a clapper with a long tail, swimming like a tadpole. */
function tongue(ink: Ink, k: number, T: number) {
  const R = k * 0.1;
  const head = new Path2D();
  head.ellipse(R * 0.6, 0, R * 0.7, R * 0.55, 0, 0, TAU);
  ink.fill(head, 0.9);
  ink.stroke(head, 1.1, 1, mix(ink.line, BRONZE, 0.5));
  const tail = new Path2D();
  tail.moveTo(0, -R * 0.12);
  for (let i = 1; i <= 20; i++) {
    const u = i / 20;
    tail.lineTo(-u * R * 4, Math.sin(u * 5 - T * 3) * R * 0.5 * u - R * 0.12 * (1 - u));
  }
  for (let i = 20; i >= 0; i--) {
    const u = i / 20;
    tail.lineTo(-u * R * 4, Math.sin(u * 5 - T * 3) * R * 0.5 * u + R * 0.12 * (1 - u));
  }
  tail.closePath();
  ink.fill(tail, 0.8);
  ink.stroke(tail, 0.8, 0.9);
  // the iron loop it hung by
  const loop = new Path2D();
  loop.ellipse(R * 1.35, 0, R * 0.22, R * 0.16, 0, 0, TAU);
  ink.stroke(loop, 0.9, 1, BRONZE);
  // and the note it still carries, as rings
  const note = new Path2D();
  for (let j = 0; j < 2; j++) ring(note, R * 0.6, 0, R * (0.9 + ((T * 0.5 + j / 2) % 1) * 1.4));
  ink.stroke(note, 0.5, 0.3, ink.f.pal.glow);
}

/** The Verger: tall, thin, robed, a candle snuffer where its head should be. */
function verger(ink: Ink, k: number, T: number) {
  const R = k * 0.26;
  const sway = Math.sin(T * 0.3) * 0.04;
  ink.f.ctx.rotate(sway);
  const robe = new Path2D();
  robe.moveTo(-R * 0.08, -R * 0.9);
  robe.bezierCurveTo(-R * 0.25, -R * 0.4, -R * 0.3, R * 0.6, -R * 0.42, R * 1.3);
  for (let i = 0; i <= 6; i++) robe.lineTo(-R * 0.42 + i * R * 0.14, R * 1.3 + (i % 2) * R * 0.08 + Math.sin(T + i) * R * 0.03);
  robe.bezierCurveTo(R * 0.3, R * 0.6, R * 0.25, -R * 0.4, R * 0.08, -R * 0.9);
  robe.closePath();
  ink.fill(robe, 0.92);
  hatch(ink, robe, 0, R * 0.5, -R, R * 1.5, R * 0.05, 0.5);
  ink.stroke(robe, 1, 1);
  // the snuffer: a cone on a long neck
  const snuff = new Path2D();
  snuff.moveTo(0, -R * 0.9);
  snuff.lineTo(0, -R * 1.05);
  snuff.moveTo(-R * 0.14, -R * 1.05);
  snuff.lineTo(0, -R * 1.45);
  snuff.lineTo(R * 0.14, -R * 1.05);
  snuff.closePath();
  ink.fill(snuff, 0.9, mix(ink.water, [0, 0, 0], 0.4));
  ink.stroke(snuff, 1, 1, mix(ink.line, BRONZE, 0.5));
  // one long arm, holding a pole with a hook
  const arm = new Path2D();
  arm.moveTo(R * 0.12, -R * 0.5);
  arm.quadraticCurveTo(R * 0.5, -R * 0.3, R * 0.55, -R * 0.75);
  arm.moveTo(R * 0.55, R * 0.9);
  arm.lineTo(R * 0.55, -R * 1.6);
  arm.quadraticCurveTo(R * 0.55, -R * 1.75, R * 0.7, -R * 1.7);
  ink.stroke(arm, 0.9, 0.95);
  // a wisp of smoke from the last light it put out
  const smoke = new Path2D();
  smoke.moveTo(R * 0.7, -R * 1.72);
  for (let i = 1; i < 12; i++) smoke.lineTo(R * 0.7 + Math.sin(i * 0.8 + T * 0.7) * R * 0.06, -R * 1.72 - i * R * 0.06);
  ink.stroke(smoke, 0.5, 0.45, ink.f.pal.fog);
}

/** The Carillon, for the bestiary: a ring of bells mouth-inward, like teeth. */
function carillon(ink: Ink, k: number, T: number) {
  const R = k * 0.36;
  const n = 23;
  const rim = new Path2D();
  ring(rim, 0, 0, R);
  ink.stroke(rim, 0.7, 0.6, BRONZE);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + T * 0.03;
    const s = R * (0.1 + 0.04 * Math.sin(i * 2.3));
    ink.f.ctx.save();
    ink.f.ctx.translate(Math.cos(a) * R, Math.sin(a) * R);
    ink.f.ctx.rotate(a - Math.PI / 2);
    const b = bellShape(s);
    ink.fill(b, 0.9);
    ink.stroke(b, 0.8, 1, mix(ink.line, BRONZE, 0.6));
    ink.f.ctx.restore();
  }
}

/** The Moth of the Reach: soft wings like ash, feathered feelers, circling your lamp. */
function spinyfin(ink: Ink, k: number, T: number) {
  const R = k * 0.16;
  const beat = 0.6 + 0.4 * Math.sin(T * 2.2);
  const wing = (side: number) => {
    const p = new Path2D();
    p.moveTo(0, 0);
    p.bezierCurveTo(side * R * 0.6, -R * 1.1 * beat, side * R * 1.5, -R * 0.8 * beat, side * R * 1.4, -R * 0.1);
    p.bezierCurveTo(side * R * 1.3, R * 0.5, side * R * 0.6, R * 0.7, 0, R * 0.2);
    return p;
  };
  for (const side of [-1, 1]) {
    const w = wing(side);
    ink.fill(w, 0.55, mix(ink.water, ink.f.pal.fog, 0.3));
    ink.stroke(w, 0.9, 0.9);
    const veins = new Path2D();
    for (let i = 0; i < 4; i++) {
      veins.moveTo(0, R * 0.05);
      veins.quadraticCurveTo(side * R * (0.4 + i * 0.2), -R * 0.5 * beat, side * R * (0.7 + i * 0.2), -R * (0.6 - i * 0.25) * beat);
    }
    ink.stroke(veins, 0.4, 0.6);
    // the false eye on each wing, an empty ring
    const spot = new Path2D();
    ring(spot, side * R * 0.85, -R * 0.3 * beat, R * 0.16);
    ring(spot, side * R * 0.85, -R * 0.3 * beat, R * 0.06);
    ink.stroke(spot, 0.7, 0.9, ink.f.pal.glow);
  }
  const body = oval(0, R * 0.1, R * 0.12, R * 0.45);
  ink.fill(body, 0.9);
  ink.stroke(body, 0.9, 1);
  const feel = new Path2D();
  for (const side of [-1, 1]) {
    feel.moveTo(0, -R * 0.3);
    feel.quadraticCurveTo(side * R * 0.3, -R * 0.9, side * R * 0.55, -R * 1.05);
    for (let i = 1; i < 6; i++) {
      const x = side * R * (0.1 * i);
      const y = -R * 0.3 - R * 0.14 * i;
      feel.moveTo(x, y);
      feel.lineTo(x + side * R * 0.08, y + R * 0.02);
    }
  }
  ink.stroke(feel, 0.5, 0.8);
}

/** The Widow Without Eyes: a tall veiled figure, the veil lifting a little on the current. */
function blindwife(ink: Ink, k: number, T: number) {
  const R = k * 0.24;
  const lift = Math.sin(T * 0.4) * R * 0.08;
  const veil = new Path2D();
  veil.moveTo(0, -R * 1.3);
  veil.bezierCurveTo(-R * 0.5, -R * 1.3, -R * 0.55, -R * 0.6, -R * 0.7 - lift, R * 1.1);
  for (let i = 0; i <= 8; i++) veil.lineTo(-R * 0.7 - lift + i * (R * 1.4 + lift * 2) / 8, R * 1.1 + Math.sin(T * 0.6 + i * 1.3) * R * 0.06);
  veil.bezierCurveTo(R * 0.55, -R * 0.6, R * 0.5, -R * 1.3, 0, -R * 1.3);
  veil.closePath();
  ink.fill(veil, 0.5, mix(ink.water, ink.f.pal.fog, 0.25));
  const folds = new Path2D();
  for (let i = -3; i <= 3; i++) {
    folds.moveTo(i * R * 0.05, -R * 1.1);
    folds.quadraticCurveTo(i * R * 0.15 + Math.sin(T * 0.4 + i) * R * 0.04, 0, i * R * 0.2 - lift * Math.sign(i), R * 1.1);
  }
  ink.stroke(folds, 0.45, 0.5);
  ink.stroke(veil, 1, 0.95);
  // the face beneath the veil: only the smooth shape of one, no eyes at all
  const face = oval(0, -R * 0.85, R * 0.2, R * 0.27);
  ink.stroke(face, 0.6, 0.45);
  // two hands, folded, very white
  const hands = new Path2D();
  hands.moveTo(-R * 0.12, R * 0.05);
  hands.quadraticCurveTo(0, -R * 0.08, R * 0.12, R * 0.05);
  hands.quadraticCurveTo(0, R * 0.14, -R * 0.12, R * 0.05);
  ink.stroke(hands, 0.8, 0.9, BONE);
}

/** The Lamp-Eater, for the bestiary: a blacker-than-black body, its outline only a rim of stolen light. */
function lampeater(ink: Ink, k: number, T: number) {
  const R = k * 0.3;
  const open = 0.5 + 0.2 * Math.sin(T * 0.8);
  const body = new Path2D();
  body.moveTo(R, -R * 0.05);
  body.bezierCurveTo(R * 0.6, -R * (0.6 + open * 0.3), -R * 0.6, -R * 0.55, -R * 1.2, -R * 0.1);
  body.lineTo(-R * 1.45, -R * 0.35);
  body.lineTo(-R * 1.35, 0);
  body.lineTo(-R * 1.45, R * 0.35);
  body.lineTo(-R * 1.2, R * 0.1);
  body.bezierCurveTo(-R * 0.6, R * 0.55, R * 0.6, R * (0.6 + open * 0.3), R, R * 0.05);
  body.closePath();
  ink.fill(body, 0.98, [0, 0, 0]);
  ink.stroke(body, 0.6, 0.6, ink.f.pal.accent);
  // the gape, and a last swallowed light going down inside it
  const gape = new Path2D();
  gape.moveTo(R, 0);
  gape.lineTo(R * 0.35, -R * 0.12 * open);
  gape.lineTo(R * 0.35, R * 0.12 * open);
  gape.closePath();
  ink.stroke(gape, 0.6, 0.8, BONE);
  const g = (T * 0.2) % 1;
  ink.dot(R * 0.3 - g * R * 1.2, 0, 1.2, ink.f.pal.glow, (1 - g) * 0.8);
}

/** The Tuning Fork: two tines of glass on a stem, humming, the air round it shivering. */
function tuner(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  const v = Math.sin(T * 9) * R * 0.015;
  const glass = mix(ink.line, hueTurn(ink.f.pal.glow, 140), 0.4);
  const fork = new Path2D();
  fork.moveTo(-R * 0.18 - v, -R * 1.1);
  fork.lineTo(-R * 0.18 - v, R * 0.05);
  fork.quadraticCurveTo(-R * 0.18, R * 0.35, 0, R * 0.35);
  fork.quadraticCurveTo(R * 0.18, R * 0.35, R * 0.18 + v, R * 0.05);
  fork.lineTo(R * 0.18 + v, -R * 1.1);
  fork.moveTo(0, R * 0.35);
  fork.lineTo(0, R * 1.0);
  ink.stroke(fork, 2.2, 0.35, glass);
  ink.stroke(fork, 0.9, 1, glass);
  // a little foot of roots it walks on
  const feet = new Path2D();
  for (let i = -2; i <= 2; i++) {
    feet.moveTo(0, R * 1.0);
    feet.quadraticCurveTo(i * R * 0.12, R * 1.12, i * R * 0.22 + Math.sin(T + i) * R * 0.03, R * 1.25);
  }
  ink.stroke(feet, 0.6, 0.8);
  // its hum, as standing waves between the tines
  const hum = new Path2D();
  for (let j = 0; j < 4; j++) {
    const s = (T * 0.8 + j / 4) % 1;
    hum.addPath(oval(0, -R * 0.5, R * (0.3 + s * 0.6), R * (0.7 + s * 0.5)));
  }
  ink.stroke(hum, 0.5, 0.25, glass);
}

/** The Clear Penitent: a glass squid, see-through, its gut a dark seed, lights under its eyes. */
function glasssquid(ink: Ink, k: number, T: number) {
  const R = k * 0.14;
  const pulse = 1 + 0.05 * Math.sin(T * BREATH * 2);
  const mantle = new Path2D();
  mantle.moveTo(0, -R * 2.0 * pulse);
  mantle.bezierCurveTo(R * 0.9 * pulse, -R * 1.6, R * 0.85 * pulse, R * 0.2, R * 0.45, R * 0.55);
  mantle.lineTo(-R * 0.45, R * 0.55);
  mantle.bezierCurveTo(-R * 0.85 * pulse, R * 0.2, -R * 0.9 * pulse, -R * 1.6, 0, -R * 2.0 * pulse);
  ink.fill(mantle, 0.25);
  ink.stroke(mantle, 0.9, 0.9);
  const fins = new Path2D();
  fins.moveTo(0, -R * 2.0);
  fins.quadraticCurveTo(-R * 0.5, -R * 2.2, -R * 0.2, -R * 1.65);
  fins.moveTo(0, -R * 2.0);
  fins.quadraticCurveTo(R * 0.5, -R * 2.2, R * 0.2, -R * 1.65);
  ink.stroke(fins, 0.7, 0.8);
  // the only dark thing in it
  const gut = oval(0, -R * 0.5, R * 0.14, R * 0.32);
  ink.fill(gut, 0.9, mix(ink.water, [0, 0, 0], 0.5));
  ink.stroke(gut, 0.5, 0.7);
  const eyesP = new Path2D();
  ring(eyesP, -R * 0.32, R * 0.62, R * 0.13);
  ring(eyesP, R * 0.32, R * 0.62, R * 0.13);
  ink.fill(eyesP, 0.9);
  ink.stroke(eyesP, 0.9, 1);
  ink.dot(-R * 0.32, R * 0.8, 0.9, ink.f.pal.glow, 0.9);
  ink.dot(R * 0.32, R * 0.8, 0.9, ink.f.pal.glow, 0.9);
  const arms = new Path2D();
  for (let i = 0; i < 8; i++) {
    const x0 = (i - 3.5) * R * 0.1;
    arms.moveTo(x0, R * 0.6);
    arms.quadraticCurveTo(x0 * 1.6 + Math.sin(T * 0.8 + i) * R * 0.1, R * 1.1, x0 * 1.2, R * (1.4 + (i % 3) * 0.12));
  }
  ink.stroke(arms, 0.6, 0.8);
}

/** The Shard Choir, for the bestiary: splinters of glass held in a ring, all points inward. */
function shard(ink: Ink, k: number, T: number) {
  const R = k * 0.34;
  const glass = mix(ink.line, hueTurn(ink.f.pal.glow, 150), 0.45);
  const p = new Path2D();
  const n = 19;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + T * 0.04;
    const L = R * (0.25 + 0.15 * Math.sin(i * 3.1));
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    p.moveTo(ca * R - sa * R * 0.06, sa * R + ca * R * 0.06);
    p.lineTo(ca * (R - L), sa * (R - L));
    p.lineTo(ca * R + sa * R * 0.05, sa * R - ca * R * 0.05);
    p.closePath();
  }
  ink.fill(p, 0.3);
  ink.stroke(p, 0.8, 1, glass);
}

/** The Risen Anchor: an old anchor drifting up, its chain hanging down below it into the dark. */
function anchor(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  ink.f.ctx.rotate(Math.PI + Math.sin(T * 0.25) * 0.06);
  const iron = new Path2D();
  iron.moveTo(0, -R * 0.9);
  iron.lineTo(0, R * 0.75);
  iron.moveTo(-R * 0.35, -R * 0.65);
  iron.lineTo(R * 0.35, -R * 0.65);
  iron.moveTo(-R * 0.7, R * 0.2);
  iron.quadraticCurveTo(-R * 0.6, R * 0.8, 0, R * 0.8);
  iron.quadraticCurveTo(R * 0.6, R * 0.8, R * 0.7, R * 0.2);
  ink.stroke(iron, 3, 0.95);
  const flukes = new Path2D();
  flukes.moveTo(-R * 0.7, R * 0.2);
  flukes.lineTo(-R * 0.85, R * 0.05);
  flukes.lineTo(-R * 0.58, R * 0.12);
  flukes.moveTo(R * 0.7, R * 0.2);
  flukes.lineTo(R * 0.85, R * 0.05);
  flukes.lineTo(R * 0.58, R * 0.12);
  ink.stroke(flukes, 1.4, 0.95);
  const eye = new Path2D();
  ring(eye, 0, -R * 1.0, R * 0.1);
  ink.stroke(eye, 1.2, 0.95);
  // barnacles and weed, growing the wrong way
  for (let i = 0; i < 6; i++) ink.dot(Math.sin(i * 2.1) * R * 0.05, -R * 0.5 + i * R * 0.2, 0.7, ink.f.pal.glow, 0.5);
  const weed = new Path2D();
  for (let i = 0; i < 3; i++) {
    weed.moveTo(0, R * (0.2 + i * 0.15));
    weed.quadraticCurveTo(R * 0.2, R * (0.35 + i * 0.15) + Math.sin(T * 0.5 + i) * R * 0.08, R * 0.1, R * (0.6 + i * 0.12));
  }
  ink.stroke(weed, 0.5, 0.7);
  // the chain trailing away below it (above, once it is turned the right way)
  const chain = new Path2D();
  for (let i = 0; i < 9; i++) chain.addPath(oval(Math.sin(i * 0.5 + T * 0.3) * R * 0.08, -R * 1.15 - i * R * 0.2, i % 2 ? R * 0.04 : R * 0.07, R * 0.11));
  ink.stroke(chain, 0.6, 0.75);
}

/** The Fish That Swims Upside Down: a catfish belly up, its dark belly to the sky, whiskers trailing. */
function upfish(ink: Ink, k: number, T: number) {
  const R = k * 0.15;
  const sw = Math.sin(T * 1.4) * 0.12;
  const body = new Path2D();
  body.moveTo(R * 1.2, 0);
  body.bezierCurveTo(R * 0.9, R * 0.55, -R * 0.6, R * 0.55, -R * 1.1, R * 0.12);
  body.lineTo(-R * 1.6, R * (0.45 + sw));
  body.lineTo(-R * 1.5, 0);
  body.lineTo(-R * 1.6, -R * (0.45 - sw));
  body.lineTo(-R * 1.1, -R * 0.12);
  body.bezierCurveTo(-R * 0.6, -R * 0.45, R * 0.9, -R * 0.45, R * 1.2, 0);
  ink.fill(body, 0.9);
  // the dark belly, on top
  hatch(ink, body, -R * 1.7, R * 1.3, -R * 0.6, -R * 0.05, R * 0.07, 0.75);
  ink.stroke(body, 1, 1);
  const spots = new Path2D();
  for (let i = 0; i < 7; i++) ring(spots, -R * 0.8 + i * R * 0.27, R * 0.12 + (i % 2) * R * 0.1, R * 0.04);
  ink.stroke(spots, 0.5, 0.7);
  const fin = new Path2D();
  fin.moveTo(R * 0.3, R * 0.4);
  fin.lineTo(-R * 0.1, R * 0.8);
  fin.lineTo(-R * 0.3, R * 0.42);
  ink.stroke(fin, 0.8, 0.9);
  const barbels = new Path2D();
  for (let i = 0; i < 3; i++) {
    barbels.moveTo(R * 1.1, R * 0.02 * i);
    barbels.quadraticCurveTo(R * 1.5, -R * (0.25 + i * 0.15) + Math.sin(T + i) * R * 0.05, R * (1.7 + i * 0.1), -R * (0.1 + i * 0.25));
  }
  ink.stroke(barbels, 0.5, 0.8);
  const e = new Path2D();
  ring(e, R * 0.85, -R * 0.05, R * 0.07);
  ink.stroke(e, 0.8, 1);
}

/** The Thing Falling Upward, for the bestiary: a great pale jaw rising out of the dark, bubbles first. */
function fallingup(ink: Ink, k: number, T: number) {
  const R = k * 0.35;
  const jaw = new Path2D();
  jaw.moveTo(-R, -R * 0.1);
  jaw.quadraticCurveTo(-R * 0.9, R * 0.9, 0, R * 1.0);
  jaw.quadraticCurveTo(R * 0.9, R * 0.9, R, -R * 0.1);
  jaw.quadraticCurveTo(0, R * 0.25, -R, -R * 0.1);
  ink.fill(jaw, 0.92);
  ink.stroke(jaw, 1.3, 1);
  const teeth = new Path2D();
  for (let i = 0; i < 13; i++) {
    const u = i / 12;
    const x = -R * 0.9 + u * R * 1.8;
    const y = -R * 0.05 + Math.pow(Math.abs(u - 0.5) * 2, 2) * -R * 0.05 + R * 0.12 * (1 - Math.abs(u - 0.5) * 2);
    teeth.moveTo(x - R * 0.04, y);
    teeth.lineTo(x, y - R * 0.18);
    teeth.lineTo(x + R * 0.04, y);
  }
  ink.fill(teeth, 0.9, mix(ink.line, BONE, 0.5));
  ink.stroke(teeth, 0.6, 0.9, mix(ink.line, BONE, 0.5));
  const bub = new Path2D();
  for (let i = 0; i < 10; i++) {
    const s = (T * 0.25 + i * 0.13) % 1;
    ring(bub, Math.sin(i * 3.3) * R * 0.8, -R * 0.2 - s * R * 1.2, R * (0.03 + (i % 3) * 0.02));
  }
  ink.stroke(bub, 0.6, 0.7);
}

/** The Kneeling Diver: an old helmet suit kneeling, gone grey as stone, one hand cupped to listen. */
function kneeler(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  const helm = new Path2D();
  ring(helm, 0, -R * 0.95, R * 0.38);
  ink.fill(helm, 0.92);
  hatch(ink, helm, 0, R * 0.4, -R * 1.4, -R * 0.5, R * 0.06, 0.5);
  ink.stroke(helm, 1.1, 1);
  const port = new Path2D();
  ring(port, R * 0.08, -R * 0.95, R * 0.17);
  ink.fill(port, 0.95, mix(ink.water, [0, 0, 0], 0.75));
  ink.stroke(port, 0.9, 1);
  const bolts = new Path2D();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ring(bolts, R * 0.08 + Math.cos(a) * R * 0.23, -R * 0.95 + Math.sin(a) * R * 0.23, R * 0.025);
  }
  ink.stroke(bolts, 0.5, 0.8);
  const suit = new Path2D();
  suit.moveTo(-R * 0.4, -R * 0.62);
  suit.bezierCurveTo(-R * 0.7, -R * 0.3, -R * 0.65, R * 0.3, -R * 0.5, R * 0.45);
  suit.lineTo(-R * 0.6, R * 0.85);
  suit.lineTo(R * 0.7, R * 0.85);
  suit.quadraticCurveTo(R * 0.75, R * 0.55, R * 0.35, R * 0.45);
  suit.bezierCurveTo(R * 0.5, 0, R * 0.55, -R * 0.4, R * 0.38, -R * 0.62);
  suit.closePath();
  ink.fill(suit, 0.92);
  hatch(ink, suit, 0, R * 0.8, -R * 0.7, R * 0.9, R * 0.06, 0.45);
  ink.stroke(suit, 1, 1);
  // a hand cupped beside the helmet, listening
  const hand = new Path2D();
  hand.moveTo(R * 0.35, -R * 0.4);
  hand.quadraticCurveTo(R * 0.6, -R * 0.65, R * 0.48, -R * 0.95);
  hand.quadraticCurveTo(R * 0.38, -R * 1.02, R * 0.36, -R * 0.88);
  ink.stroke(hand, 1, 0.95);
  // silt sifting off it, very slowly
  for (let i = 0; i < 5; i++) {
    const s = (T * 0.05 + i * 0.2) % 1;
    ink.dot(-R * 0.3 + i * R * 0.15, -R * 0.6 + s * R * 1.4, 0.5, ink.f.pal.fog, 0.5 * (1 - s));
  }
}

/** The Mouth Sewn Shut: a pale round face of a fish, the lips stitched, its throat humming. */
function mute(ink: Ink, k: number, T: number) {
  const R = k * 0.16;
  const hum = 1 + 0.03 * Math.sin(T * 6);
  const body = new Path2D();
  body.ellipse(0, 0, R * 1.3 * hum, R * hum, 0, 0, TAU);
  ink.fill(body, 0.9);
  ink.stroke(body, 1, 1);
  const tail = new Path2D();
  tail.moveTo(-R * 1.25, 0);
  tail.lineTo(-R * 1.8, -R * (0.5 + Math.sin(T * 1.3) * 0.1));
  tail.lineTo(-R * 1.7, 0);
  tail.lineTo(-R * 1.8, R * (0.5 - Math.sin(T * 1.3) * 0.1));
  tail.closePath();
  ink.fill(tail, 0.8);
  ink.stroke(tail, 0.9, 0.9);
  // the lips, and the stitches across them
  const lips = new Path2D();
  lips.moveTo(R * 0.85, -R * 0.15);
  lips.quadraticCurveTo(R * 1.3, 0, R * 0.85, R * 0.15);
  ink.stroke(lips, 1, 1);
  const stitch = new Path2D();
  for (let i = 0; i < 5; i++) {
    const y = -R * 0.12 + i * R * 0.06;
    stitch.moveTo(R * 0.92, y - R * 0.04);
    stitch.lineTo(R * 1.15, y + R * 0.04);
  }
  ink.stroke(stitch, 0.7, 1, BONE);
  const e = new Path2D();
  ring(e, R * 0.55, -R * 0.35, R * 0.1);
  ink.stroke(e, 0.8, 1);
  // the hum, as faint lines under the throat
  const h = new Path2D();
  for (let j = 0; j < 3; j++) {
    const s = (T * 0.9 + j / 3) % 1;
    h.moveTo(R * 0.2, R * (0.9 + s * 0.6));
    h.quadraticCurveTo(R * 0.6, R * (1.0 + s * 0.6), R * 1.0, R * (0.9 + s * 0.6));
  }
  ink.stroke(h, 0.5, 0.35, ink.f.pal.glow);
}

/** The Listening Dark, for the bestiary: a great soft head with no face, only a vast ear. */
function hushmaw(ink: Ink, k: number, T: number) {
  const R = k * 0.34;
  const head = new Path2D();
  head.ellipse(0, 0, R, R * 0.8, 0, 0, TAU);
  ink.fill(head, 0.95, mix(ink.water, [0, 0, 0], 0.5));
  ink.stroke(head, 1, 0.8);
  const ear = new Path2D();
  for (let i = 0; i < 5; i++) {
    const s = 1 - i * 0.17;
    ear.addPath(oval(Math.sin(T * 0.2) * R * 0.03 * i, 0, R * 0.42 * s, R * 0.55 * s, 0.2));
  }
  ink.stroke(ear, 0.7, 0.7, ink.f.pal.accent);
  const canal = oval(0, 0, R * 0.06, R * 0.1, 0.2);
  ink.fill(canal, 1, [0, 0, 0]);
}

/** The Bellows: a ribbed sac on a stalk, filling and emptying on the seven-second breath. */
function bellows(ink: Ink, k: number, T: number) {
  const R = k * 0.2;
  const b = 0.75 + 0.25 * Math.sin(T * BREATH);
  const flesh = mix(ink.line, hueTurn(ink.f.pal.accent, -20), 0.45);
  const sac = oval(0, -R * 0.2, R * 0.75 * b, R * 0.9 * (0.85 + 0.15 * b));
  ink.fill(sac, 0.75, mix(ink.water, flesh, 0.1));
  ink.stroke(sac, 1, 1, flesh);
  const ribs = new Path2D();
  for (let i = 1; i < 6; i++) {
    const y = -R * 1.0 + i * R * 0.27;
    const w = Math.sqrt(Math.max(0, 1 - Math.pow((y + R * 0.2) / (R * 0.9), 2))) * R * 0.75 * b;
    ribs.moveTo(-w, y);
    ribs.quadraticCurveTo(0, y + R * 0.08, w, y);
  }
  ink.stroke(ribs, 0.6, 0.8, flesh);
  const stalk = new Path2D();
  stalk.moveTo(-R * 0.1, R * 0.65);
  stalk.quadraticCurveTo(-R * 0.05, R * 1.2, -R * 0.3, R * 1.6);
  stalk.moveTo(R * 0.1, R * 0.65);
  stalk.quadraticCurveTo(R * 0.15, R * 1.2, R * 0.0, R * 1.6);
  ink.stroke(stalk, 0.9, 0.9, flesh);
  // the mouth at the top, puckering
  const mouth = oval(0, -R * 1.05, R * 0.12 * (1.4 - b), R * 0.05);
  ink.fill(mouth, 1, [0, 0, 0]);
  ink.stroke(mouth, 0.6, 0.9, flesh);
  if (b < 0.6) for (let i = 0; i < 4; i++) ink.dot((i - 1.5) * R * 0.08, -R * 1.2 - i * R * 0.08, 0.6, ink.f.pal.fog, 0.5);
}

/** The Sweeping Hairs: a field of long hairs beating together in a wave, all one way. */
function cilia(ink: Ink, k: number, T: number) {
  const R = k * 0.3;
  const flesh = mix(ink.line, hueTurn(ink.f.pal.accent, -20), 0.45);
  const base = new Path2D();
  base.moveTo(-R, R * 0.4);
  base.quadraticCurveTo(0, R * 0.25, R, R * 0.4);
  ink.stroke(base, 1.2, 1, flesh);
  const hairs = new Path2D();
  const n = 26;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const x = -R + u * R * 2;
    const y = R * 0.4 - Math.sin(u * Math.PI) * R * 0.15;
    // the metachronal wave: each hair a little behind the one beside it
    const ph = T * 2.4 - u * 6;
    const bend = Math.sin(ph);
    const L = R * (0.55 + 0.1 * Math.sin(i * 1.7));
    hairs.moveTo(x, y);
    hairs.quadraticCurveTo(x + bend * L * 0.25, y - L * 0.6, x + bend * L * 0.55, y - L * (0.85 + 0.1 * bend));
  }
  ink.stroke(hairs, 0.6, 0.9, flesh);
  // what they are sweeping: one small speck, going up
  const s = (T * 0.1) % 1;
  ink.dot(-R + s * R * 2, -R * 0.3, 1, ink.f.pal.glow, 0.8);
}

/** The Throat, for the bestiary: rings of muscle going down and down, wet, opening. */
function throat(ink: Ink, k: number, T: number) {
  const R = k * 0.4;
  const flesh = mix(ink.line, hueTurn(ink.f.pal.accent, -20), 0.5);
  const p = new Path2D();
  for (let i = 0; i < 7; i++) {
    const s = Math.pow(0.78, i) * (1 + 0.05 * Math.sin(T * BREATH + i));
    p.addPath(oval(Math.sin(T * 0.3 + i) * R * 0.03 * i, R * 0.05 * i, R * s, R * 0.75 * s));
  }
  ink.stroke(p, 0.9, 0.85, flesh);
  const dark = oval(R * 0.05, R * 0.33, R * 0.2, R * 0.14);
  ink.fill(dark, 1, [0, 0, 0]);
  const folds = new Path2D();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    folds.moveTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.7);
    folds.quadraticCurveTo(Math.cos(a + 0.2) * R * 0.6, Math.sin(a + 0.2) * R * 0.45, Math.cos(a) * R * 0.25, R * 0.3 + Math.sin(a) * R * 0.14);
  }
  ink.stroke(folds, 0.45, 0.5, flesh);
}

/** The Bell That Swims: a jellyfish shaped exactly like a church bell, its tentacles for a tongue. */
function belljelly(ink: Ink, k: number, T: number) {
  const R = k * 0.16;
  const pump = 1 + 0.08 * Math.sin(T * BREATH * 2);
  ink.f.ctx.scale(pump, 2 - pump);
  const b = bellShape(R, 1.1);
  ink.fill(b, 0.45, mix(ink.water, ink.f.pal.fog, 0.2));
  ink.stroke(b, 1, 0.95, mix(ink.line, BRONZE, 0.3));
  const canals = new Path2D();
  for (let i = -3; i <= 3; i++) {
    canals.moveTo(i * R * 0.06, -R * 0.95);
    canals.quadraticCurveTo(i * R * 0.18, -R * 0.2, i * R * 0.28, R * 0.75);
  }
  ink.stroke(canals, 0.4, 0.5, ink.f.pal.glow);
  const tent = new Path2D();
  for (let i = 0; i < 9; i++) {
    const x0 = -R * 0.9 + i * R * 0.225;
    tent.moveTo(x0, R * 0.82);
    for (let j = 1; j <= 10; j++) tent.lineTo(x0 + Math.sin(j * 0.6 + T * 0.9 + i) * R * 0.08, R * 0.82 + j * R * 0.14);
  }
  ink.stroke(tent, 0.45, 0.7);
  // the long one in the middle, where the clapper would be
  const clap = new Path2D();
  clap.moveTo(0, R * 0.6);
  for (let j = 1; j <= 12; j++) clap.lineTo(Math.sin(j * 0.5 + T * 0.7) * R * 0.1, R * 0.6 + j * R * 0.2);
  ink.stroke(clap, 0.9, 0.9, BRONZE);
  ink.dot(Math.sin(12 * 0.5 + T * 0.7) * R * 0.1, R * 3, 1, ink.f.pal.glow, 0.7);
}

/** The Shrimp That Spits Light: a red shrimp backing away from a cloud of its own glowing spit. */
function spitshrimp(ink: Ink, k: number, T: number) {
  const R = k * 0.14;
  const body = new Path2D();
  body.moveTo(R * 0.9, -R * 0.1);
  body.bezierCurveTo(R * 0.5, -R * 0.55, -R * 0.6, -R * 0.5, -R * 1.0, -R * 0.05);
  body.quadraticCurveTo(-R * 1.25, R * 0.25, -R * 1.35, R * 0.5);
  body.lineTo(-R * 1.0, R * 0.3);
  body.bezierCurveTo(-R * 0.5, R * 0.15, R * 0.4, R * 0.25, R * 0.9, -R * 0.1);
  ink.fill(body, 0.9);
  ink.stroke(body, 1, 1);
  const segs = new Path2D();
  for (let i = 1; i < 6; i++) {
    const x = R * 0.6 - i * R * 0.28;
    segs.moveTo(x, -R * 0.42 + Math.abs(i - 2) * R * 0.03);
    segs.quadraticCurveTo(x - R * 0.05, -R * 0.05, x + R * 0.02, R * 0.2);
  }
  ink.stroke(segs, 0.5, 0.7);
  const legs = new Path2D();
  for (let i = 0; i < 6; i++) {
    const x = R * 0.5 - i * R * 0.22;
    legs.moveTo(x, R * 0.15);
    legs.lineTo(x - R * 0.08 + Math.sin(T * 4 + i) * R * 0.05, R * 0.5);
  }
  legs.moveTo(R * 0.85, -R * 0.15);
  legs.quadraticCurveTo(R * 1.6, -R * 0.8, R * 2.0, -R * 0.4);
  legs.moveTo(R * 0.85, -R * 0.1);
  legs.quadraticCurveTo(R * 1.7, -R * 0.3, R * 2.1, R * 0.2);
  ink.stroke(legs, 0.5, 0.85);
  const e = new Path2D();
  ring(e, R * 0.7, -R * 0.25, R * 0.08);
  ink.stroke(e, 0.8, 1);
  // the cloud it has just spat, glowing, spreading
  const c = (T * 0.25) % 1;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const d = R * (0.2 + c * 1.1) * (0.5 + 0.5 * Math.sin(i * 1.7));
    ink.dot(R * 1.9 + Math.cos(a) * d, Math.sin(a) * d * 0.8, 1.1, ink.f.pal.glow, (1 - c) * 0.8);
  }
}

/** The Glass House: a diatom the size of a cartwheel, a ribbed disc of glass, every window a different shape. */
function diatom(ink: Ink, k: number, T: number) {
  const R = k * 0.24;
  const glass = mix(ink.line, hueTurn(ink.f.pal.glow, 140), 0.4);
  ink.f.ctx.rotate(T * 0.03);
  const disc = new Path2D();
  ring(disc, 0, 0, R);
  ring(disc, 0, 0, R * 0.92);
  ink.fill(oval(0, 0, R, R), 0.3);
  ink.stroke(disc, 1, 1, glass);
  const spokes = new Path2D();
  const n = 21;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    spokes.moveTo(Math.cos(a) * R * 0.18, Math.sin(a) * R * 0.18);
    spokes.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92);
  }
  ink.stroke(spokes, 0.5, 0.8, glass);
  const pores = new Path2D();
  for (let i = 0; i < n; i++) {
    for (let j = 1; j < 5; j++) {
      const a = ((i + 0.5) / n) * TAU;
      const d = R * (0.18 + j * 0.18);
      ring(pores, Math.cos(a) * d, Math.sin(a) * d, R * 0.025 * (1 + j * 0.25));
    }
  }
  ink.stroke(pores, 0.4, 0.7, glass);
  const hub = new Path2D();
  ring(hub, 0, 0, R * 0.16);
  ink.stroke(hub, 0.8, 1, glass);
  ink.dot(0, 0, 1.2, ink.f.pal.glow, 0.5 + 0.3 * Math.sin(T * BREATH));
}

/** The Breath That Got Away: a diver's last breath, grown huge, rising, a skin of light round it. */
function bubble(ink: Ink, k: number, T: number) {
  const R = k * 0.22;
  const wob = (a: number) => 1 + 0.04 * Math.sin(a * 3 + T * 1.3) + 0.03 * Math.sin(a * 5 - T);
  const p = new Path2D();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const r = R * wob(a);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * 0.82;
    if (i) p.lineTo(x, y);
    else p.moveTo(x, y);
  }
  p.closePath();
  ink.fill(p, 0.15);
  ink.stroke(p, 1, 0.9);
  const shine = new Path2D();
  shine.arc(0, 0, R * 0.78, -2.6, -1.7);
  ink.stroke(shine, 0.8, 0.6, BONE);
  // and its children below it, smaller and smaller, still coming up
  const kids = new Path2D();
  for (let i = 0; i < 7; i++) {
    const s = (T * 0.2 + i / 7) % 1;
    ring(kids, Math.sin(i * 2.2 + T * 0.4) * R * 0.3, R * (1.0 + (1 - s) * 1.6), R * (0.04 + 0.1 * s));
  }
  ink.stroke(kids, 0.6, 0.8);
}

/** The Ear-Stone: a stone shaped like an ear, ringed like a tree, on a stalk in the silt. */
function otolith(ink: Ink, k: number, T: number) {
  const R = k * 0.18;
  const lean = Math.sin(T * 0.15) * 0.05;
  ink.f.ctx.rotate(lean);
  const stalk = new Path2D();
  stalk.moveTo(-R * 0.08, R * 0.6);
  stalk.quadraticCurveTo(-R * 0.2, R * 1.2, -R * 0.1, R * 1.7);
  stalk.moveTo(R * 0.08, R * 0.6);
  stalk.quadraticCurveTo(R * 0.0, R * 1.2, R * 0.15, R * 1.7);
  ink.stroke(stalk, 0.8, 0.85);
  const ear = new Path2D();
  ear.moveTo(0, R * 0.65);
  ear.bezierCurveTo(-R * 0.9, R * 0.5, -R * 0.9, -R * 0.9, 0, -R * 0.95);
  ear.bezierCurveTo(R * 0.8, -R * 1.0, R * 0.95, -R * 0.1, R * 0.45, R * 0.15);
  ear.quadraticCurveTo(R * 0.2, R * 0.35, R * 0.25, R * 0.6);
  ear.closePath();
  ink.fill(ear, 0.92);
  ink.stroke(ear, 1.1, 1);
  const rings = new Path2D();
  for (let i = 1; i < 7; i++) {
    const s = 1 - i * 0.13;
    rings.addPath(oval(-R * 0.08 * (1 - s), -R * 0.15, R * 0.62 * s, R * 0.7 * s, 0.15));
  }
  ink.stroke(rings, 0.45, 0.6);
  const canal = oval(-R * 0.05, -R * 0.15, R * 0.06, R * 0.09);
  ink.fill(canal, 1, [0, 0, 0]);
  // what it hears, coming in
  const sound = new Path2D();
  for (let j = 0; j < 3; j++) {
    const s = 1 - ((T * 0.4 + j / 3) % 1);
    sound.arc(-R * 0.05, -R * 0.15, R * (0.9 + s * 1.2), -0.6, 0.6);
  }
  ink.stroke(sound, 0.5, 0.35, ink.f.pal.glow);
}

/** The Three Hearts: an octopus walking on its arms, its three hearts showing through as lights. */
function threeheart(ink: Ink, k: number, T: number) {
  const R = k * 0.16;
  const flesh = mix(ink.line, hueTurn(ink.f.pal.accent, -20), 0.35);
  const mantle = new Path2D();
  mantle.ellipse(0, -R * 0.75, R * 0.6, R * 0.8, 0, 0, TAU);
  ink.fill(mantle, 0.85);
  ink.stroke(mantle, 1, 1, flesh);
  const arms = new Path2D();
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1;
    const j = i % 4;
    const ph = T * 0.8 + i * 0.9;
    arms.moveTo(side * R * (0.1 + j * 0.08), -R * 0.05);
    arms.bezierCurveTo(
      side * R * (0.3 + j * 0.25), R * 0.35,
      side * R * (0.6 + j * 0.35) + Math.sin(ph) * R * 0.1, R * 0.55,
      side * R * (0.8 + j * 0.4) + Math.sin(ph) * R * 0.15, R * (0.65 + Math.cos(ph) * 0.05),
    );
  }
  ink.stroke(arms, 1.1, 0.95, flesh);
  const e = new Path2D();
  ring(e, -R * 0.28, -R * 0.2, R * 0.09);
  ring(e, R * 0.28, -R * 0.2, R * 0.09);
  ink.stroke(e, 0.8, 1);
  // the three hearts, one large and two small: it is walking, so all three beat
  const beat = 0.6 + 0.4 * Math.max(0, Math.sin(T * 2.6));
  ink.dot(0, -R * 0.85, 1.6, ink.f.pal.accent, beat);
  ink.dot(-R * 0.32, -R * 0.6, 1.1, ink.f.pal.accent, beat * 0.8);
  ink.dot(R * 0.32, -R * 0.6, 1.1, ink.f.pal.accent, beat * 0.8);
}
