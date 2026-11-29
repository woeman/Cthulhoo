import storyFile from '../content/story.json';
import type { Career } from './career';

// The story: fragments of lore that the deep gives up as a diver earns them, kept
// in the Logbook. The rules here know nothing of what the story says. All of its
// words are in src/content/story.json, so one story can be swapped for another by
// replacing that file (docs/story.md has the format).
//
// A fragment names what unlocks it under "at": a career depth, a length of lantern,
// a count of dives, a count of relics, or several together. Everything is read from
// the deepest and longest a diver has ever been, so a fragment once found is never
// taken back by drifting up or by a lantern going out.

/** How a fragment is set on the page: who is writing it, and with what. */
export const STORY_VOICES = ['log', 'hand', 'wire', 'margin', 'deep'] as const;
export type StoryVoice = (typeof STORY_VOICES)[number];

/** What must be true for a fragment to be found. Every key given must hold. */
export interface StoryGate {
  /** Career depth in metres: the deepest the career has ever been. */
  career?: number;
  /** Days of lantern: the longest it has ever burned. */
  streak?: number;
  /** Daily dives that have counted. */
  dives?: number;
  /** Relics kept in the Reliquary (Forbidden and Unspeakable answers). */
  relics?: number;
}

export interface StoryFragment {
  id: string;
  at: StoryGate;
  title: string;
  /** Where and how it came to hand: "Recovered at the Midnight Line, 1,000 m". */
  found: string;
  voice: StoryVoice;
  /** Paragraphs. A paragraph wholly inside *asterisks* is the deep speaking. */
  text: string[];
  /** The finder's own remark under the page, if any. */
  note: string;
  /** What to say of it while it is still sealed, in place of the worked-out hint. */
  hint: string;
}

export interface Story {
  id: string;
  /** The keepsake's name in the Logbook: "The Recovered Log". */
  title: string;
  /** One line under the title of its sheet. */
  intro: string;
  /** What one fragment is called: "page". */
  unit: { one: string; many: string };
  /** The line shown before anything is found. */
  empty: string;
  /** The line shown once everything is found. */
  complete: string;
  fragments: StoryFragment[];
}

/** What the story reads of a diver. */
export interface StoryFacts {
  career: number;
  streak: number;
  dives: number;
  relics: number;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
const GATES = ['career', 'streak', 'dives', 'relics'] as const;

function buildGate(raw: unknown): StoryGate | null {
  if (!isObj(raw)) return null;
  const gate: StoryGate = {};
  for (const k of GATES) {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) gate[k] = Math.round(v);
  }
  return Object.keys(gate).length ? gate : null;
}

/**
 * A story read defensively: a fragment with no id, no words or no gate is left out
 * rather than shown to everyone, and a repeated id keeps its first.
 */
export function buildStory(raw: unknown): Story {
  const r = isObj(raw) ? raw : {};
  const unit = isObj(r.unit) ? r.unit : {};
  const seen = new Set<string>();
  const fragments: StoryFragment[] = [];
  for (const f of Array.isArray(r.fragments) ? r.fragments : []) {
    if (!isObj(f)) continue;
    const id = str(f.id);
    const at = buildGate(f.at);
    const text = (Array.isArray(f.text) ? f.text : [f.text]).map((p) => str(p)).filter(Boolean);
    if (!id || seen.has(id) || !at || !text.length) continue;
    seen.add(id);
    const voice = STORY_VOICES.includes(f.voice as StoryVoice) ? (f.voice as StoryVoice) : 'log';
    fragments.push({ id, at, title: str(f.title, 'Untitled'), found: str(f.found), voice, text, note: str(f.note), hint: str(f.hint) });
  }
  const one = str(unit.one, 'page');
  return {
    id: str(r.id, 'story'),
    title: str(r.title, 'The Recovered Log'),
    intro: str(r.intro),
    unit: { one, many: str(unit.many, `${one}s`) },
    empty: str(r.empty, 'Nothing has been found yet.'),
    complete: str(r.complete),
    fragments,
  };
}

