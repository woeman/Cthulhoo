// The Free Dive screen: an endless descent with no clock and no score, for
// looking. A thumb, a mouse wheel, a trackpad or the arrow keys sink you; the
// Surface button brings you up in one quick rush. Creatures speak when you slow
// down near them. Now and then something hostile notices you (flee, or be
// dragged up), and now and then a tentacle reaches for you (be taken down).
// Nothing here touches the career: the Free Dive keeps its own record, its own
// bestiary and its own book of whispers (src/game/freedive.ts).

import '../styles/freedive.css';
import {
  AMBIENT_WHISPERS,
  CREATURES,
  HAZARD,
  HAZARD_LINES,
  REEF_AT,
  HOSTILE_LINES,
  LONG_DIVE_LINES,
  RARITY,
  TENTACLE_LINES,
  PATCH_M,
  ZONES,
  artZoneAt,
  backdropDepth,
  dragMetres,
  due,
  hash,
  heardAmbient,
  loadFreeDive,
  meet,
  mutationAt,
  patchAt,
  pressureAt,
  pickWeighted,
  rng,
  saveFreeDive,
  surfaced,
  totalWhispers,
  whisperCount,
  zoneLabel,
  type Attack,
  type Creature,
  type Hazard,
  type ZoneVoice,
  type CreatureKind,
  type FreeDiveKept,
  type Ornament,
  type Sighting,
} from '../game/freedive';
import { chapterOf, pagesSurfacing } from '../game/comic';
import { cantor, drawDeepOrnament, ringMaw } from '../render/freedive-deep';
import { Ink, type InkFrame, type Thing } from '../render/freedive-ink';
import { invertAt, paletteAt } from '../render/palette';
import { fmtMetres, h } from '../ui/dom';
import { ICONS } from '../ui/icons';

export interface FreeDiveSound {
  click(): void;
  whisper(vol?: number): void;
  bubbles(n: number, vol?: number): void;
  leviathan(): void;
  creak(): void;
  zone(): void;
  timeout(): void;
  descend(ms: number, metres: number): void;
  /** 0..1 below the named zones: the sub drone under everything. */
  setAbyssal(x: number): void;
  rumble(strength?: number): void;
  knock(n?: number, strength?: number): void;
  /** The zone's own sound, every frame (null for none). */
  setZoneVoice(kind: ZoneVoice | null): void;
  /** The drowned steeple's bell, three times. */
  toll(): void;
  glassRise(secs: number): void;
  silence(secs: number): void;
  inhale(secs: number): void;
}

export interface FreeDiveEnv {
  reduced: boolean;
  sound: FreeDiveSound;
  /** Paint the shared abyss behind the ink at this depth (its own metres). */
  backdrop(depth: number): void;
  /** The abyss flashes (0..1). */
  pulse(strength: number): void;
  /** The world narrows and a heart beats (0..1). */
  tension(x: number): void;
  /** 0..1: how wrong the deep has gone (the abyss warps and the bed detunes). */
  deep(x: number): void;
  /** A CSS filter for the abyss behind the ink (the deep's turned colours). */
  tint(filter: string): void;
  buzz(pattern: number | number[]): void;
  announce(text: string, urgent?: boolean): void;
  /** Leave for the title. */
  onExit(): void;
  /** Open the Free Dive log (bestiary, whispers, archive). */
  onLog(): void;
  /** Warm the reef only on a dive that can still discover it. */
  onNearReef?(): void;
  /** Hold this dive at the crossing. The host can return the diver to the same water. */
  onUndertow?(resume: () => void): void;
  /** The sound switch, set at the end of the bar. */
  barEnd?: HTMLElement;
  /**
   * A line about another day's dive (never today's) for a creature that has heard
   * the surface's questions, or null when there is none to be had.
   */
  oracle?(): Promise<string | null>;
}

export interface FreeDiveScreen {
  el: HTMLElement;
  /** What the phone's Back button does. */
  back(): void;
  /** Stop everything and keep what was found. */
  stop(): void;
}

/** Metres in one screen's height. */
const SCREEN_M = 60;
const CHUNK = 25;
const CREATURE_WINDOW = 150;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

type Mode = 'swim' | 'zoom' | 'plunge' | 'caught' | 'surfaced';

interface Hostile {
  kind: CreatureKind;
  dir: Attack;
  start: number;
  from: number;
  phase: 'warn' | 'escaped' | 'caught';
  at: number;
}

interface Tentacle {
  side: -1 | 1;
  offer: boolean;
  start: number;
  phase: 'reach' | 'offer' | 'wrap' | 'plunge' | 'withdraw';
  at: number;
  metres: number;
  from: number;
}

const SIDE_KINDS = new Set<Ornament['kind']>(['fan', 'brain', 'urchin', 'lily', 'reef', 'coldreef', 'statue', 'organ']);
/** The tall things below the city, hung from above or standing high: metres above and below their middle. */
const TALL_REACH: Partial<Record<Ornament['kind'], number>> = { bells: 30, veil: 34, hanging: 30, organ: 16, statue: 12, alveoli: 14 };

/** The ornaments and creatures of one stretch of the deep, the same every time for a dive's seed. */
function chunkThings(c: number, seed: number): Thing[] {
  const top = c * CHUNK;
  const mid = top + CHUNK / 2;
  const zone = artZoneAt(mid);
  const r = rng(hash(c * 2654435761 + seed));
  const out: Thing[] = [];
  const within = (top - zone.top) / (zone.bottom - zone.top);
  zone.ornaments.forEach((o, oi) => {
    if (within < (o.from ?? 0) || within > (o.to ?? 1)) return;
    let want = (o.per100 * CHUNK) / 100;
    while (want > 0) {
      if (r() < want) {
        const roll = r();
        const layer = o.kind === 'kelp-arch' || o.kind === 'snow' || o.kind === 'upsnow' ? 1 : roll < 0.4 ? 0.55 + r() * 0.25 : roll < 0.82 ? 1 : 1.22 + r() * 0.18;
        const side = r() < 0.5 ? -1 : 1;
        const x =
          o.kind === 'kelp-arch' || o.kind === 'snow' || o.kind === 'upsnow'
            ? 0
            : SIDE_KINDS.has(o.kind)
              ? side * (0.6 + r() * 0.32)
              : o.kind === 'kelp'
                ? side * (0.35 + r() * 0.6)
                : (r() - 0.5) * 1.5;
        const reach =
          o.kind === 'kelp' ? 26 + r() * 18 : o.kind === 'kelp-arch' ? 40 : o.kind === 'shafts' ? 30 : o.kind === 'snow' || o.kind === 'upsnow' ? 18 : o.kind === 'chain' ? 22 : o.kind === 'reef' || o.kind === 'coldreef' ? 20 : TALL_REACH[o.kind] ?? 12;
        out.push({
          key: `${c}:${oi}:${out.length}`,
          kind: o.kind,
          y: top + r() * CHUNK,
          x,
          s: o.kind === 'kelp' ? 0.9 + r() * 0.5 : 0.7 + r() * 0.6,
          layer,
          seed: (hash(c * 31 + oi * 7 + out.length + seed) % 1_000_000) + 1,
          flip: r() < 0.5,
          reach,
        });
      }
      want -= 1;
    }
  });
  return out;
}

/** The creature of one window of the deep, if one lives there for this dive. */
function windowCreature(wi: number, seed: number): Thing | null {
  const top = wi * CREATURE_WINDOW;
  if (top < 60) return null;
  const r = rng(hash(wi * 40503 + seed * 7));
  if (r() > 0.72) return null;
  const y = top + CREATURE_WINDOW * (0.25 + r() * 0.5);
  const zone = artZoneAt(y);
  const list = CREATURES.filter((c) => c.zone === zone.n && !c.hostile);
  if (!list.length) return null;
  const c = pickWeighted(list, r());
  return {
    key: `cr:${wi}`,
    kind: 'creature',
    creature: c.id,
    y,
    x: (r() - 0.5) * 0.5,
    s: c.id === 'siphonophore' ? 0.8 : 0.95 + r() * 0.2,
    layer: 1,
    seed: wi + 1,
    flip: r() < 0.5,
    reach: c.id === 'siphonophore' ? 70 : 22,
  };
}

const creatureById = (id: CreatureKind): Creature => CREATURES.find((c) => c.id === id)!;

