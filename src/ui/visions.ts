// Visions: now and then, as you tap or press a key, a panel of Chapter II of Will's
// comic flashes up over the game for a moment and is gone. Rare and brief on purpose:
// one soft pulse, never a strobe, never over the classroom's big screen, never in the
// way of a tap (the overlay takes no input). With reduced motion it is a slow, faint
// fade instead of a flash. Settings has a switch to turn them off.
//
// The first visit after they arrived gets one early (within its first dozen taps), so
// a returning player notices; after that they are a chance of about one tap in 45,
// at least two and a half minutes apart, and at most four a visit.
// ?visions=often shows one every few taps (for a preview); automated browsers get
// none unless the address asks.

import '../styles/visions.css';
import { loadFlag, saveFlag } from '../game/storage';
import { panelSrc } from '../game/comic';
import { h } from './dom';

export interface Vision {
  id: string;
  /** A near-black panel: lifted so it can be seen in a glimpse. */
  dark?: boolean;
}

/** The panels that flash: no faces held long, no idol close-ups (the comic pages keep those). */
export const VISIONS: Vision[] = [
  { id: '10-3' },
  { id: '12-2', dark: true },
  { id: '13-2', dark: true },
  { id: '13-3', dark: true },
  { id: '14-1' },
  { id: '14-3', dark: true },
  { id: '15-3' },
  { id: '17-2' },
];

export const FIRST_FLAG = 'sawVisionII';

export interface VisionState {
  /** ms the visit began. */
  start: number;
  /** ms of the last vision, 0 before any. */
  last: number;
  shown: number;
  taps: number;
  /** The first visit since the visions arrived: one comes early. */
  first: boolean;
  often: boolean;
}

export const RULES = { settle: 8000, gap: 150_000, chance: 1 / 45, most: 4, firstBy: 12, oftenGap: 4000, oftenChance: 1 / 3 };

/** Whether this tap brings a vision. Pure, so the rules can be tested. */
export function visionDue(s: VisionState, now: number, roll: number): boolean {
  if (s.often) return now - s.last >= RULES.oftenGap && roll < RULES.oftenChance;
  if (now - s.start < RULES.settle || s.shown >= RULES.most) return false;
  if (s.last && now - s.last < RULES.gap) return false;
  if (s.first && !s.shown) return s.taps >= RULES.firstBy || roll < 1 / 4;
  return roll < RULES.chance;
}

export interface VisionsOpts {
  /** Read each time: whether visions are switched on. */
  enabled: () => boolean;
  reduced: () => boolean;
  /** Somewhere they must not appear right now (the classroom, the opening pages). */
  quiet: () => boolean;
  sound?: { whisper(vol?: number): void };
}

export function installVisions(opts: VisionsOpts): void {
  const q = new URLSearchParams(location.search);
  const ask = q.get('visions');
  if (ask === 'off' || (navigator.webdriver && ask === null)) return;
  const s: VisionState = { start: Date.now(), last: 0, shown: 0, taps: 0, first: !loadFlag(FIRST_FLAG), often: ask === 'often' };

  const img = h('img', { class: 'vision__img', alt: '', decoding: 'async' }) as HTMLImageElement;
  const el = h('div', { class: 'vision', 'aria-hidden': 'true' }, img);
  document.body.append(el);
  let next = pick(-1);
  let ready = false;
  const load = () => {
    ready = false;
    img.onload = () => (ready = true);
    img.src = panelSrc(VISIONS[next].id);
  };
  // the first picture loads once the game has settled, so a flash never waits on the network
  window.setTimeout(load, 3000);

  const onTap = (e: Event) => {
    if (e instanceof KeyboardEvent && (e.repeat || isTyping(e.target))) return;
    if (!opts.enabled() || opts.quiet() || document.hidden) return;
    s.taps++;
    const now = Date.now();
    if (!ready || !visionDue(s, now, Math.random())) return;
    s.last = now;
    s.shown++;
    if (s.first) saveFlag(FIRST_FLAG);
    flash(el, VISIONS[next], opts.reduced(), () => {
      next = pick(next);
      load();
    });
    if (!opts.reduced()) opts.sound?.whisper(0.18);
  };
  document.addEventListener('pointerdown', onTap, { capture: true, passive: true });
  document.addEventListener('keydown', onTap, { capture: true, passive: true });
}

function pick(not: number): number {
  let i = Math.floor(Math.random() * VISIONS.length);
  if (i === not) i = (i + 1) % VISIONS.length;
  return i;
}

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

function flash(el: HTMLElement, v: Vision, reduced: boolean, done: () => void) {
  el.classList.toggle('dark', !!v.dark);
  el.classList.toggle('soft', reduced);
  // a slight drift, a different corner each time
  el.style.setProperty('--vx', `${Math.round(Math.random() * 6 - 3)}%`);
  el.style.setProperty('--vy', `${Math.round(Math.random() * 6 - 3)}%`);
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  window.setTimeout(
    () => {
      el.classList.remove('on');
      done();
    },
    reduced ? 2600 : 1050,
  );
}
