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
  HOSTILE_LINES,
  LONG_DIVE_LINES,
  RARITY,
  TENTACLE_LINES,
  ZONES,
  artZoneAt,
  backdropDepth,
  dragMetres,
  due,
  hash,
  heardAmbient,
  loadFreeDive,
  meet,
  pickWeighted,
  rng,
  saveFreeDive,
  surfaced,
  totalWhispers,
  whisperCount,
  zoneLabel,
  type Creature,
  type CreatureKind,
  type FreeDiveKept,
  type Ornament,
  type Sighting,
} from '../game/freedive';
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
  buzz(pattern: number | number[]): void;
  announce(text: string, urgent?: boolean): void;
  /** Leave for the title. */
  onExit(): void;
  /** Open the Free Dive log (bestiary, whispers, archive). */
  onLog(): void;
  /** The sound switch, set at the end of the bar. */
  barEnd?: HTMLElement;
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
  dir: 'below' | 'above';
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

const SIDE_KINDS = new Set<Ornament['kind']>(['fan', 'brain', 'urchin', 'lily']);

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
        const layer = o.kind === 'kelp-arch' || o.kind === 'snow' ? 1 : roll < 0.4 ? 0.55 + r() * 0.25 : roll < 0.82 ? 1 : 1.22 + r() * 0.18;
        const side = r() < 0.5 ? -1 : 1;
        const x =
          o.kind === 'kelp-arch' || o.kind === 'snow'
            ? 0
            : SIDE_KINDS.has(o.kind)
              ? side * (0.6 + r() * 0.32)
              : o.kind === 'kelp'
                ? side * (0.35 + r() * 0.6)
                : (r() - 0.5) * 1.5;
        const reach = o.kind === 'kelp' ? 26 + r() * 18 : o.kind === 'kelp-arch' ? 40 : o.kind === 'shafts' ? 30 : o.kind === 'snow' ? 18 : o.kind === 'chain' ? 22 : 12;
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
  const tapZone = h('button', { class: 'fd-offer', type: 'button', hidden: true, 'aria-label': 'Touch the tentacle and be taken deeper' });
  const el = h('section', { class: 'screen fd-screen', 'aria-label': 'Free Dive' }, vista, canvas, veil, blots, bar, depthEl, banner, whisperEl, warnEl, hint, tapZone, card);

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

  let drag: { id: number; y: number; cam: number; samples: Array<[number, number]> } | null = null;
  const canSwim = () => mode === 'swim' && !(tentacle && (tentacle.phase === 'wrap' || tentacle.phase === 'plunge'));

  el.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      if (!canSwim()) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
      pending += (e.deltaY * unit) / pxPerM;
      vel = 0;
      started();
    },
    { passive: false },
  );
  canvas.addEventListener('pointerdown', (e) => {
    if (!canSwim()) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, y: e.clientY, cam, samples: [[performance.now(), cam]] };
    vel = 0;
    pending = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!canSwim()) {
      drag = null;
      return;
    }
    cam = Math.max(0, drag.cam + (drag.y - e.clientY) / pxPerM);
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
    if (!el.isConnected || card.hidden === false) return;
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
    pending += e.shiftKey && e.key === ' ' ? -s : s;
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

  if (fast) (window as unknown as { __fd: unknown }).__fd = { hostile: () => startHostile(), tentacle: () => startTentacle(), state: () => ({ cam, mode, hostile, tentacle }) };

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
    const dir: Hostile['dir'] = c.id === 'gulper' && cam > 220 ? 'below' : 'above';
    hostile = { kind: c.id, dir, start: t, from: cam, phase: 'warn', at: t };
    warn(HOSTILE_LINES[dir].warn, dir === 'below' ? 'rise' : 'dive');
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
      const moved = hostile.dir === 'below' ? hostile.from - cam : cam - hostile.from;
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
      showWhisper(c.name, c.whispers[i]);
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

  // ------------------------------------------------------------ rising and surfacing

  function rise() {
    if (mode === 'surfaced') return;
    if (mode !== 'swim' && mode !== 'caught') return;
    env.sound.click();
    if (cam < 1) {
      finish();
      return;
    }
    hostile = null;
    tentacle = null;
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

  function finish() {
    mode = 'surfaced';
    el.classList.remove('fd-rising');
    const before = kept.best;
    kept = surfaced({ ...kept, swum }, deepest, swum);
    saveFreeDive(kept);
    const metCount = Object.keys(kept.met).length;
    const isRecord = deepest > before && deepest > 0;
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
    aided = false;
    diveSecs = 0;
    sinceHostile = 0;
    sinceTentacle = 0;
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
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    t += dt;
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
      if (!drag) {
        if (Math.abs(pending) > 0.01) {
          const k = 1 - Math.pow(0.0005, dt);
          const step = pending * k;
          cam += step;
          pending -= step;
        }
        if (Math.abs(vel) > 0.5) {
          cam += vel * dt;
          vel *= Math.exp(-dt * 1.7);
        } else vel = 0;
      }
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
    deepest = Math.max(deepest, cam);
    if (speaker) {
      const gap = speaker.y - cam;
      if (t > whisperUntil || Math.abs(gap) > SCREEN_M * 0.7 || mode !== 'swim') speaker = null;
      else speaker.y += (cam - SCREEN_M * 0.08 - speaker.y) * (1 - Math.exp(-dt * 0.9));
    }

    // the rare things
    if (mode === 'swim' && !hostile && !tentacle && cam > 150) {
      const longDive = diveSecs > RARITY.longMinutes[0] * 60;
      const calm = longDive ? 0.4 : 1;
      if (diveSecs > safeUntil && due(sinceHostile, R.hostileQuiet, R.hostilePerSec * calm, dt, Math.random()) && Math.abs(vel) < 300) startHostile();
      else if (due(sinceTentacle, R.tentacleQuiet, R.tentaclePerSec * calm, dt, Math.random())) startTentacle();
    }
    hostileTick(dt);
    tentacleTick();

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
    }
    if (bannerTimer && t > bannerTimer) {
      banner.classList.remove('on');
      bannerTimer = 0;
    }
    if (whisperUntil && t > whisperUntil) {
      whisperEl.classList.remove('on');
      whisperUntil = 0;
    }
    depthNum.textContent = fmtMetres(cam);
    placeVista();
    const bd = backdropDepth(cam);
    env.backdrop(bd);

    // the ink
    if (!ctx) return;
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
    drawRecord(frameData);
    drawEvents(frameData);
    considerWhispers(vis);
  }

  const VISTA_AT = 1000;
  function placeVista() {
    const near = Math.abs(cam - VISTA_AT);
    if (near > 420) {
      if (vista.style.opacity !== '0') vista.style.opacity = '0';
      return;
    }
    const iw = Math.min(W * 1.1, H * 0.75);
    const ih = iw * 1.5;
    const top = H / 2 + (VISTA_AT - cam) * pxPerM * 0.35 - ih * 0.72;
    vista.style.width = `${iw}px`;
    vista.style.transform = `translate(${(W - iw) / 2}px, ${top}px)`;
    vista.style.opacity = String(Math.min(1, Math.max(0, 1 - near / 420) * 1.4));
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
      if (hostile.kind === 'gulper') {
        ctx.translate(f.w / 2, f.h * (1.25 - show * 0.42));
        ink.gulperMouth(f.U * (0.8 + show * 0.6), t, show);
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
    if (document.hidden) {
      cancelAnimationFrame(raf);
    } else if (running) {
      lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener('visibilitychange', onVisible);

  requestAnimationFrame(() => {
    resize();
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);
  });

  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisible);
    env.tension(0);
    if (mode !== 'surfaced' && deepest > 0) {
      kept = surfaced({ ...kept, swum }, deepest, swum);
      saveFreeDive(kept);
    }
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
  for (const c of CREATURES) {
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
  for (const c of CREATURES) {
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
  const tall = id === 'siphonophore' || id === 'herald' || id === 'alarm';
  const thing: Thing = { key: id, kind: 'creature', creature: id, y: tall ? -w * 0.0 : 0, x: 0, s: id === 'siphonophore' ? 0.25 : id === 'moray' ? 0.55 : id === 'gulper' ? 0.5 : 0.95, layer: 1, seed: 7, flip: false, reach: 0 };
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