/** The story the game ships with. */
export const STORY: Story = buildStory(storyFile);

/** What the story needs of a career, and of the relics kept. */
export function storyFacts(career: Pick<Career, 'best' | 'bestStreak' | 'daysPlayed'>, relics: number): StoryFacts {
  return { career: career.best, streak: career.bestStreak, dives: career.daysPlayed, relics };
}

export function gateOpen(at: StoryGate, facts: StoryFacts): boolean {
  return GATES.every((k) => at[k] === undefined || facts[k] >= at[k]);
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-GB');

/** What a sealed fragment waits for, in plain words: "15,000 m of career depth". */
export function gateWords(at: StoryGate): string {
  const parts: string[] = [];
  if (at.career !== undefined) parts.push(`${fmt(at.career)} m of career depth`);
  if (at.streak !== undefined) parts.push(`a lantern lit for ${fmt(at.streak)} ${at.streak === 1 ? 'day' : 'days'}`);
  if (at.dives !== undefined) parts.push(at.dives === 1 ? 'your first dive' : `${fmt(at.dives)} dives`);
  if (at.relics !== undefined) parts.push(at.relics === 1 ? 'your first relic' : `${fmt(at.relics)} relics in the Reliquary`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : (parts[0] ?? '');
}

export interface StoryPage {
  fragment: StoryFragment;
  /** Its place in the whole story, from 1, found or not. */
  folio: number;
  unread: boolean;
}

export interface StoryProgress {
  /** Every fragment found, in the story's own order. */
  found: StoryPage[];
  total: number;
  unread: number;
  /** Found, but the diver has not been told of it yet. */
  fresh: StoryPage[];
  /** The sealed fragment nearest to hand, and what it waits for. */
  next: { folio: number; waits: string } | null;
}

/** How much nearer one gate is than another: the share of the way there, the least of its keys. */
function nearness(at: StoryGate, facts: StoryFacts): number {
  return Math.min(...GATES.filter((k) => at[k] !== undefined).map((k) => Math.min(1, facts[k] / (at[k] as number))));
}

/**
 * Where a diver stands in the story. `read` and `told` are the ids already read and
 * already announced; ids the story no longer holds are simply ignored.
 */
export function storyProgress(story: Story, facts: StoryFacts, read: Iterable<string> = [], told: Iterable<string> = []): StoryProgress {
  const readSet = new Set(read);
  const toldSet = new Set(told);
  const found: StoryPage[] = [];
  let next: { folio: number; waits: string; near: number; metres: number } | null = null;
  story.fragments.forEach((fragment, i) => {
    const folio = i + 1;
    if (gateOpen(fragment.at, facts)) {
      found.push({ fragment, folio, unread: !readSet.has(fragment.id) });
      return;
    }
    // The nearest is the one most nearly earned; of two as near, the earlier in the story,
    // unless both wait for a depth, when it is the shallower.
    const near = nearness(fragment.at, facts);
    const metres = fragment.at.career ?? Infinity;
    if (!next || near > next.near || (near === next.near && metres < next.metres && next.metres !== Infinity)) next = { folio, waits: fragment.hint || gateWords(fragment.at), near, metres };
  });
  const sealed = next as { folio: number; waits: string } | null;
  return {
    found,
    total: story.fragments.length,
    unread: found.filter((p) => p.unread).length,
    fresh: found.filter((p) => p.unread && !toldSet.has(p.fragment.id)),
    next: sealed ? { folio: sealed.folio, waits: sealed.waits } : null,
  };
}

/** The keepsake's line in the Logbook: "5 of 19 pages · 2 unread". */
export function storyNote(story: Story, progress: StoryProgress): string {
  if (!progress.total) return '';
  if (!progress.found.length) return progress.next ? `The first ${story.unit.one} waits for ${progress.next.waits}` : story.empty;
  const count = `${progress.found.length} of ${progress.total} ${story.unit.many}`;
  return progress.unread ? `${count} · ${progress.unread} unread` : count;
}
