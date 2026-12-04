// The Drowned Archive: a shelf of waterlogged books at the bottom of the game.
// One book can still be opened, The Call of Cthulhu (H. P. Lovecraft, 1928,
// public domain), and its chapters will arrive as illustrated pages found in the
// Free Dive. Until a page surfaces each chapter is a stained, sealed leaf with a
// single faint line of the story on it. The others on the shelf have dissolved
// past reading: only fragments of their titles are left.
//
// The comic's panels and words are in src/game/comic.ts (Chapters I and II so far).
// This file only knows the shelf, the chapters and which pages have been found.

import '../styles/freedive.css';
import { CH1_LETTERS, CH1_PAGES, CH2_LETTERS, CH2_PAGES, panelSrc, type ComicPage, type Letter } from '../game/comic';
import { loadFreeDive } from '../game/storage';
import { h } from '../ui/dom';

export interface ArchiveChapter {
  id: string;
  numeral: string;
  title: string;
  /** One faint line of Lovecraft's own prose, visible through the stain. */
  line: string;
  /** Pages the chapter will hold once its panels are drawn. Zero until then. */
  pages: number;
}

export const ARCHIVE_BOOK = {
  title: 'The Call of Cthulhu',
  by: 'H. P. Lovecraft, 1928',
  chapters: [
    {
      id: 'coc-1',
      numeral: 'I',
      title: 'The Horror in Clay',
      line: 'We live on a placid island of ignorance in the midst of black seas of infinity, and it was not meant that we should voyage far.',
      pages: 0,
    },
    {
      id: 'coc-2',
      numeral: 'II',
      title: 'The Tale of Inspector Legrasse',
      line: 'In his house at R’lyeh dead Cthulhu waits dreaming.',
      pages: 0,
    },
    {
      id: 'coc-3',
      numeral: 'III',
      title: 'The Madness from the Sea',
      line: 'What has risen may sink, and what has sunk may rise.',
      pages: 0,
    },
  ] as ArchiveChapter[],
};

/** The rest of the shelf: titles the water has mostly taken. */
const DISSOLVED = ['T·e Sh·d··', 'D·g··', 'Th· Wh·sp·r··', '·t th· M····ains', 'Th· Ou·si·er', 'Th· N·m·l·ss C·t·', 'Th· C·l··r ·ut ·f'];

export const SEALED_LINE = 'These pages have not yet surfaced. Something below is still writing them.';

/** Whether anything at all has been found (the menu's sigil glows once it has). */
export const archiveLit = (): boolean => loadFreeDive().pages.length > 0;

export function archiveBody(): HTMLElement[] {
  const found = new Set(loadFreeDive().pages);
  const out: HTMLElement[] = [];
  // Will's drifting papers, from his comic, seen through deep water
  out.push(h('div', { class: 'archive-well', 'aria-hidden': 'true' }, h('img', { class: 'archive-papers', src: 'freedive/archive-papers.webp', alt: '' })));
  out.push(
    h(
      'p',
      { class: 'flavor archive-intro' },
      'A library that sank with its readers still inside. The shelves have swollen shut; the spines have forgotten their names. One book is still dry enough to open.',
    ),
  );
  const shelf = h('ul', { class: 'archive-shelf', 'aria-label': 'The shelf' });
  const spine = (title: string, legible: boolean, i: number) =>
    h(
      'li',
      { class: `archive-spine${legible ? ' legible' : ''}`, style: `--lean:${((i * 37) % 9) - 4}deg;--tall:${82 + ((i * 53) % 18)}%` },
      h('span', { class: 'archive-spine__title' }, title),
    );
  DISSOLVED.slice(0, 3).forEach((t, i) => shelf.append(spine(t, false, i)));
  shelf.append(spine(ARCHIVE_BOOK.title, true, 3));
  DISSOLVED.slice(3).forEach((t, i) => shelf.append(spine(t, false, i + 4)));
  out.push(shelf);
  out.push(h('p', { class: 'archive-shelf__note' }, 'The others have gone soft past reading. The water has the rest of their titles.'));

  const book = h(
    'article',
    { class: 'archive-book' },
    h('h3', { class: 'archive-book__title' }, ARCHIVE_BOOK.title),
    h('p', { class: 'archive-book__by' }, ARCHIVE_BOOK.by),
  );
  const list = h('ol', { class: 'archive-chapters' });
  for (const ch of ARCHIVE_BOOK.chapters) {
    const pages = ch.id === 'coc-1' ? CH1_PAGES : ch.id === 'coc-2' ? CH2_PAGES : [];
    const got = pages.filter((p) => found.has(p.id));
    const has = found.has(ch.id) || got.length > 0;
    list.append(
      h(
        'li',
        { class: `archive-leaf${has ? ' found' : ' sealed'}` },
        h('p', { class: 'archive-leaf__num' }, `Chapter ${ch.numeral}`),
        h('p', { class: 'archive-leaf__title' }, ch.title),
        has ? null : h('p', { class: 'archive-leaf__stain', 'aria-label': `A line shows through the stain: ${ch.line}` }, ch.line),
        h('p', { class: 'archive-leaf__state' }, has ? `${got.length} of ${pages.length} pages surfaced` : 'Sealed'),
        has ? chapterReader(pages, found) : null,
      ),
    );
  }
  book.append(list);
  if (![...found].some((id) => id.startsWith('coc-'))) book.append(h('p', { class: 'archive-sealed' }, SEALED_LINE));
  out.push(book);
  out.push(h('p', { class: 'flavor archive-how' }, 'Pages drift up from far below, in the order they were written. Dive deep enough and one may find you. Very rarely, an answer no one else gave will shake one loose.'));
  return out;
}

