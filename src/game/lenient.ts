import { hashString } from './daily';
import { keyVariants, keysOf } from './matcher';
import type { AnswerDef, LenientGroup, Leniency } from './types';

export type { Leniency } from './types';

// Remarks for a borderline answer the deep takes anyway: "Moby Dick" for a sperm
// whale, "Salt" for a rock. The bank marks such spellings on the answer itself
// ("lenient": true, or groups of spellings, each with an optional line of its
// own); the matcher says which spelling was meant; and the answer still counts in
// full. The remark makes plain, with as much sarcasm as the deep can muster, that
// it is being generous. Each general line shows the spelling where {said} stands.
// data/theme.json can give its own under "lenient": { "lines": [...] }.

export const LENIENT_LINES: string[] = [
  'The deep squints at {said}, sighs like a tide going out, and writes it down anyway.',
  '{said}? The deep is feeling generous today. Do not get used to it.',
  'Technically, {said} counts. The deep hates the word technically.',
  '{said} scrapes through. The scraping was heard at seven thousand metres.',
  'The deep has heard better answers than {said}. To its own surprise, it has accepted this one.',
  'Somewhere on land a pedant is weeping. The deep takes {said} all the same.',
  'The deep was asked to be lenient. This is the deep being lenient: {said} counts.',
  'A stretch, and the deep knows it. You may keep {said}.',
  'The deep looked the other way just long enough for {said} to swim past.',
  '{said}, you say. Fine, says the deep, in the tone of one who does not mean it.',
  'Mercy is rare down here. Savour it: {said} goes through.',
  'The deep could quibble over {said}. It has eternity, and still cannot be bothered.',
  'Ruled in, on appeal, by a deep too tired to argue: {said}.',
  'The standards of the abyss have slipped. {said} swims through the gap.',
  'Charity, from the deep. Frame it. {said} counts.',
  '{said} counts today. Ask again when the deep is in a worse mood.',
  'The deep raises an eyebrow it does not have, and lets {said} pass.',
  'Near enough, mutters the deep, and enters {said} in very small letters.',
  'The deep would like it noted how patient it is being. {said} is allowed.',
  'Generous? The deep prefers “worn down”. {said} stands.',
  '{said}: accepted, with a sigh that will be felt as a tremor on three coasts.',
  'The drowned judges conferred for some time. Then they shrugged: {said} is in.',
  'The deep pretends not to notice how thin that is. {said}, then.',
  'A kinder abyss you will not find. {said} counts in full, and knows what it did.',
  'By the loosest reading of the question, and the deep reads loosely today: {said}.',
  'The deep lets {said} through, and expects no thanks. It would get none anyway.',
];

const SLOT = '{said}';

/**
 * The longest line of its own a spelling may bring (the bank writes 160 at most),
 * and the most groups and spellings an answer may mark. The relay cleans a
 * host's questions with these too, so they sit as far above the bank as its own
 * limits on spellings do: a spelling cut from a group would only lose its remark.
 */
export const LENIENT_LINE_MAX = 200;
const GROUPS_MAX = 50;
const SAID_MAX = 2000;
const SPELLING_MAX = 200;

const lineOf = (v: unknown): string | undefined => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  return s && s.length <= LENIENT_LINE_MAX ? s : undefined;
};

/**
 * An answer's `lenient` as the game keeps it: its groups in order, or nothing.
 * `true` is one group that covers every spelling. A group that names its
 * spellings and names none that can be read is dropped, so a slip in the bank
 * never flags a whole answer by accident.
 */
export function cleanLenient(raw: unknown): LenientGroup[] | undefined {
  if (raw === true) return [{}];
  if (!Array.isArray(raw)) return undefined;
  const out: LenientGroup[] = [];
  for (const g of raw.slice(0, GROUPS_MAX)) {
    if (!g || typeof g !== 'object' || Array.isArray(g)) continue;
    const r = g as Record<string, unknown>;
    const line = lineOf(r.line);
    if (r.said === undefined) {
      out.push(line ? { line } : {});
      continue;
    }
    const said = (typeof r.said === 'string' ? [r.said] : Array.isArray(r.said) ? r.said : [])
      .filter((s): s is string => typeof s === 'string' && !!s.trim() && s.length <= SPELLING_MAX)
      .slice(0, SAID_MAX);
    if (said.length) out.push(line ? { said, line } : { said });
  }
  return out.length ? out : undefined;
}

/**
 * Whether the spelling an answer was taken by is one the bank marks as a
 * stretch. `via` is the matcher's word for which spelling was meant. A marked
 * spelling also covers the answer's other spellings that read as the same words
 * by an exact match (a plural, "St" for "Saint", a numeral): the first group
 * that fits is the one.
 */
export function lenientFor(answer: Pick<AnswerDef, 'lenient'>, via: string): Leniency | null {
  const groups = cleanLenient(answer.lenient);
  if (!groups || !String(via ?? '').trim()) return null;
  let reads: Set<string> | null = null;
  for (const g of groups) {
    if (g.said) {
      reads ??= new Set(keysOf(via).flatMap(keyVariants));
      const keys = reads;
      if (!g.said.some((s) => keysOf(s).some((k) => keys.has(k)))) continue;
    }
    return g.line ? { said: via, line: g.line } : { said: via };
  }
  return null;
}

/** The general lines to draw from: the theme's own when it gives any, the game's otherwise. */
export function usableLenient(lines: unknown): string[] {
  const ok = Array.isArray(lines) ? lines.map(lineOf).filter((l): l is string => !!l) : [];
  return ok.length ? ok : LENIENT_LINES;
}

export interface LenientRemark {
  /** The words before and after the spelling that was taken. A line that never shows it is all `before`. */
  before: string;
  said: string;
  after: string;
  /** The whole remark, for screen readers. */
  text: string;
}

/**
 * The remark for a borderline answer, split around the spelling so it can be
 * set apart. The spelling's own line when it has one, else a general line: the
 * same keys (a question's id) and spelling always give the same one.
 */
export function lenientRemark(lines: string[], leniency: Leniency, ...keys: Array<string | number>): LenientRemark {
  const pool = usableLenient(lines);
  const said = leniency.said;
  const line = lineOf(leniency.line) ?? pool[hashString([...keys, said].join('|').toLowerCase()) % pool.length];
  const at = line.indexOf(SLOT);
  if (at < 0) return { before: line, said: '', after: '', text: line };
  const before = line.slice(0, at);
  let after = line.slice(at + SLOT.length).split(SLOT).join(said);
  // "Ruled in: Washington, D.C." needs no second full stop, nor "Oklahoma!" one at all.
  if (/[.!?…]$/.test(said) && after.startsWith('.')) after = after.slice(1);
  return { before, said, after, text: `${before}${said}${after}` };
}
