// The first time anyone opens Cthulhoo, before the title settles, the opening
// page of Will's comic of The Call of Cthulhu flickers up out of the dark: a few
// panels, a few of Lovecraft's opening words (1928, public domain), gone almost
// before they can be read. Then a line says a page has surfaced, and the page is
// kept in the Drowned Archive to be read properly. Any tap or key ends it early.
// It is shown once; ?prologue shows it again. Automated browsers and ?fresh
// previews skip it, so checks and screenshots find the title as before.

import '../styles/prologue.css';
import { loadFreeDive, loadFlag, saveFlag, saveFreeDive } from '../game/storage';
import { panelSrc } from '../game/comic';
import { h } from '../ui/dom';

export const PROLOGUE_PAGE = 'coc-1-00';

interface Flash {
  src: string;
  /** Seconds it holds. */
  hold: number;
  /** One of the near-black opening panels: lifted so it can be seen. */
  dark?: boolean;
  words?: string;
}

const FLASHES: Flash[] = [
  { src: panelSrc('00-1'), hold: 1.7, dark: true, words: 'The most merciful thing in the world…' },
  { src: panelSrc('04-1'), hold: 0.35 },
  { src: panelSrc('00-2'), hold: 1.6, dark: true, words: '…a placid island of ignorance in the midst of black seas of infinity…' },
  { src: panelSrc('04-2'), hold: 0.4 },
  { src: panelSrc('06-2'), hold: 0.3 },
  { src: panelSrc('00-3'), hold: 1.7, dark: true, words: '…it was not meant that we should voyage far.' },
  { src: panelSrc('07-2'), hold: 0.22 },
];

export function prologueDue(): boolean {
  const q = new URLSearchParams(location.search);
  if (q.has('prologue')) return true;
  if (q.has('fresh') || navigator.webdriver) return false;
  return !loadFlag('sawPrologue');
}

/** Plays the flashes over everything; resolves once the overlay has gone. */
export function playPrologue(opts: { reduced: boolean; sound?: { whisper(vol?: number): void; leviathan(): void } }): Promise<void> {
  saveFlag('sawPrologue');
  const kept = loadFreeDive();
  if (!kept.pages.includes(PROLOGUE_PAGE)) saveFreeDive({ ...kept, pages: [...kept.pages, PROLOGUE_PAGE] });
  // the pictures load while the dark comes up
  for (const f of FLASHES) new Image().src = f.src;

  const img = h('img', { class: 'pl-img', alt: '', 'aria-hidden': 'true', decoding: 'async' }) as HTMLImageElement;
  const words = h('p', { class: 'pl-words' });
  const last = h(
    'div',
    { class: 'pl-last' },
    h('p', { class: 'pl-last__line' }, 'A page has surfaced.'),
    h('p', { class: 'pl-last__sub' }, 'It is waiting for you in the Drowned Archive.'),
  );
  const skip = h('p', { class: 'pl-skip' }, 'Tap to wake');
  const el = h('div', { class: 'prologue', role: 'dialog', 'aria-label': 'A page surfaces from the deep', 'aria-describedby': 'pl-said' }, img, words, last, skip);
  const said = h('p', { class: 'visually-hidden', id: 'pl-said' }, 'The first page of The Call of Cthulhu flickers up out of the dark, and is kept in the Drowned Archive.');
  el.append(said);
  document.body.append(el);

  return new Promise((resolve) => {
    let done = false;
    const timers: number[] = [];
    const later = (s: number, fn: () => void) => timers.push(window.setTimeout(fn, s * 1000));
    const end = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      el.classList.add('gone');
      window.removeEventListener('keydown', end);
      window.setTimeout(() => {
        el.remove();
        resolve();
      }, opts.reduced ? 200 : 1400);
    };
    el.addEventListener('pointerdown', end);
    window.addEventListener('keydown', end);

    let at = 0.6;
    later(0.2, () => el.classList.add('on'));
    FLASHES.forEach((f, i) => {
      later(at, () => {
        img.src = f.src;
        el.dataset.flash = String(i);
        img.classList.remove('lit', 'flicker');
        img.classList.toggle('dark', !!f.dark);
        void img.offsetWidth;
        img.classList.add('lit');
        if (!opts.reduced) img.classList.add('flicker');
        words.textContent = f.words ?? '';
        words.classList.toggle('on', !!f.words);
        if (f.words) opts.sound?.whisper(0.25);
      });
      at += f.hold;
      later(at - 0.08, () => {
        img.classList.remove('lit');
        words.classList.remove('on');
      });
      at += opts.reduced ? 0.3 : 0.18;
    });
    later(at + 0.2, () => {
      last.classList.add('on');
      opts.sound?.leviathan();
    });
    later(at + 3.6, end);
  });
}