/** The surfaced pages of a chapter, a column of lettered panels; the rest wait below. */
function chapterReader(pages: ComicPage[], found: Set<string>): HTMLElement {
  const body = h('div', { class: 'comic' });
  const got = pages.filter((p) => found.has(p.id));
  for (const pg of pages) {
    if (!found.has(pg.id)) {
      body.append(h('p', { class: 'comic-below' }, `Page ${String(pg.n).padStart(2, '0')} is still below. A Free Dive to ${pg.at.toLocaleString('en-GB')} m may bring it up.`));
      continue;
    }
    body.append(h('p', { class: 'comic-page__num', id: `pg-${pg.id}`, tabindex: '-1' }, `Page ${String(pg.n).padStart(2, '0')}`));
    for (const pn of pg.panels) {
      const fig = h(
        'figure',
        { class: `comic-panel${pn.silent ? ' silent' : ''}`, style: `aspect-ratio:${pn.w}/${pn.h}` },
        h('img', { src: panelSrc(pn.id), width: String(pn.w), height: String(pn.h), alt: '', loading: 'lazy', decoding: 'async' }),
      );
      const words = [...CH1_LETTERS, ...CH2_LETTERS].filter((l) => l.p === pn.id);
      for (const l of words) fig.append(letter(l));
      if (words.some((l) => typeof l.y === 'number' && l.y < 0)) fig.classList.add('lifted');
      if (words.some((l) => l.y === 'gap' || (typeof l.y === 'number' && l.y > 95))) fig.classList.add('gapped');
      body.append(fig);
    }
    // Scroll on, or tap to the page before or after
    const i = got.indexOf(pg);
    body.append(pageTurn(got[i - 1], got[i + 1]));
  }
  return h('details', { class: 'comic-reader', open: '' }, h('summary', {}, 'Read the surfaced pages'), body);
}

function pageTurn(prev: ComicPage | undefined, next: ComicPage | undefined): HTMLElement {
  const go = (p: ComicPage) => () => {
    const el = document.getElementById(`pg-${p.id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: document.documentElement.classList.contains('reduced-motion') ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  };
  const num = (p: ComicPage) => String(p.n).padStart(2, '0');
  return h(
    'nav',
    { class: 'page-turn', 'aria-label': 'Turn the page' },
    prev ? h('button', { class: 'btn ghost page-turn__prev', type: 'button', onclick: go(prev) }, `‹ Page ${num(prev)}`) : h('span'),
    next ? h('button', { class: 'btn ghost page-turn__next', type: 'button', onclick: go(next) }, `Page ${num(next)} ›`) : h('span'),
  );
}

function letter(l: Letter): HTMLElement {
  const w = ((l.w ?? 300) / 720) * 100;
  if (l.k === 'big') {
    const at = l.bw ? `left:${l.x ?? 0}%;right:auto;width:${l.bw}%;` : '';
    const size = l.f ? `font-size:${(100 / l.f).toFixed(2)}cqw;` : '';
    const el = h('p', { class: `comic-big${l.ink ? ' ink' : ''}`, style: `${at}${size}top:${l.y}%`, 'aria-label': l.s });
    for (const [i, ln] of (l.lines ?? [l.s]).entries()) {
      if (i) el.append(h('br'));
      el.append(ln);
    }
    return el;
  }
  if (l.k === 'cap') return h('p', { class: `comic-cap${l.v ? ` ${l.v}` : ''}`, style: `left:${Math.min(l.x ?? 0, 100 - w)}%;top:${l.y}%;width:${w}%` }, l.s);
  const top = l.y === 'gap' ? 'calc(100% + 1.6em)' : `${l.y}%`;
  // a long speech in a narrow balloon is widened so a phone's larger type still fits
  const bw = Math.min(60, Math.max(w * 1.1, l.s.length * 0.5));
  const left = Math.max(bw / 2 + 1, Math.min(l.x ?? 50, 99 - bw / 2));
  return h('p', { class: `comic-say${l.jag ? ' jag' : ''}`, style: `left:${left}%;top:${top};width:${bw}%` }, l.s);
}
