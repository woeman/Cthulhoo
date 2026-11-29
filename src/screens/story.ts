// The story's pages, as the Logbook keeps them: every fragment found so far, each on
// a slip of surface paper whatever the depth, and a line about the nearest one still
// sealed. Nothing here knows what the story says: the words come from
// src/content/story.json through src/game/story.ts.

import '../styles/story.css';
import type { Story, StoryFragment, StoryPage, StoryProgress } from '../game/story';
import { telegramLine } from '../ui/career';
import { h } from '../ui/dom';

export { STORY, storyFacts, storyNote, storyProgress } from '../game/story';

export interface StoryOpts {
  /** Told each time a page is opened, so it can be kept as read. */
  onRead: (id: string) => void;
  /** The page to open; otherwise the first unread, or the last found. */
  open?: string;
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const count = (n: number, unit: Story['unit']) => `${n} ${n === 1 ? unit.one : unit.many}`;

/** A ruled line left blank on the page. */
const RULED = '___';
const isDeep = (p: string) => p.length > 2 && p.startsWith('*') && p.endsWith('*');
const isInscription = (p: string) => /[A-Z]/.test(p) && p === p.toUpperCase();

function paragraph(p: string, f: StoryFragment): HTMLElement {
  if (p === RULED) return h('p', { class: 'story-page__ruled', role: 'img', 'aria-label': 'A ruled line, left blank' });
  if (isDeep(p)) return h('p', { class: 'story-page__deep' }, p.slice(1, -1));
  if (f.voice === 'wire') return h('p', { html: telegramLine(p) });
  if (isInscription(p)) return h('p', { class: 'story-page__inscription' }, p);
  return h('p', {}, p);
}

/** One fragment set on its paper. */
export function storyPageEl(f: StoryFragment): HTMLElement {
  return h(
    'article',
    { class: 'story-page', 'data-voice': f.voice },
    f.found ? h('p', { class: 'story-page__found' }, f.found) : null,
    h('div', { class: 'story-page__text' }, ...f.text.map((p) => paragraph(p, f))),
  );
}

/** The body of the story's sheet: what it is, how much is found, each page, and what waits. */
export function storyBody(story: Story, progress: StoryProgress, opts: StoryOpts): HTMLElement[] {
  const { found, total, next } = progress;
  const out: HTMLElement[] = [];
  if (story.intro) out.push(h('p', { class: 'flavor story-intro' }, story.intro));
  if (!found.length) {
    out.push(h('p', { class: 'story-empty' }, story.empty));
    if (next) out.push(h('p', { class: 'story-next' }, `The first ${story.unit.one} waits for ${next.waits}.`));
    return out;
  }
  const tally = h('p', { class: 'story-tally' }, h('span', {}, h('b', {}, String(found.length)), ` of ${total} ${story.unit.many} recovered`));
  out.push(tally);

  const opened = found.find((p) => p.fragment.id === opts.open) ?? found.find((p) => p.unread) ?? found[found.length - 1];
  const list = h('ol', { class: 'story-pages', 'aria-label': `${cap(story.unit.many)} recovered, in order` });
  for (const page of found) list.append(h('li', {}, leaf(story, page, page === opened, opts)));
  out.push(list);

  const sealed = total - found.length;
  if (sealed > 0 && next) {
    out.push(
      h(
        'p',
        { class: 'story-next' },
        h('span', { class: 'story-next__k' }, sealed === 1 ? `One ${story.unit.one} still lies below.` : `${cap(count(sealed, story.unit))} still lie below.`),
        ` The nearest waits for ${next.waits}.`,
      ),
    );
  } else if (story.complete) out.push(h('p', { class: 'story-next' }, story.complete));
  return out;
}

function leaf(story: Story, page: StoryPage, open: boolean, opts: StoryOpts): HTMLElement {
  const f = page.fragment;
  const mark = page.unread ? h('span', { class: 'story-leaf__new' }, 'unread') : null;
  const tab = h(
    'summary',
    { class: 'story-leaf__tab' },
    h('span', { class: 'story-leaf__folio' }, `${cap(story.unit.one)} ${page.folio}`),
    h('span', { class: 'story-leaf__title' }, f.title),
    mark,
  );
  const el = h('details', { class: 'story-leaf', 'data-id': f.id, 'data-unread': page.unread }, tab, storyPageEl(f), f.note ? h('p', { class: 'story-leaf__note' }, f.note) : null);
  const read = () => {
    if (!el.open) return;
    opts.onRead(f.id);
    // Its mark goes with the reading.
    el.removeAttribute('data-unread');
  };
  el.addEventListener('toggle', read);
  if (open) {
    el.open = true;
    read();
  }
  return el;
}

/** On the results: what today's dive brought to hand, and a way to read it. */
export function storyNotice(story: Story, fresh: StoryPage[], onOpen: (id: string) => void): HTMLElement | null {
  if (!fresh.length) return null;
  const first = fresh[0];
  const many = fresh.length > 1;
  return h(
    'section',
    { class: 'plate story-notice', 'aria-label': story.title },
    h('p', { class: 'kicker' }, story.title),
    h('p', { class: 'story-notice__k' }, many ? `${cap(count(fresh.length, story.unit))} are recovered` : `A ${story.unit.one} is recovered`),
    h('p', { class: 'story-notice__title' }, fresh.length > 3 ? `${first.fragment.title}, and ${fresh.length - 1} more` : fresh.map((p) => p.fragment.title).join(' · ')),
    !many && first.fragment.found ? h('p', { class: 'story-notice__found' }, first.fragment.found) : null,
    h('button', { class: 'btn', type: 'button', onclick: () => onOpen(first.fragment.id) }, many ? 'Read them' : 'Read it'),
  );
}
