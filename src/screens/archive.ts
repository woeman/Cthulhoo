// The Drowned Archive: a shelf of waterlogged books at the bottom of the game.
// One book can still be opened, The Call of Cthulhu (H. P. Lovecraft, 1928,
// public domain), and its chapters will arrive as illustrated pages found in the
// Free Dive. Until a page surfaces each chapter is a stained, sealed leaf with a
// single faint line of the story on it. The others on the shelf have dissolved
// past reading: only fragments of their titles are left.
//
// The comic panels come later, from a separate project. This file only knows
// the shelf, the chapters and which pages have been found.

import '../styles/freedive.css';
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
    const has = found.has(ch.id);
    list.append(
      h(
        'li',
        { class: `archive-leaf${has ? ' found' : ' sealed'}` },
        h('p', { class: 'archive-leaf__num' }, `Chapter ${ch.numeral}`),
        h('p', { class: 'archive-leaf__title' }, ch.title),
        h('p', { class: 'archive-leaf__stain', 'aria-label': `A line shows through the stain: ${ch.line}` }, ch.line),
        h('p', { class: 'archive-leaf__state' }, has ? 'Surfaced' : 'Sealed'),
      ),
    );
  }
  book.append(list);
  if (!found.size) book.append(h('p', { class: 'archive-sealed' }, SEALED_LINE));
  out.push(book);
  out.push(h('p', { class: 'flavor archive-how' }, 'Pages drift up from far below, in the order they were written. Dive deep enough and one may find you. Very rarely, an answer no one else gave will shake one loose.'));
  return out;
}