export function freeDiveScreen(env: FreeDiveEnv): FreeDiveScreen {
  const reduced = env.reduced;
  // ?fdfast: the dangers and the tentacle come within seconds, to try them in a preview
  const fast = new URLSearchParams(location.search).has('fdfast');
  const R = fast ? { ...RARITY, hostileQuiet: 12, hostilePerSec: 1 / 8, tentacleQuiet: 20, tentaclePerSec: 1 / 10, safeAfterDrag: 15 } : RARITY;
  let kept: FreeDiveKept = loadFreeDive();
  let seed = (Math.random() * 1e9) | 0;

  const canvas = h('canvas', { class: 'fd-ink', 'aria-hidden': 'true' });
  // Will's painted doorway, from his comic: met once, at the threshold of the second zone.
  const vista = h('img', { class: 'fd-vista', src: 'freedive/doorway.webp', alt: '', 'aria-hidden': 'true', decoding: 'async' });
  const ctx = canvas.getContext('2d');
  const depthNum = h('span', { class: 'fd-depth__num' }, '0');
  const zoneName = h('span', { class: 'fd-depth__zone' }, ZONES[0].name);
  const depthEl = h('div', { class: 'fd-depth', 'aria-hidden': 'true' }, h('span', { class: 'fd-depth__line' }, depthNum, h('span', { class: 'fd-depth__unit' }, ' m')), zoneName);
  const banner = h('div', { class: 'fd-banner', 'aria-hidden': 'true' });
  const whisperEl = h('div', { class: 'fd-whisper', role: 'status', 'aria-live': 'polite' });
  const warnEl = h('div', { class: 'fd-warn', role: 'alert' });
  const veil = h('div', { class: 'fd-veil', 'aria-hidden': 'true' });
  const blots = h('div', { class: 'fd-blots', 'aria-hidden': 'true' });
  const hint = h('p', { class: 'fd-hint' }, 'Swipe up, scroll or press ↓ to sink. Slow down near a creature to hear it.');
  const surfaceBtn = h('button', { class: 'btn fd-surface', type: 'button', 'aria-label': 'Surface: rise to the top at once' }, h('span', { class: 'fd-surface__arrow', 'aria-hidden': 'true' }, '↑'), ' Surface');
  const logBtn = h('button', { class: 'icon-btn fd-logbtn', type: 'button', 'aria-label': 'Free Dive log: bestiary, whispers and the Drowned Archive', html: ICONS.book });
  const bar = h('div', { class: 'fd-bar' }, surfaceBtn, h('span', { class: 'fd-bar__title' }, 'Free Dive'), h('span', { class: 'fd-bar__end' }, logBtn, env.barEnd ?? null));
  const card = h('div', { class: 'fd-card', hidden: true });
  const flowEl = h('div', { class: 'fd-flow', 'aria-hidden': 'true' });
  const tapZone = h('button', { class: 'fd-offer', type: 'button', hidden: true, 'aria-label': 'Touch the tentacle and be taken deeper' });
  const beast = h('img', { class: 'fd-vista fd-beast', src: 'freedive/m-siphon.webp', alt: '', 'aria-hidden': 'true', decoding: 'async' }) as HTMLImageElement;
  const reel = h('video', { class: 'fd-reel', muted: '', loop: '', playsinline: '', preload: 'none', 'aria-hidden': 'true', disablepictureinpicture: '' }) as HTMLVideoElement;
  reel.muted = true;
  const el = h('section', { class: 'screen fd-screen', 'aria-label': 'Free Dive' }, vista, reel, beast, canvas, veil, blots, bar, depthEl, banner, whisperEl, warnEl, flowEl, hint, tapZone, card);

  // ------------------------------------------------------------ state

  let W = 0;
  let H = 0;
  let dpr = 1;
  let pxPerM = 1;
  let cam = 0;
  let vel = 0;
  let pending = 0;
  let mode: Mode = 'swim';
  let deepest = 0;
  let bestAtStart = kept.best;
  let reef: 'above' | 'near' | 'held' | 'past' = 'above';
  const pageNotes: Array<{ at: number; line: string }> = [];
  let swum = kept.swum;
  let aided = false;
  let t = 0;
  let diveSecs = 0;
  let lastFrame = performance.now();
  let raf = 0;
  let running = true;
  let shownZone = -1;
  let bannerTimer = 0;
  let hostile: Hostile | null = null;
  let tentacle: Tentacle | null = null;
  let sinceHostile = 0;
  let sinceTentacle = 0;
  let safeUntil = 0;
  let sinceAmbient = 30;
  let longTold = 0;
  let zoom: { from: number; start: number; dur: number } | null = null;
  let caught: { from: number; to: number; start: number; dur: number } | null = null;
  const whispered = new Set<string>();
  let whisperUntil = 0;
  /** The creature speaking: it swims along beside you while it talks, unless you leave it behind. */
  let speaker: Thing | null = null;
  const chunks = new Map<number, Thing[]>();
  const creatures = new Map<number, Thing | null>();
  const ink = new Ink({} as InkFrame);
  const slow = new Set<number>();
  // the deep's own weather: thick patches and currents, and now and then it shakes
  let patch = patchAt(0);
  let patchIdx = -1;
  let flow = 0;
  let flowUntil = 0;
  /** A note about the water held back while a zone's name is up, so the two never sit on each other. */
  let flowLater: string | null = null;
  let nextOmen = 45;
  let heartUntil = 0;
  let heartOn = false;
  // the zones below the city do things to you of their own
  const HZ = fast ? { ...HAZARD, quiet: 6, perSec: 1 / 4 } : HAZARD;
  let hz: { kind: Hazard; start: number; from: number; phase: 'on' | 'after'; at: number; step: number } | null = null;
  let sinceHazard = 0;
  let hazardZone = -1;
  let lampDark = 0;
  let flipY = 1;
  let frameDt = 1 / 60;
  let crackAt = -10;
  // lines about other days' dives, asked for ahead so an oracle creature never keeps you waiting
  const oracleLines: string[] = [];
  let oracleAsking = false;
  // past the named zones the plate goes wrong: turned colours, mirrors, sway, eyes
  let mu = mutationAt(0);
  let muKm = -1;
  const look = { hue: 0, neg: 0, mirror: 0, warp: 0 };
  let lastFilter = '';
  let lastDeep = -1;

  function resize() {
    const r = el.getBoundingClientRect();
    W = Math.max(1, r.width || window.innerWidth);
    H = Math.max(1, r.height || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, slow.size > 2 ? 1 : 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    pxPerM = H / SCREEN_M;
  }

  // ------------------------------------------------------------ input

  let drag: { id: number; y: number; cam: number; p: number; samples: Array<[number, number]> } | null = null;
  /** Deeper water pushes back: every swipe, wheel and key moves you less, and less again in a thick patch. */
  const heaviness = () => pressureAt(cam) * (patch.thick ? 0.5 : 1);
  /** In the Upside Sea's turn, down is up: every stroke goes the other way. */
  const upside = () => (hz?.kind === 'reverse' && hz.phase === 'on' ? -1 : 1);
  const canSwim = () => reef !== 'held' && mode === 'swim' && !(tentacle && (tentacle.phase === 'wrap' || tentacle.phase === 'plunge'));

  el.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      if (!canSwim()) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
      pending += ((e.deltaY * unit) / pxPerM) * heaviness() * upside();
      vel = 0;
      started();
    },
    { passive: false },
  );
  canvas.addEventListener('pointerdown', (e) => {
    if (!canSwim()) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, y: e.clientY, cam, p: heaviness(), samples: [[performance.now(), cam]] };
    vel = 0;
    pending = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!canSwim()) {
      drag = null;
      return;
    }
    cam = Math.max(0, drag.cam + ((drag.y - e.clientY) / pxPerM) * drag.p * upside());
    const now = performance.now();
    drag.samples.push([now, cam]);
    while (drag.samples.length > 2 && now - drag.samples[0][0] > 90) drag.samples.shift();
    started();
  });
  const release = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const s = drag.samples;
    if (s.length >= 2) {
      const [t0, c0] = s[0];
      const [t1, c1] = s[s.length - 1];
      const dt = (t1 - t0) / 1000;
      if (dt > 0.01 && performance.now() - t1 < 80) vel = clamp(((c1 - c0) / dt) * 1.25, -900, 900);
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  const onKey = (e: KeyboardEvent) => {
    if (!el.isConnected || card.hidden === false || reef === 'held') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (document.querySelector('.sheet')) return;
    const step: Record<string, number> = { ArrowDown: 9, ArrowUp: -9, PageDown: SCREEN_M * 0.8, PageUp: -SCREEN_M * 0.8, ' ': SCREEN_M * 0.8, End: 400 };
    if (e.key === 'Home') {
      e.preventDefault();
      rise();
      return;
    }
    const s = step[e.key];
    if (s === undefined || !canSwim()) return;
    e.preventDefault();
    pending += (e.shiftKey && e.key === ' ' ? -s : s) * heaviness() * upside();
    started();
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', resize);
  surfaceBtn.addEventListener('click', () => rise());
  logBtn.addEventListener('click', () => {
    env.sound.click();
    env.onLog();
  });
  tapZone.addEventListener('click', () => {
    if (tentacle?.phase === 'offer') takeOffer();
  });

  if (fast) (window as unknown as { __fd: unknown }).__fd = { hostile: () => startHostile(), tentacle: () => startTentacle(), state: () => ({ cam, mode, hostile, tentacle, patch, mu }), jump: (d: number) => { cam = d; pending = 0; vel = 0; }, omen: () => omen(), hazard: (k?: Hazard) => { hostile = null; tentacle = null; caught = null; mode = 'swim'; sinceHostile = sinceTentacle = 0; el.classList.remove('fd-danger'); clearHazard(); startHazard(k ?? artZoneAt(cam).hazard ?? 'toll'); }, oracle: () => oracleLines.slice() };

  let hinted = false;
  function started() {
    if (hinted) return;
    hinted = true;
    hint.classList.add('gone');
  }

  // ------------------------------------------------------------ words on the water

  function showWhisper(who: string | null, line: string, kind: 'creature' | 'deep' = 'creature') {
    whisperEl.replaceChildren(
      ...(who ? [h('span', { class: 'fd-whisper__who' }, who)] : []),
      h('span', { class: `fd-whisper__line${kind === 'deep' ? ' deep' : ''}` }, line),
    );
    whisperEl.classList.remove('on');
    void whisperEl.offsetWidth;
    whisperEl.classList.add('on');
    whisperUntil = t + Math.max(6, line.length / 14);
    env.sound.whisper(0.22);
  }

  function showBanner(depth: number) {
    const z = zoneLabel(depth);
    const km = Math.floor(depth / 1000) * 1000;
    banner.replaceChildren(h('span', { class: 'fd-banner__depth' }, `${fmtMetres(km)} m`), h('span', { class: 'fd-banner__name' }, z.name), h('span', { class: 'fd-banner__epi' }, z.epigraph));
    banner.classList.remove('on');
    void banner.offsetWidth;
    banner.classList.add('on');
    bannerTimer = t + 6;
    if (flowUntil) {
      flowLater = flowEl.textContent;
      flowEl.classList.remove('on');
      flowUntil = 0;
    }
    zoneName.textContent = z.name;
    env.announce(`${fmtMetres(km)} metres. ${z.name}.`);
    if (depth > 50) env.sound.zone();
  }

  function warn(text: string, cls: string) {
    warnEl.replaceChildren(h('span', {}, text));
    warnEl.className = `fd-warn on ${cls}`;
  }
  function unwarn() {
    warnEl.className = 'fd-warn';
  }

  // ------------------------------------------------------------ the dangers and the gifts

  function startHostile() {
    const z = artZoneAt(cam);
    const kinds = CREATURES.filter((c) => c.hostile && c.zone === z.n);
    if (!kinds.length) return;
    const c = kinds[Math.floor(Math.random() * kinds.length)];
    const dir: Attack = c.id === 'gulper' ? (cam > 220 ? 'below' : 'above') : (c.attack ?? 'above');
    hostile = { kind: c.id, dir, start: t, from: cam, phase: 'warn', at: t };
    warn(HOSTILE_LINES[dir].warn, dir === 'below' ? 'rise' : dir === 'above' ? 'dive' : 'either');
    el.classList.add('fd-danger');
    env.sound.leviathan();
    env.buzz([30, 80, 30]);
    sinceHostile = 0;
  }

  function hostileTick(dt: number) {
    if (!hostile) return;
    const age = t - hostile.at;
    if (hostile.phase === 'warn') {
      const prog = (t - hostile.start) / RARITY.fleeSecs;
      env.tension(clamp(prog, 0, 1));
      const moved = hostile.dir === 'below' ? hostile.from - cam : hostile.dir === 'above' ? cam - hostile.from : Math.abs(cam - hostile.from);
      if (moved >= RARITY.fleeMetres) {
        hostile.phase = 'escaped';
        hostile.at = t;
        warn(HOSTILE_LINES[hostile.dir].escaped, 'calm');
        env.tension(0);
        el.classList.remove('fd-danger');
      } else if (prog >= 1) {
        hostile.phase = 'caught';
        hostile.at = t;
        const c = creatureById(hostile.kind);
        const up = Math.round(RARITY.caughtUp[0] + Math.random() * (RARITY.caughtUp[1] - RARITY.caughtUp[0]));
        const to = Math.max(0, cam - up);
        caught = { from: cam, to, start: t, dur: reduced ? 0.4 : 1.6 };
        mode = 'caught';
        vel = 0;
        pending = 0;
        drag = null;
        env.tension(0);
        env.sound.timeout();
        env.sound.creak();
        env.pulse(0.6);
        env.buzz([90, 40, 140]);
        if (!reduced) {
          el.classList.add('fd-shake');
          window.setTimeout(() => el.classList.remove('fd-shake'), 700);
        }
        blots.classList.remove('on');
        void blots.offsetWidth;
        blots.classList.add('on');
        warn(`${HOSTILE_LINES[hostile.dir].caught} Up ${fmtMetres(cam - to)} m.`, 'caught');
        showWhisper(c.name, c.whispers[0]);
        noteMet(c, cam, 0);
      }
    } else if (age > 2.4) {
      hostile = null;
      unwarn();
      el.classList.remove('fd-danger');
      sinceHostile = 0;
    }
    void dt;
  }

  function startTentacle() {
    const side: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
    tentacle = { side, offer: Math.random() < 0.5, start: t, phase: 'reach', at: t, metres: dragMetres(Math.random()), from: cam };
    warn(TENTACLE_LINES.warn, 'reach');
    env.sound.creak();
    sinceTentacle = 0;
  }

  function takeOffer() {
    if (!tentacle) return;
    tentacle.phase = 'wrap';
    tentacle.at = t;
    tapZone.hidden = true;
    warn(TENTACLE_LINES.grabbed, 'caught');
    env.sound.leviathan();
    env.buzz([40, 30, 200]);
  }

  function tentacleTick() {
    if (!tentacle) return;
    const age = t - tentacle.at;
    if (tentacle.phase === 'reach' && age > 1.6) {
      tentacle.at = t;
      if (tentacle.offer) {
        tentacle.phase = 'offer';
        warn(TENTACLE_LINES.offer, 'offer');
        tapZone.hidden = false;
      } else {
        takeOffer();
      }
    } else if (tentacle.phase === 'offer') {
      const moved = Math.abs(cam - tentacle.from);
      if (age > 5.5 || moved > SCREEN_M * 1.2) {
        tentacle.phase = 'withdraw';
        tentacle.at = t;
        tapZone.hidden = true;
        warn(TENTACLE_LINES.declined, 'calm');
      }
    } else if (tentacle.phase === 'wrap' && age > (reduced ? 0.3 : 1.2)) {
      tentacle.phase = 'plunge';
      tentacle.at = t;
      tentacle.from = cam;
      mode = 'plunge';
      vel = 0;
      pending = 0;
      drag = null;
      aided = true;
      env.sound.descend(2600, tentacle.metres);
      env.pulse(0.5);
      if (!reduced) el.classList.add('fd-plunging');
    } else if (tentacle.phase === 'plunge') {
      const dur = reduced ? 0.6 : 2.6;
      const k = clamp(age / dur, 0, 1);
      cam = tentacle.from + tentacle.metres * easeInOut(k);
      if (k >= 1) {
        el.classList.remove('fd-plunging');
        mode = 'swim';
        env.sound.creak();
        env.sound.bubbles(18, 0.06);
        env.pulse(0.35);
        env.buzz(120);
        warn(`${TENTACLE_LINES.landed} Down ${fmtMetres(tentacle.metres)} m.`, 'calm');
        tentacle.phase = 'withdraw';
        tentacle.at = t;
        safeUntil = diveSecs + R.safeAfterDrag;
      }
    } else if (tentacle.phase === 'withdraw' && age > 2.6) {
      tentacle = null;
      unwarn();
      sinceTentacle = 0;
    }
  }

  // ------------------------------------------------------------ meeting things

  function noteMet(c: Creature, depth: number, whisper: number | null) {
    const was = kept.met[c.id];
    const res = meet({ ...kept, swum }, c.id, depth, whisper);
    kept = res.kept;
    saveFreeDive(kept);
    if (!was) env.announce(`New in your bestiary: ${c.name}.`);
  }

  function considerWhispers(things: Thing[]) {
    if (t < whisperUntil || Math.abs(vel) > 220 || Math.abs(pending) > 30 || mode !== 'swim') return;
    for (const th of things) {
      if (th.kind !== 'creature' || whispered.has(th.key)) continue;
      const y = H / 2 + (th.y - cam) * pxPerM;
      if (y < H * 0.22 || y > H * 0.72) continue;
      const c = creatureById(th.creature!);
      const had = (kept.met[c.id] as Sighting | undefined)?.heard ?? [];
      const fresh = c.whispers.map((_, i) => i).filter((i) => !had.includes(i));
      const pool = fresh.length ? fresh : c.whispers.map((_, i) => i);
      const i = pool[Math.floor(Math.random() * pool.length)];
      whispered.add(th.key);
      // an oracle, once it has said its own words, sometimes tells you about another day
      const told = c.oracle && !fresh.length && oracleLines.length && Math.random() < 0.6 ? oracleLines.shift()! : null;
      showWhisper(c.name, told ?? c.whispers[i]);
      speaker = th;
      noteMet(c, th.y, i);
      return;
    }
    if (sinceAmbient > 80 && Math.random() < 0.004) {
      const unheard = AMBIENT_WHISPERS.map((_, i) => i).filter((i) => !kept.ambient.includes(i));
      const pool = unheard.length ? unheard : AMBIENT_WHISPERS.map((_, i) => i);
      const i = pool[Math.floor(Math.random() * pool.length)];
      showWhisper(null, AMBIENT_WHISPERS[i], 'deep');
      kept = heardAmbient(kept, i);
      saveFreeDive(kept);
      sinceAmbient = 0;
    }
  }

  // ------------------------------------------------------------ what the zones below the city do

  function askOracle() {
    if (oracleAsking || !env.oracle) return;
    oracleAsking = true;
    env
      .oracle()
      .then((line) => {
        if (line && !oracleLines.includes(line)) oracleLines.push(line);
      })
      .catch(() => {})
      .finally(() => {
        // a refusal is not asked again straight away
        window.setTimeout(() => (oracleAsking = false), oracleLines.length ? 0 : 30_000);
      });
  }

  /** Carry the diver by dm metres (down is positive) over secs, as the hostiles do. */
  function carry(dm: number, secs: number) {
    caught = { from: cam, to: Math.max(0, cam + dm), start: t, dur: reduced ? 0.4 : secs };
    mode = 'caught';
    vel = 0;
    pending = 0;
    drag = null;
  }

  function clearHazard() {
    if (!hz) return;
    el.classList.remove(`fd-hz-${hz.kind}`);
    hz = null;
  }

  function startHazard(kind: Hazard) {
    if (hz || mode !== 'swim') return;
    hz = { kind, start: t, from: cam, phase: 'on', at: t, step: 0 };
    sinceHazard = 0;
    warn(HAZARD_LINES[kind].warn, kind === 'reverse' ? 'either' : 'reach');
    el.classList.add(`fd-hz-${kind}`);
    env.announce(HAZARD_LINES[kind].warn, true);
    switch (kind) {
      case 'toll':
        env.sound.toll();
        env.buzz([60, 2340, 60, 2340, 60]);
        break;
      case 'lampout':
        env.sound.creak();
        env.sound.whisper(0.3);
        env.buzz(40);
        break;
      case 'shatter':
        env.sound.glassRise(HZ.shatterSecs);
        quake('fd-quake', HZ.shatterSecs);
        break;
      case 'reverse':
        env.sound.leviathan();
        env.buzz([30, 60, 30]);
        break;
      case 'silence':
        env.sound.silence(HZ.silenceSecs);
        break;
      case 'breath':
        env.sound.inhale(HZ.breathSecs * 0.55);
        carry(HZ.breathIn, HZ.breathSecs * 0.5);
        break;
    }
  }

  function endHazard(line: string, cls = 'calm') {
    if (!hz) return;
    el.classList.remove(`fd-hz-${hz.kind}`);
    hz.phase = 'after';
    hz.at = t;
    warn(line, cls);
  }

  function hazardTick() {
    if (!hz) return;
    const age = t - hz.start;
    if (hz.phase === 'after') {
      if (t - hz.at > 2.6) {
        hz = null;
        unwarn();
      }
      return;
    }
    const L = HAZARD_LINES[hz.kind];
    switch (hz.kind) {
      case 'toll':
        // the first moment is for stopping: the stroke you were in the middle of is forgiven
        if (age < 1.4 || mode !== 'swim') hz.from = cam;
        else if (Math.abs(cam - hz.from) > HZ.tollSlack) {
          const up = Math.round(HZ.tollUp[0] + Math.random() * (HZ.tollUp[1] - HZ.tollUp[0]));
          const was = cam;
          carry(-up, 1.6);
          env.sound.knock(2, 1);
          env.sound.timeout();
          env.pulse(0.5);
          env.buzz([90, 40, 140]);
          quake('fd-jolt', 0.9);
          endHazard(`${L.bad} Up ${fmtMetres(was - Math.max(0, was - up))} m.`, 'caught');
        } else if (age > HZ.tollSecs) endHazard(L.ok);
        break;
      case 'lampout':
        if (age > HZ.lampoutSecs) {
          env.sound.creak();
          endHazard(L.ok);
        }
        break;
      case 'shatter':
        if (age > HZ.shatterSecs && mode === 'swim') {
          crackAt = t;
          carry(HZ.shatterDown, 1.3);
          env.pulse(0.45);
          env.buzz([20, 30, 20, 30, 120]);
          quake('fd-jolt', 0.8);
          endHazard(`${L.ok} Down ${fmtMetres(HZ.shatterDown)} m.`);
        }
        break;
      case 'reverse':
        if (age > HZ.reverseSecs) endHazard(L.ok);
        break;
      case 'silence':
        if (age > HZ.silenceSecs) {
          env.sound.knock(4, 1.2);
          env.pulse(0.3);
          env.buzz([45, 380, 45, 380, 45, 380, 45]);
          quake('fd-jolt', 2.2);
          endHazard(L.ok, 'caught');
        }
        break;
      case 'breath':
        if (hz.step === 0 && mode === 'swim') {
          // held at the bottom of the breath a moment, then let out
          hz.step = 1;
          hz.at = t;
        } else if (hz.step === 1 && t - hz.at > 0.8) {
          hz.step = 2;
          env.sound.inhale(HZ.breathSecs * 0.45);
          carry(-HZ.breathOut, HZ.breathSecs * 0.45);
        } else if (hz.step === 2 && mode === 'swim') endHazard(L.ok);
        break;
    }
  }

  /** Over the ink: the dark when the lamp goes out, with what is looking in it, and the glass cracking. */
  function drawHazard(f: InkFrame) {
    if (!ctx) return;
    const want = hz?.kind === 'lampout' && hz.phase === 'on' ? 1 : 0;
    lampDark += (want - lampDark) * (1 - Math.exp(-frameDt * (want ? 3 : 1.2)));
    if (lampDark > 0.01) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(0,0,0,${(lampDark * 0.88).toFixed(3)})`;
      ctx.fillRect(0, 0, f.w, f.h);
      // two pairs of empty rings, a long way apart, turning to follow you
      for (const [x, y, s, sd] of [[0.28, 0.36, 0.42, 5], [0.7, 0.62, 0.3, 9]] as const) {
        ctx.save();
        ctx.translate(f.w * x, f.h * y);
        drawDeepOrnament(ink, 'watcher', f.U * s, sd, t, lampDark, 0);
        ctx.restore();
      }
      ctx.restore();
    }
    const ca = t - crackAt;
    if (ca >= 0 && ca < 1.8) {
      const a = 1 - ca / 1.8;
      const r = rng(hash(Math.floor(crackAt * 10)));
      const p = new Path2D();
      const cx = f.w * (0.35 + r() * 0.3);
      const cy = f.h * (0.35 + r() * 0.3);
      for (let i = 0; i < 9; i++) {
        let ang = (i / 9) * Math.PI * 2 + r() * 0.5;
        let x = cx;
        let y = cy;
        p.moveTo(x, y);
        for (let j = 0; j < 6; j++) {
          ang += (r() - 0.5) * 0.7;
          const L = Math.min(f.w, f.h) * (0.04 + r() * 0.08);
          x += Math.cos(ang) * L;
          y += Math.sin(ang) * L;
          p.lineTo(x, y);
        }
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ink.stroke(p, 1.3, a, [0.85, 1, 0.97]);
      ctx.restore();
    }
  }

  // ------------------------------------------------------------ rising and surfacing

  function rise() {
    if (mode === 'surfaced' || reef === 'held') return;
    if (mode !== 'swim' && mode !== 'caught') return;
    env.sound.click();
    if (cam < 1) {
      finish();
      return;
    }
    hostile = null;
    tentacle = null;
    clearHazard();
    tapZone.hidden = true;
    unwarn();
    el.classList.remove('fd-danger', 'fd-plunging');
    env.tension(0);
    mode = 'zoom';
    vel = 0;
    pending = 0;
    drag = null;
    zoom = { from: cam, start: t, dur: reduced ? 0.3 : clamp(0.7 + cam / 5000, 0.8, 1.6) };
    env.sound.bubbles(30, 0.08);
    if (!reduced) el.classList.add('fd-rising');
  }

  function recordDive() {
    kept = surfaced({ ...kept, swum }, deepest, swum, reef === 'held' || reef === 'past');
    saveFreeDive(kept);
  }

  function checkReef() {
    if (!env.onUndertow || reef === 'past' || reef === 'held' || (mode !== 'swim' && mode !== 'plunge')) return;
    if (reef === 'above' && cam >= REEF_AT - 1800) {
      reef = 'near';
      env.onNearReef?.();
    }
    if (cam < REEF_AT) return;
    // This encounter can outlive the page. Bank today's finds now, then keep
    // updating this very dive if the player carries on to the deeper pages.
    recordDive();
    reef = 'held';
    cancelAnimationFrame(raf);
    reel.pause();
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    drag = null;
    pending = vel = 0;
    let returned = false;
    env.onUndertow(() => {
      if (returned || !running) return;
      returned = true;
      reef = 'past';
      onVisible();
    });
  }

  function finish() {
    mode = 'surfaced';
    el.classList.remove('fd-rising');
    recordDive();
    const metCount = Object.keys(kept.met).length;
    const isRecord = deepest > bestAtStart && deepest > 0;
    card.replaceChildren(
      h('img', { class: 'fd-card__window', src: 'freedive/lit-window.webp', alt: '', 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'plate fd-card__plate' },
        h('p', { class: 'kicker' }, 'Surfaced'),
        h('p', { class: 'fd-card__deep' }, h('b', {}, fmtMetres(deepest)), ' m'),
        h('p', { class: 'fd-card__line' }, isRecord ? 'Deeper than you have ever gone. The deep has written it down.' : kept.best ? `Your deepest Free Dive is ${fmtMetres(kept.best)} m.` : 'You did not go far. The deep noticed anyway.'),
        h(
          'ul',
          { class: 'fd-card__stats' },
          h('li', {}, h('b', {}, String(metCount)), ` of ${CREATURES.length} creatures met`),
          h('li', {}, h('b', {}, String(whisperCount(kept))), ` of ${totalWhispers()} whispers heard`),
          aided ? h('li', {}, 'A tentacle helped you down this time') : null,
        ),
        h(
          'div',
          { class: 'fd-card__actions' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => again() }, 'Dive again'),
          h('button', { class: 'btn', type: 'button', onclick: () => env.onLog() }, 'Free Dive log'),
          h('button', { class: 'btn ghost', type: 'button', onclick: () => env.onExit() }, 'Back to the title'),
        ),
      ),
    );
    card.hidden = false;
    env.announce(`Surfaced. ${fmtMetres(deepest)} metres.`);
    card.querySelector<HTMLButtonElement>('.btn.primary')?.focus({ preventScroll: true });
  }

  function again() {
    env.sound.click();
    card.hidden = true;
    seed = (Math.random() * 1e9) | 0;
    chunks.clear();
    creatures.clear();
    whispered.clear();
    cam = 0;
    vel = 0;
    pending = 0;
    deepest = 0;
    bestAtStart = kept.best;
    reef = 'above';
    pageNotes.length = 0;
    aided = false;
    diveSecs = 0;
    sinceHostile = 0;
    sinceTentacle = 0;
    clearHazard();
    sinceHazard = 0;
    safeUntil = 0;
    longTold = 0;
    shownZone = -1;
    mode = 'swim';
  }

  // ------------------------------------------------------------ the frame

  function thingsNear(): Thing[] {
    const out: Thing[] = [];
    const lo = Math.floor((cam - SCREEN_M * 1.6) / CHUNK);
    const hi = Math.floor((cam + SCREEN_M * 1.6) / CHUNK);
    for (let c = Math.max(0, lo); c <= hi; c++) {
      let list = chunks.get(c);
      if (!list) {
        list = chunkThings(c, seed);
        chunks.set(c, list);
      }
      out.push(...list);
    }
    const wlo = Math.floor((cam - SCREEN_M * 2) / CREATURE_WINDOW);
    const whi = Math.floor((cam + SCREEN_M * 2) / CREATURE_WINDOW);
    for (let w = Math.max(0, wlo); w <= whi; w++) {
      if (!creatures.has(w)) creatures.set(w, windowCreature(w, seed));
      const cr = creatures.get(w);
      if (cr) out.push(cr);
    }
    if (chunks.size > 400) for (const k of chunks.keys()) if (k < lo - 20 || k > hi + 20) chunks.delete(k);
    if (creatures.size > 200) for (const k of creatures.keys()) if (k < wlo - 10 || k > whi + 10) creatures.delete(k);
    return out;
  }

  let frameTimes: number[] = [];
  function frame(now: number) {
    if (!running || reef === 'held') return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (document.hidden || el.closest('[inert]')) return;
    t += dt;
    frameDt = dt;
    frameTimes.push(dt);
    if (frameTimes.length >= 90) {
      const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      if (avg > 0.026 && dpr > 1) {
        slow.add(slow.size);
        if (slow.size > 2) resize();
      }
      frameTimes = [];
    }

    // movement
    if (mode === 'swim') {
      const pi = Math.floor(cam / PATCH_M);
      if (pi !== patchIdx) {
        const was = patch;
        patch = patchAt(cam);
        patchIdx = pi;
        if (patch.thick && !was.thick) flowNote('The water thickens. Every stroke costs more.');
        else if (patch.current && Math.sign(patch.current) !== Math.sign(was.current)) flowNote(patch.current > 0 ? 'A current has you. It is carrying you down.' : 'A current is pushing you back up.');
        else if (!patch.thick && !patch.current && (was.thick || was.current)) flowNote('The water lets go of you.');
      }
      flow += (patch.current - flow) * (1 - Math.exp(-dt * 0.8));
      const thick = patch.thick;
      if (!drag) {
        if (Math.abs(pending) > 0.01) {
          const k = 1 - Math.pow(thick ? 0.02 : 0.0005, dt);
          const step = pending * k;
          cam += step;
          pending -= step;
        }
        if (Math.abs(vel) > 0.5) {
          cam += vel * dt;
          vel *= Math.exp(-dt * (thick ? 4.2 : 1.7));
        } else vel = 0;
        if (Math.abs(flow) > 0.2 && hz?.kind !== 'toll') cam += flow * dt;
      } else drag.cam += flow * dt;
      if (cam < 0) {
        cam = 0;
        vel = 0;
        pending = Math.max(0, pending);
      }
      if (!aided) swum = Math.max(swum, cam);
      diveSecs += dt;
      sinceHostile += dt;
      sinceTentacle += dt;
      sinceAmbient += dt;
    } else if (mode === 'zoom' && zoom) {
      const k = clamp((t - zoom.start) / zoom.dur, 0, 1);
      cam = zoom.from * (1 - easeInOut(k));
      if (k >= 1) {
        zoom = null;
        cam = 0;
        finish();
      }
    } else if (mode === 'caught' && caught) {
      const k = clamp((t - caught.start) / caught.dur, 0, 1);
      cam = caught.from + (caught.to - caught.from) * easeInOut(k);
      if (k >= 1) {
        caught = null;
        mode = 'swim';
      }
    }
    if (speaker) {
      const gap = speaker.y - cam;
      if (t > whisperUntil || Math.abs(gap) > SCREEN_M * 0.7 || mode !== 'swim') speaker = null;
      else speaker.y += (cam - SCREEN_M * 0.08 - speaker.y) * (1 - Math.exp(-dt * 0.9));
    }

    // the rare things
    const hzKind = artZoneAt(cam).hazard;
    const zNow = Math.floor(cam / 1000);
    if (zNow !== hazardZone) {
      hazardZone = zNow;
      sinceHazard = 0;
    }
    if (mode === 'swim' && !hostile && !tentacle && !hz && hzKind) {
      sinceHazard += dt;
      if (due(sinceHazard, HZ.quiet, HZ.perSec, dt, Math.random())) startHazard(hzKind);
    }
    if (cam > REEF_AT - 1500 && oracleLines.length < 2) askOracle();
    if (mode === 'swim' && !hostile && !tentacle && !hz && cam > 150) {
      const longDive = diveSecs > RARITY.longMinutes[0] * 60;
      const calm = longDive ? 0.4 : 1;
      if (diveSecs > safeUntil && due(sinceHostile, R.hostileQuiet, R.hostilePerSec * calm, dt, Math.random()) && Math.abs(vel) < 300) startHostile();
      else if (due(sinceTentacle, R.tentacleQuiet, R.tentaclePerSec * calm, dt, Math.random())) startTentacle();
    }
    hostileTick(dt);
    tentacleTick();
    hazardTick();
    deepest = Math.max(deepest, cam);
    if (mode === 'swim' && diveSecs > nextOmen) {
      if (cam > 2500 && !hostile && !tentacle) omen();
      nextOmen = diveSecs + (cam > 2500 ? omenGap() : 10);
    }
    if (!hostile && heartUntil > t) {
      heartOn = true;
      env.tension(0.3 + 0.2 * Math.sin((heartUntil - t) * 0.6));
    } else if (heartOn) {
      heartOn = false;
      if (!hostile) env.tension(0);
    }
    if (flowUntil && t > flowUntil) {
      flowEl.classList.remove('on');
      flowUntil = 0;
    }

    // long dives: the deep asks you, kindly, to go up
    const longAt = RARITY.longMinutes;
    if (mode === 'swim' && longTold < 2 && diveSecs > longAt[longTold] * 60 && t > whisperUntil) {
      showWhisper(null, LONG_DIVE_LINES[longTold], 'deep');
      longTold++;
      if (longTold === 2) surfaceBtn.classList.add('beckon');
    }

    // the zone
    const zi = Math.floor(cam / 1000);
    if (zi !== shownZone && (mode === 'swim' || mode === 'plunge')) {
      if (shownZone >= 0 || cam < 5) showBanner(cam);
      shownZone = zi;
      // a page of the comic drifts up from the depth it was lost at
      const up = pagesSurfacing(cam, kept.pages);
      if (up.length) {
        kept = { ...kept, pages: [...kept.pages, ...up.map((p) => p.id)] };
        saveFreeDive(kept);
        const n = up.map((p) => String(p.n).padStart(2, '0')).join(', ');
        const chs = [...new Set(up.map(chapterOf))].join(' and ');
        const one = up.length === 1;
        // Keep the page announcement on the dive's clock through an Undertow.
        pageNotes.push({ at: t + 6.5, line: `${one ? 'A page has' : 'Pages have'} surfaced: Chapter ${chs}, ${one ? 'page' : 'pages'} ${n}. ${one ? 'It is' : 'They are'} waiting in the Drowned Archive.` });
      }
    }
    if (pageNotes.length && t >= pageNotes[0].at) showWhisper(null, pageNotes.shift()!.line, 'deep');
    if (bannerTimer && t > bannerTimer) {
      banner.classList.remove('on');
      bannerTimer = 0;
      if (flowLater) {
        const note = flowLater;
        flowLater = null;
        flowNote(note);
      }
    }
    if (whisperUntil && t > whisperUntil) {
      whisperEl.classList.remove('on');
      whisperUntil = 0;
    }
    depthNum.textContent = fmtMetres(cam);
    deepen(dt);
    placeVista();
    placeBeast();
    const bd = backdropDepth(cam);
    env.backdrop(bd);

    // the ink
    if (!ctx) return checkReef();
    const pal = paletteAt(bd);
    const inv = invertAt(bd);
    const cw = canvas.width;
    const ch = canvas.height;
    const frameData: InkFrame = {
      ctx,
      w: cw,
      h: ch,
      cam,
      t,
      pxPerM: pxPerM * dpr,
      U: Math.min(cw, ch * 0.62) * 0.9,
      px: dpr * clamp(Math.min(W, H) / 430, 0.8, 1.6),
      invert: inv,
      pal,
      motion: reduced ? 0.3 : 1,
      strange: clamp((cam - 700) / 1500, 0, 1),
    };
    ink.frame = frameData;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const all = thingsNear();
    const vis = all.filter((th) => ink.visible(th));
    vis.sort((a, b) => a.layer - b.layer || (a.kind === 'creature' ? 1 : 0) - (b.kind === 'creature' ? 1 : 0));
    for (const th of vis) ink.draw(th);
    drawWrongness(frameData);
    drawRecord(frameData);
    drawEvents(frameData);
    drawHazard(frameData);
    considerWhispers(vis);
    checkReef();
  }

  // Will's painted plates, from his comic, met once each on the way down; past the named
  // zones they come back in other inks, and some of them hang upside down
  const PLATES: Array<{ at: number; src: string }> = [
    { at: 1000, src: 'doorway' },
    { at: 2400, src: 'zone-sponges' },
    { at: 3300, src: 'zone-whalefall' },
    { at: 3900, src: 'empty-bed' },
    { at: 4500, src: 'zone-brine' },
    { at: 5100, src: 'abyssal-snow' },
    { at: 5700, src: 'zone-vents' },
    { at: 6300, src: 'zone-stairway' },
    { at: 6900, src: 'wall' },
    { at: 7500, src: 'zone-crack' },
    { at: 8100, src: 'causeway' },
    { at: 8700, src: 'zone-pipes' },
    { at: 9300, src: 'towers' },
    { at: 9900, src: 'zone-colossus' },
    // Chapter II of Will's comic, met among the pages it lost: the ice coast, the swamp
    // where day never came, the ring of fire, and the city under the sea
    { at: 10750, src: 'ch2-ice' },
    { at: 11300, src: 'ch2-cypress' },
    { at: 12750, src: 'ch2-ring' },
    { at: 14250, src: 'ch2-city' },
  ];
  const DEEP_PLATES = ['ch2-cypress', 'causeway-linocut', 'ch2-ring', 'zone-colossus', 'towers-riso', 'abyssal-snow', 'zone-crack', 'causeway-pencil', 'empty-bed', 'zone-pipes', 'towers-linocut', 'kelp-cathedral', 'zone-stairway', 'causeway-riso', 'wall', 'zone-vents', 'towers-oil', 'ch2-city', 'doorway', 'zone-whalefall', 'ch2-ice'];
  const PLATE_NEAR = 290;
  function plateNear(d: number): { at: number; src: string; flip: boolean } | null {
    for (const p of PLATES) if (Math.abs(d - p.at) <= PLATE_NEAR) return { ...p, flip: false };
    if (d < 11000) return null;
    const i = Math.round((d - 12000) / 1500);
    const at = 12000 + i * 1500;
    if (i < 0 || Math.abs(d - at) > PLATE_NEAR) return null;
    return { at, src: DEEP_PLATES[hash(i * 911 + 5) % DEEP_PLATES.length], flip: i % 3 === 1 };
  }
  // Will's three moving pictures, aged like the plates: they take a plate's place while
  // you pass them, and play only then
  const REELS = [
    { at: 400, src: 'v-kelp' },
    { at: 1700, src: 'v-biolum' },
    { at: 10250, src: 'v-eye' },
  ];
  const REEL_NEAR = 300;
  let reelSrc = '';
  const reelExt = reel.canPlayType('video/mp4; codecs="avc1.42E01E"') ? 'mp4' : 'webm';
  function placeReel(): boolean {
    const r = REELS.find((x) => Math.abs(cam - x.at) <= REEL_NEAR);
    if (!r) {
      if (reelSrc && !reel.paused) reel.pause();
      if (reel.style.opacity !== '0') reel.style.opacity = '0';
      return false;
    }
    if (r.src !== reelSrc) {
      reelSrc = r.src;
      reel.src = `freedive/${r.src}.${reelExt}`;
    }
    if (reel.paused) void reel.play().catch(() => {});
    const near = Math.abs(cam - r.at);
    const iw = Math.max(W, H * 0.5625) * 1.05;
    const ih = iw / 0.5625;
    const top = H / 2 + (r.at - cam) * pxPerM * 0.35 - ih / 2;
    reel.style.width = `${iw}px`;
    reel.style.transform = `translate(${(W - iw) / 2}px, ${top}px)`;
    reel.style.opacity = String(Math.min(1, Math.max(0, 1 - near / REEL_NEAR) * 1.5) * 0.9);
    return true;
  }

  let vistaSrc = 'doorway';
  function placeVista() {
    if (placeReel()) {
      if (vista.style.opacity !== '0') vista.style.opacity = '0';
      return;
    }
    const p = plateNear(cam);
    if (!p) {
      if (vista.style.opacity !== '0') vista.style.opacity = '0';
      return;
    }
    if (p.src !== vistaSrc) {
      vistaSrc = p.src;
      vista.src = `freedive/${p.src}.webp`;
    }
    const near = Math.abs(cam - p.at);
    const aspect = vista.naturalWidth ? vista.naturalHeight / vista.naturalWidth : 1.5;
    const iw = aspect < 1 ? Math.min(W * 1.15, H * 1.1) : Math.min(W * 1.1, H * 0.75);
    const ih = iw * aspect;
    const top = H / 2 + (p.at - cam) * pxPerM * 0.35 - ih * (aspect < 1 ? 0.5 : 0.72);
    vista.style.width = `${iw}px`;
    vista.style.transform = `translate(${(W - iw) / 2}px, ${top}px)${p.flip ? ' scaleY(-1)' : ''}`;
    vista.style.opacity = String(Math.min(1, Math.max(0, 1 - near / PLATE_NEAR) * 1.4));
  }

  // Will's eight monsters, painted for the dive: each is passed once on the way down,
  // and each moves its own way: the drifter sinks past, the lamprey rises from under
  // you, the coil is too big for the screen and slides across it, the eye opens.
  type BeastWay = 'sink' | 'near' | 'side' | 'rise' | 'floor' | 'cross' | 'turn' | 'open';
  const BEASTS: Array<{ at: number; src: string; way: BeastWay; size: number }> = [
    { at: 1750, src: 'm-siphon', way: 'sink', size: 0.95 },
    { at: 2850, src: 'm-angler', way: 'near', size: 1.05 },
    { at: 4200, src: 'm-mimic', way: 'side', size: 0.8 },
    { at: 5400, src: 'm-lamprey', way: 'rise', size: 1.1 },
    { at: 6000, src: 'm-tripod', way: 'floor', size: 1.0 },
    { at: 7200, src: 'm-coil', way: 'cross', size: 1.7 },
    { at: 8400, src: 'm-spiral', way: 'turn', size: 1.15 },
  ];
  const BEAST_NEAR = 260;
  const beastsSeen = new Set<number>();
  function beastNear(d: number) {
    for (const b of BEASTS) if (Math.abs(d - b.at) <= BEAST_NEAR) return { ...b, flip: false };
    if (d < 11000) return null;
    // far down they come back, in no order, and some of them the wrong way up
    const i = Math.round((d - 12750) / 1500);
    const at = 12750 + i * 1500;
    if (i < 0 || Math.abs(d - at) > BEAST_NEAR) return null;
    return { ...BEASTS[hash(i * 577 + 3) % BEASTS.length], at, flip: i % 4 === 2 };
  }
  let beastSrc = 'm-siphon';
  function placeBeast() {
    const b = beastNear(cam);
    if (!b) {
      if (beast.style.opacity !== '0') beast.style.opacity = '0';
      return;
    }
    if (b.src !== beastSrc) {
      beastSrc = b.src;
      beast.src = `freedive/${b.src}.webp`;
    }
    if (!beastsSeen.has(b.at) && Math.abs(cam - b.at) < BEAST_NEAR * 0.6) {
      beastsSeen.add(b.at);
      if (b.way === 'rise' || b.way === 'open' || b.way === 'cross') env.sound.leviathan();
      else env.sound.rumble(0.5);
    }
    const u = (cam - b.at) / BEAST_NEAR; // -1 as it comes, 0 when it is with you, 1 as it goes
    const aspect = beast.naturalWidth ? beast.naturalHeight / beast.naturalWidth : 1.5;
    const base = Math.min(W * 0.95, H * 0.62 / aspect) * b.size;
    let s = 1;
    let x = (W - base) / 2;
    let y = (H - base * aspect) / 2;
    let rot = 0;
    let sy = 1;
    const sway = Math.sin(t * 0.4 + b.at) * 0.04;
    switch (b.way) {
      case 'sink': // it drifts down past you, slower than you fall
        y += -u * H * 0.55;
        x += Math.sin(t * 0.25) * W * 0.05 - W * 0.08;
        rot = sway * 0.6;
        break;
      case 'near': // out of the dark, nearer, the lure first
        s = 0.55 + 0.45 * (1 - Math.abs(u)) + Math.max(0, u) * 0.3;
        y += -u * H * 0.25;
        break;
      case 'side': // it stands at the edge and watches you go by
        x = W - base * 0.7;
        y += -u * H * 0.45;
        rot = sway;
        break;
      case 'rise': // from under you, mouth first
        s = 0.7 + 0.5 * (1 - Math.abs(u));
        y += H * 0.35 - (u + 1) * H * 0.3;
        break;
      case 'floor': // standing on the floor, very still
        y = H * 0.55 - u * H * 0.5;
        break;
      case 'cross': // far too big; it slides across and never all of it shows
        x = -base * 0.4 + (u + 1) * 0.5 * (W - base * 0.2) - base * 0.2;
        y += -u * H * 0.2;
        rot = -0.15 + u * 0.1;
        break;
      case 'turn': // a slow whirlpool of jaws
        rot = t * 0.12;
        y += -u * H * 0.35;
        break;
      case 'open': // the eye at the floor, opening as you come
        sy = 0.15 + 0.85 * Math.min(1, Math.max(0, 1.3 - Math.abs(u) * 1.2));
        y += H * 0.1 - u * H * 0.35;
        break;
    }
    beast.style.width = `${base}px`;
    beast.style.transformOrigin = '50% 50%';
    beast.style.transform = `translate(${x}px, ${y}px) rotate(${rot}rad) scale(${s}, ${s * sy * (b.flip ? -1 : 1)})`;
    const a = Math.min(1, Math.max(0, 1 - Math.abs(u)) * 1.6);
    beast.style.opacity = String(a * 0.92);
  }

  // ------------------------------------------------------------ the deep going wrong

  function flowNote(text: string) {
    if (bannerTimer) {
      flowLater = text;
      return;
    }
    flowLater = null;
    flowEl.textContent = text;
    flowEl.classList.remove('on');
    void flowEl.offsetWidth;
    flowEl.classList.add('on');
    flowUntil = t + 5;
  }

  /** Seconds until the deep next shakes: about a minute at first, every quarter-minute far down. */
  function omenGap() {
    const base = Math.max(14, 60 - cam / 900);
    return (fast ? 0.2 : 1) * base * (0.6 + Math.random() * 0.8);
  }

  function quake(cls: 'fd-quake' | 'fd-jolt', secs: number) {
    if (reduced) return;
    el.classList.remove('fd-quake', 'fd-jolt');
    void el.offsetWidth;
    el.classList.add(cls);
    window.setTimeout(() => el.classList.remove(cls), secs * 1000);
  }

  /** Rumbling, knocking on the hull, your heart: one of them, sometimes two, more often the deeper you are. */
  function omen() {
    const deep = clamp((cam - 2500) / 30000, 0, 1);
    const s = 0.55 + deep * 0.45;
    const roll = Math.random();
    if (roll < 0.4) {
      env.sound.rumble(s);
      quake('fd-quake', 2.6);
      env.pulse(0.12 + 0.2 * deep);
      env.buzz([80, 60, 160, 60, 80]);
    } else if (roll < 0.72) {
      const n = 3 + Math.floor(Math.random() * (2 + deep * 3));
      env.sound.knock(n, s);
      quake('fd-jolt', 0.5 * n + 0.3);
      env.buzz(Array.from({ length: n }, () => [45, 380]).flat());
    } else {
      heartUntil = t + 6 + deep * 6;
    }
    if (deep > 0.3 && Math.random() < deep * 0.6) window.setTimeout(() => running && reef !== 'held' && env.sound.rumble(s * 0.7), 1800);
  }

  /** Per frame: the drone and the warp of the abyss grow with depth; past 7 km the colours turn. */
  function deepen(dt: number) {
    env.sound.setZoneVoice(artZoneAt(cam).voice ?? null);
    env.sound.setAbyssal(cam < 2500 ? 0 : Math.pow(clamp((cam - 2500) / 27500, 0, 1), 0.7));
    const km = Math.floor(cam / 1000);
    if (km !== muKm) {
      mu = mutationAt(cam);
      muKm = km;
    }
    const e = 1 - Math.exp(-dt * 0.6);
    let dh = mu.hue - look.hue;
    if (dh > 180) dh -= 360;
    if (dh < -180) dh += 360;
    look.hue = (look.hue + dh * e + 360) % 360;
    look.neg += ((mu.negative ? 1 : 0) - look.neg) * e;
    look.mirror += ((mu.mirror ? 1 : 0) - look.mirror) * e;
    look.warp += (mu.warp - look.warp) * e;
    const wrong = Math.round(clamp(mu.intensity, 0, 1) * 50) / 50;
    if (wrong !== lastDeep) {
      lastDeep = wrong;
      env.deep(wrong);
    }
    let filter = '';
    if (cam > 6800 && (look.hue > 1 && look.hue < 359 || look.neg > 0.02 || mu.intensity > 0.05)) {
      const hue = Math.round(look.hue + (reduced ? 0 : Math.sin(t * 0.07) * 25 * mu.intensity));
      filter = `hue-rotate(${hue}deg) saturate(${(1 + mu.intensity * 0.7).toFixed(2)})${look.neg > 0.02 ? ` sepia(${(look.neg * 0.7).toFixed(2)}) saturate(${(1 + look.neg * 1.4).toFixed(2)}) contrast(${(1 + look.neg * 0.2).toFixed(2)})` : ''}`;
    }
    // the Hush drains the colour out with the sound
    if (hz?.kind === 'silence' && hz.phase === 'on') filter = `${filter} grayscale(0.85) brightness(0.8)`.trim();
    if (filter !== lastFilter) {
      lastFilter = filter;
      canvas.style.filter = filter;
      vista.style.filter = filter;
      env.tint(filter);
    }
    const warped = look.warp > 0.02 && !reduced ? `skewX(${(Math.sin(t * 0.13) * 2.2 * look.warp).toFixed(2)}deg) scale(${(1 + Math.sin(t * 0.21) * 0.025 * look.warp).toFixed(3)}, ${(1 + Math.cos(t * 0.17) * 0.04 * look.warp).toFixed(3)})` : '';
    // the Upside Sea turns the plate over while down is up; the Lung swells it on the breath
    flipY += ((reduced ? 1 : upside()) - flipY) * (1 - Math.exp(-dt * 3.5));
    const swell = hz?.kind === 'breath' && hz.phase === 'on' && !reduced ? 1 + 0.09 * Math.sin(clamp((t - hz.start) / HZ.breathSecs, 0, 1) * Math.PI) : 1;
    const turned = Math.abs(flipY - 1) > 0.002 || swell > 1.001 ? ` scale(${swell.toFixed(3)}, ${(flipY * swell).toFixed(3)})` : '';
    canvas.style.transform = `${warped}${turned}`.trim();
  }

  /** The kaleidoscope, the eyes that follow you, and the lines of a current. */
  function drawWrongness(f: InkFrame) {
    if (!ctx) return;
    if (look.mirror > 0.02) {
      ctx.save();
      ctx.globalAlpha = 0.55 * look.mirror;
      ctx.setTransform(-1, 0, 0, 1, f.w, 0);
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
    }
    for (let i = 0; i < mu.watchers; i++) {
      const hsh = hash(muKm * 37 + i * 53);
      const x = (i % 2 ? 0.1 + (hsh % 10) / 100 : 0.9 - (hsh % 10) / 100) * f.w;
      const y = (0.18 + ((hsh >> 4) % 60) / 100) * f.h;
      ctx.save();
      ctx.translate(x, y);
      drawDeepOrnament(ink, 'watcher', f.U * (0.35 + ((hsh >> 9) % 30) / 100), hsh % 9999, t, 0.35 + 0.5 * mu.intensity, 0);
      ctx.restore();
    }
    if (Math.abs(flow) > 1 || patch.thick) {
      ctx.save();
      const n = patch.thick ? 70 : 34;
      const col = f.invert > 0.4 ? `rgba(${Math.round(f.pal.line[0] * 255)},${Math.round(f.pal.line[1] * 255)},${Math.round(f.pal.line[2] * 255)},` : 'rgba(29,24,19,';
      for (let i = 0; i < n; i++) {
        const hx = hash(i * 7919 + 13);
        const x = ((hx % 1000) / 1000) * f.w;
        // the streaks are the water going past you: fixed in the water, so a current moves them
        const wy = (((hx >> 10) % 1000) / 1000) * SCREEN_M * 1.2;
        const y = ((((wy - cam * (patch.thick ? 0.4 : 1) - t * flow * 0.6) % (SCREEN_M * 1.2)) + SCREEN_M * 1.2) % (SCREEN_M * 1.2)) * f.pxPerM * (1 / 1.2);
        if (patch.thick) {
          ctx.fillStyle = `${col}${(0.12 + (i % 5) * 0.03).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x + Math.sin(t * 0.3 + i) * 6 * dpr, y, (1 + (i % 3)) * dpr, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const len = clamp(Math.abs(flow) * 1.6, 12, 60) * dpr;
          ctx.strokeStyle = `${col}${(0.16 + (i % 4) * 0.05).toFixed(3)})`;
          ctx.lineWidth = dpr;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.sin(i) * 3 * dpr, y + (flow > 0 ? -len : len));
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  function drawRecord(f: InkFrame) {
    if (!kept.best || !ctx) return;
    const y = f.h / 2 + (kept.best - f.cam) * f.pxPerM;
    if (y < -20 || y > f.h + 20) return;
    ctx.save();
    ctx.setLineDash([6 * dpr, 7 * dpr]);
    ctx.strokeStyle = f.invert > 0.4 ? 'rgba(240,220,170,0.55)' : 'rgba(29,24,19,0.55)';
    ctx.lineWidth = dpr;
    ctx.beginPath();
    ctx.moveTo(f.w * 0.06, y);
    ctx.lineTo(f.w * 0.94, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `italic ${13 * dpr}px "IM Fell English", Georgia, serif`;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.textAlign = 'right';
    ctx.fillText(`your deepest, ${fmtMetres(kept.best)} m`, f.w * 0.94, y - 6 * dpr);
    ctx.restore();
  }

  function drawEvents(f: InkFrame) {
    if (!ctx) return;
    if (hostile) {
      const prog = hostile.phase === 'warn' ? clamp((t - hostile.start) / RARITY.fleeSecs, 0, 1) : hostile.phase === 'caught' ? 1 : clamp(1 - (t - hostile.at) / 1.2, 0, 1) * 0.6;
      const show = hostile.phase === 'escaped' ? prog : 0.25 + prog * 0.75;
      ctx.save();
      if (hostile.dir === 'ring') {
        // a lamprey's disc of teeth, wider than the screen, closing on you
        ctx.translate(f.w / 2, f.h / 2);
        ctx.rotate(t * 0.04);
        const big = Math.hypot(f.w, f.h) * 0.62;
        const hue = hostile.kind === 'ember' ? 30 : hostile.kind === 'tide' ? 200 : hostile.kind === 'carillon' ? 40 : hostile.kind === 'shard' ? 150 : 0;
        ringMaw(ink, big * 2 * (1.15 - show * 0.35), t, hostile.phase === 'caught' ? 1 : show * 0.85, hue);
      } else if (hostile.dir === 'below') {
        ctx.translate(f.w / 2, f.h * (1.25 - show * 0.42));
        ink.gulperMouth(f.U * (0.8 + show * 0.6), t, show);
      } else if (hostile.kind === 'cantor') {
        ctx.translate(f.w / 2, f.h * (0.02 + show * 0.3));
        cantor(ink, f.U * (0.9 + show * 0.5), t, hostile.phase === 'caught' ? 1 : show);
      } else {
        // it comes down from the top corner, head first, jaws opening
        ctx.translate(f.w * (0.98 - show * 0.22), f.h * (-0.12 + show * 0.34));
        ctx.rotate(-1.0);
        ink.morayHead(f.U * (0.8 + show * 0.5), t, hostile.phase === 'caught' ? 1 : show);
      }
      ctx.restore();
    }
    if (tentacle) {
      const age = t - tentacle.at;
      const side = tentacle.side;
      let reach = 0;
      let curl = 0;
      let a = 1;
      if (tentacle.phase === 'reach') reach = easeInOut(clamp(age / 1.6, 0, 1)) * 0.75;
      else if (tentacle.phase === 'offer') {
        reach = 0.75 + Math.sin(t * 2) * 0.03;
        curl = 0.2 + 0.1 * Math.sin(t * 1.4);
      } else if (tentacle.phase === 'wrap') {
        reach = 0.75 + easeInOut(clamp(age / 1.2, 0, 1)) * 0.35;
        curl = easeInOut(clamp(age / 1.2, 0, 1));
      } else if (tentacle.phase === 'plunge') {
        reach = 1.1;
        curl = 1;
      } else {
        reach = 0.75 * (1 - clamp(age / 2, 0, 1));
        a = 1 - clamp(age / 2.4, 0, 1);
      }
      const fromX = side < 0 ? 0 : f.w;
      const tipX = fromX + (f.w / 2 - fromX) * reach;
      const tipY = f.h * 0.55;
      ink.tentacle(side, tipX, tipY, curl, t, a);
      if (tentacle.phase === 'offer') {
        const r = f.U * 0.14;
        tapZone.style.left = `${tipX / dpr - r / dpr}px`;
        tapZone.style.top = `${tipY / dpr - r / dpr}px`;
        tapZone.style.width = `${(2 * r) / dpr}px`;
        tapZone.style.height = `${(2 * r) / dpr}px`;
      }
    }
  }

  // ------------------------------------------------------------ life

  const onVisible = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && running && reef !== 'held') {
      lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener('visibilitychange', onVisible);

  raf = requestAnimationFrame(() => {
    resize();
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);
  });

  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    reel.pause();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisible);
    env.tension(0);
    env.sound.setAbyssal(0);
    env.sound.setZoneVoice(null);
    env.deep(0);
    env.tint('');
    if (mode !== 'surfaced' && deepest > 0) recordDive();
  }

  return {
    el,
    back: () => {
      if (mode === 'surfaced') env.onExit();
      else if (cam > 1) rise();
      else env.onExit();
    },
    stop,
  };
}

/** The silhouettes and records of the Free Dive bestiary, the book of whispers, and the record. */
export function freeDiveLogBody(onArchive: () => void): HTMLElement[] {
  const kept = loadFreeDive();
  const met = Object.keys(kept.met).length;
  const out: HTMLElement[] = [];
  out.push(
    h(
      'div',
      { class: 'fd-log__record' },
      h('p', { class: 'kicker' }, 'Deepest Free Dive'),
      h('p', { class: 'fd-log__best' }, kept.best ? h('b', {}, `${fmtMetres(kept.best)} m`) : 'Not yet'),
      kept.bestOn ? h('p', { class: 'fd-log__on' }, `on ${new Date(`${kept.bestOn}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`) : null,
      h('p', { class: 'flavor' }, 'None of this counts towards your career. The deep keeps a separate ledger for those who only came to look.'),
    ),
  );
  out.push(h('h3', { class: 'fd-log__h' }, `The bestiary · ${met} of ${CREATURES.length}`));
  const grid = h('ul', { class: 'fd-beasts' });
  for (const c of [...CREATURES].sort((a, b) => a.zone - b.zone)) {
    const s = kept.met[c.id] as Sighting | undefined;
    const pic = h('canvas', { class: `fd-beast__pic${s ? '' : ' unmet'}`, width: 240, height: 240, 'aria-hidden': 'true' });
    paintCreature(pic, c.id, !s);
    grid.append(
      h(
        'li',
        { class: `fd-beast${s ? ' met' : ''}${c.hostile ? ' hostile' : ''}` },
        pic,
        h('p', { class: 'fd-beast__name' }, s ? c.name : 'Not yet met'),
        h(
          'p',
          { class: 'fd-beast__note' },
          s ? `${ZONES[c.zone - 1].name} · first at ${fmtMetres(s.at)} m${s.dragged ? ' (dragged)' : ''}` : c.hostile ? 'Something with teeth' : `Somewhere in ${ZONES[c.zone - 1].name}`,
        ),
        s ? h('p', { class: 'fd-beast__truly' }, c.truly) : null,
      ),
    );
  }
  out.push(grid);
  out.push(h('p', { class: 'flavor fd-log__more' }, 'Below 2,000 m there are more. The deep has not finished drawing them.'));

  out.push(h('h3', { class: 'fd-log__h' }, `Whispers collected · ${whisperCount(kept)} of ${totalWhispers()}`));
  const book = h('ol', { class: 'fd-whispers' });
  for (const c of [...CREATURES].sort((a, b) => a.zone - b.zone)) {
    const s = kept.met[c.id] as Sighting | undefined;
    for (const i of s?.heard ?? []) if (c.whispers[i]) book.append(h('li', {}, h('q', {}, c.whispers[i]), h('span', { class: 'fd-whispers__who' }, c.name)));
  }
  for (const i of kept.ambient) if (AMBIENT_WHISPERS[i]) book.append(h('li', {}, h('q', {}, AMBIENT_WHISPERS[i]), h('span', { class: 'fd-whispers__who' }, 'the dark itself')));
  if (!book.childElementCount) out.push(h('p', { class: 'flavor' }, 'Nothing has spoken to you yet. Slow down near something, and listen.'));
  else out.push(book);

  out.push(h('button', { class: 'btn fd-log__archive', type: 'button', onclick: onArchive }, 'Open the Drowned Archive'));
  return out;
}

/** One creature on a small plate, glowing if met, a faint blurred shape if not. */
function paintCreature(canvas: HTMLCanvasElement, id: CreatureKind, unmet: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const hh = canvas.height;
  const pal = paletteAt(1500);
  const ink = new Ink({ ctx, w, h: hh, cam: 0, t: 3, pxPerM: 1, U: w * 0.95, px: 1.4, invert: 1, pal, motion: 0, strange: 0 });
  ctx.save();
  if (unmet) {
    ctx.filter = 'blur(3px) grayscale(1) brightness(0.5)';
  }
  const PORTHOLE_SCALE: Partial<Record<CreatureKind, number>> = { siphonophore: 0.25, moray: 0.55, gulper: 0.5, giantsquid: 0.42, oarfish: 0.5, puppet: 0.55, lastdiver: 0.7, finger: 0.6, cantor: 0.6, faceless: 1.3, cradle: 0.8, carillon: 0.85, shard: 0.85, throat: 0.75, hushmaw: 0.8, lampeater: 0.75, fallingup: 0.75, verger: 0.95, blindwife: 0.9, anchor: 0.85, cilia: 0.85 };
  const tall = id === 'siphonophore' || id === 'herald' || id === 'alarm';
  const thing: Thing = { key: id, kind: 'creature', creature: id, y: tall ? -w * 0.0 : 0, x: 0, s: PORTHOLE_SCALE[id] ?? 0.95, layer: 1, seed: 7, flip: false, reach: 0 };
  ctx.translate(0, id === 'herald' ? -hh * 0.18 : id === 'alarm' ? -hh * 0.25 : id === 'angler' ? hh * 0.05 : id === 'moray' ? 0 : 0);
  if (id === 'moray') {
    ctx.translate(w * 0.25, hh * 0.5);
    ink.morayHead(w * 0.55, 3, 0.6);
  } else if (id === 'gulper') {
    ctx.translate(w * 0.45, hh * 0.55);
    ink.gulperMouth(w * 0.42, 3, 0.8);
  } else ink.draw(thing);
  ctx.restore();
}
