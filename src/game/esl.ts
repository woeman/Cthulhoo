// ESL help: an opt-in setting for students learning English. It is off unless a
// player turns it on (in Settings, or on the class join form), and it changes only
// that player's own screen. With it on:
// - a word bank under each question shows a few English answers, with Chinese or
//   Japanese beside them;
// - gentle spelling: a spelling that is close enough to one answer, and to nothing
//   else, counts in full, and the right spelling is shown in plain words;
// - after each question, the words others gave are listed with their translations
//   and can be heard;
// - the player's own word list keeps the words they missed or misspelt, for revision.
// The translations are written ahead of time (src/content/esl-words.json, and the
// class mode's own src/content/local-names.json): nothing is sent to a translation
// service. Speaking and listening use the browser's own voices (src/ui/speech.ts).

import localRaw from '../content/local-names.json';
import { keyOf, matchAnswer, osaDistance } from './matcher';
import { loadKept, saveKept } from './storage';
import type { AnswerDef, PromptDef } from './types';

// ------------------------------------------------------------------ the setting

export type EslLang = 'en' | 'zh' | 'ja';
export interface EslSettings {
  on: boolean;
  /** The language shown beside the English words; 'en' shows English only. */
  lang: EslLang;
}

export const ESL_LANGS: Array<{ id: EslLang; name: string; html: string }> = [
  { id: 'zh', name: '简体中文', html: 'zh-Hans' },
  { id: 'ja', name: '日本語', html: 'ja' },
  { id: 'en', name: 'English only', html: 'en' },
];

const isLang = (v: unknown): v is EslLang => v === 'en' || v === 'zh' || v === 'ja';
let settings: EslSettings | null = null;

export function eslSettings(): EslSettings {
  if (!settings) {
    const raw = loadKept('esl');
    const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    settings = { on: o.on === true, lang: isLang(o.lang) ? o.lang : 'zh' };
  }
  return settings;
}

export const eslOn = (): boolean => eslSettings().on;

export function setEsl(change: Partial<EslSettings>): EslSettings {
  const next = { ...eslSettings(), ...change };
  if (!isLang(next.lang)) next.lang = 'zh';
  settings = next;
  saveKept('esl', next);
  return next;
}

/** For tests: forget what was read, so the next read comes from storage again. */
export function resetEslForTests(): void {
  settings = null;
  words = null;
}

export const eslHtmlLang = (lang: EslLang = eslSettings().lang): string => ESL_LANGS.find((l) => l.id === lang)?.html ?? 'en';

// ------------------------------------------------------------------ translations

type Pair = [zh: string, ja: string];
const glossary = new Map<string, Pair>();
let glossaryLoad: Promise<void> | null = null;

/** Add translations by English word (tests and the loader). */
export function addGlossary(words: Record<string, unknown>): void {
  for (const [en, v] of Object.entries(words)) {
    if (!Array.isArray(v) || typeof v[0] !== 'string' || typeof v[1] !== 'string') continue;
    const k = keyOf(en);
    if (k && !glossary.has(k)) glossary.set(k, [v[0], v[1]]);
  }
}

/** The class mode's local names, read as Chinese first and the Japanese among the rest. */
function localPairs(): void {
  const sets = (localRaw as { sets: Record<string, { names: Record<string, string[]> }> }).sets;
  const kana = /[ぁ-ゖァ-ヺ]/;
  const katakana = /[ァ-ヺ]/;
  for (const s of Object.values(sets)) {
    for (const [en, names] of Object.entries(s.names)) {
      if (!names.length) continue;
      const k = keyOf(en);
      if (!k || glossary.has(k)) continue;
      const zh = names[0];
      let ja = names.find((n) => katakana.test(n));
      if (!ja) {
        const i = names.findIndex((n, j) => j > 0 && kana.test(n));
        ja = i > 0 ? names[i - 1] : names[names.length - 1];
      }
      glossary.set(k, [zh, ja]);
    }
  }
}

/** Fetch the word list once (a chunk of its own, so the game's first load stays small). Never rejects. */
export function loadGlossary(): Promise<void> {
  if (!glossaryLoad) {
    glossaryLoad = import('../content/esl-words.json')
      .then((m) => {
        const file = (m.default ?? m) as { words?: Record<string, unknown> };
        addGlossary(file.words ?? {});
      })
      .catch(() => {
        glossaryLoad = null; // try again next time
      })
      .then(() => localPairs());
  }
  return glossaryLoad;
}

/** An English answer in the player's language, if a translation is known. */
export function translateWord(en: string, lang: EslLang = eslSettings().lang): string | null {
  if (lang === 'en') return null;
  const k = keyOf(en);
  const hit = glossary.get(k) ?? glossary.get(k.replace(/s$/, ''));
  return hit ? hit[lang === 'zh' ? 0 : 1] : null;
}

// ------------------------------------------------------------------ the word bank

export interface BankWord {
  en: string;
  tr: string | null;
}

/** A small, steady-for-the-day hash. */
function hashOf(s: string): number {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
}

/**
 * A few common answers to a question, as English words with their translations:
 * tier 1 first, then tier 2, the translated ones before the rest. Chosen the same
 * way for everyone on a given seed, so the bank is not a lucky dip.
 */
export function wordBank(prompt: PromptDef, n = 5, seed = '', lang: EslLang = eslSettings().lang): BankWord[] {
  if (prompt.exact) return [];
  const pool = prompt.answers.filter((a) => a.tier <= 2 && !a.openSecret && /[a-z]/i.test(a.answer));
  const ranked = pool
    .map((a) => ({ a, tr: translateWord(a.answer, lang), h: hashOf(`${seed}|${prompt.id}|${a.answer}`) }))
    .sort((x, y) => x.a.tier - y.a.tier || Number(!!y.tr) - Number(!!x.tr) || x.h - y.h);
  const out: BankWord[] = [];
  const seen = new Set<string>();
  for (const r of ranked) {
    const k = keyOf(r.a.answer);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ en: r.a.answer, tr: lang === 'en' ? null : r.tr });
    if (out.length >= n) break;
  }
  return out;
}

// ------------------------------------------------------------------ gentle spelling

/** How far a gentle reading may stray: one more letter than the game's own forgiveness from 6 letters up. */
export function gentleAllowance(len: number): number {
  if (len <= 3) return 0;
  if (len <= 5) return 1;
  if (len <= 8) return 2;
  if (len <= 12) return 3;
  return 4;
}

/**
 * The letters as they sound, for the slips English learners make most: doubled
 * letters, silent e, c/k/q, ph/f, th, l and r, b and v, and any vowel for any vowel.
 */
export function soundKey(key: string): string {
  let s = key
    .replace(/ph/g, 'f')
    .replace(/pb/g, 'b')
    .replace(/gh/g, 'g')
    .replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/[cq]/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 's')
    .replace(/th/g, 't')
    .replace(/sh/g, 's')
    .replace(/r/g, 'l')
    .replace(/v/g, 'b')
    .replace(/w/g, 'u')
    .replace(/y/g, 'i');
  s = s.replace(/[aeiou]+/g, 'a');
  s = s.replace(/(.)\1+/g, '$1');
  // A final silent e, or a vowel added at the end ("Applee", "Bananaa"), changes nothing.
  if (s.length > 3) s = s.replace(/a$/, '');
  return s;
}

const digitsOf = (k: string) => k.replace(/[^0-9]/g, '');
const spellings = (a: { answer: string; aliases?: string[] }) => [a.answer, ...(a.aliases ?? [])];

interface Near {
  d: number;
  /** The sound keys met. */
  sound: boolean;
}

function nearness(input: string, form: string): Near | null {
  const a = keyOf(input);
  const b = keyOf(form);
  if (!a || !b || /[^a-z0-9]/.test(b) || digitsOf(a) !== digitsOf(b)) return null;
  const len = Math.min(a.length, b.length);
  if (len < 4) return null;
  const limit = gentleAllowance(len);
  // the cap sits past limit + 2, so the sound-alike rule below can tell "a little further" from "far"
  const d = osaDistance(a, b, limit + 3);
  const sa = soundKey(a);
  const sb = soundKey(b);
  if (d <= limit) {
    // At the very edge of the allowance, a word that sounds nothing alike is another
    // word ("Pliers" is not "Gliders", "Tagine" is not "Marine"). Measured on the bank
    // (Dec 2026): this turned away wrong words and no learner's misspelling.
    if (d === limit && limit >= 2 && osaDistance(sa, sb, 3) >= 3) return null;
    return { d, sound: false };
  }
  if (sa.length >= 3 && sb.length >= 3 && sa[0] === sb[0]) {
    const sd = osaDistance(sa, sb, 1);
    // Sounding alike, and not too far apart in letters either: the same sounds may be
    // two letters further off, one sound out only one letter further (two in a long word).
    if (sd === 0 && d <= limit + 2) return { d: d + 0.5, sound: true };
    const shortest = Math.min(sa.length, sb.length);
    if (sd === 1 && shortest >= 6 && d <= limit + (shortest >= 8 ? 2 : 1)) return { d: d + 0.5, sound: true };
  }
  return null;
}

/**
 * Gentle spelling, for an answer the game's own matcher refused outright. The
 * answer it is close to, if there is just one, and no wrong answer (a trap or a
 * decoy) is as close or closer. Null otherwise: it never turns a wrong answer into
 * a right one, and never picks between two right ones.
 */
export function gentleMatch(prompt: PromptDef, input: string): AnswerDef | null {
  if (prompt.exact) return null;
  const key = keyOf(input);
  if (key.length < 4 || /[^a-z0-9]/.test(key)) return null;
  if (matchAnswer(prompt, input).kind !== 'reject') return null;
  let best = Infinity;
  let hits = new Set<AnswerDef>();
  for (const a of prompt.answers) {
    for (const f of spellings(a)) {
      const n = nearness(input, f);
      if (!n) continue;
      if (n.d < best) {
        best = n.d;
        hits = new Set([a]);
      } else if (n.d === best) hits.add(a);
    }
  }
  if (hits.size !== 1) return null;
  for (const t of prompt.traps ?? []) {
    for (const f of spellings(t)) {
      const n = nearness(input, f);
      if (n && n.d <= best) return null;
    }
  }
  for (const f of prompt.decoys ?? []) {
    const n = nearness(input, f);
    if (n && n.d <= best) return null;
  }
  return [...hits][0];
}

// ------------------------------------------------------------------ plain words for English learners

/** Short, plain lines for a corrected spelling, with {answer} where the right spelling goes. */
export const ESL_SPELL_LINES = ['Good answer! In English we spell it {answer}.', 'Nearly perfect! The spelling is {answer}.', 'Yes! It counts. We write it {answer}.', 'Well done. Check the spelling: {answer}.', 'Correct answer. The English spelling is {answer}.'];

export function eslSpellLine(answer: string, seed: string): { before: string; answer: string; after: string; text: string } {
  const line = ESL_SPELL_LINES[hashOf(seed) % ESL_SPELL_LINES.length];
  const [before, after] = line.split('{answer}');
  return { before, answer, after, text: `${before}${answer}${after}` };
}

/** The same line in the player's own language, said beside the English. */
export function eslSpellNote(lang: EslLang = eslSettings().lang): string | null {
  return lang === 'zh' ? '答案正确，注意英文拼写。' : lang === 'ja' ? '正解です。英語のつづりを確認しましょう。' : null;
}

/** The labels of the ESL help, in English with the player's language beside them. */
export function eslLabel(name: 'bank' | 'bankShow' | 'mic' | 'listening' | 'others' | 'hear' | 'words' | 'practise' | 'learned' | 'noMic', lang: EslLang = eslSettings().lang): { en: string; tr: string | null } {
  const L: Record<typeof name, [string, string, string]> = {
    bank: ['Word bank', '词汇提示', 'ことばのヒント'],
    bankShow: ['Show the word bank', '显示词汇提示', 'ことばのヒントを見る'],
    mic: ['Say it', '说出答案', '声で答える'],
    listening: ['Listening… say your answer in English', '正在听……请用英文说出答案', '聞いています…英語で答えを言ってください'],
    others: ['Words other divers gave', '其他人给出的单词', 'ほかの人が答えたことば'],
    hear: ['Hear it', '听发音', '発音を聞く'],
    words: ['My words', '我的单词本', 'わたしの単語帳'],
    practise: ['To practise', '需要练习', '練習する'],
    learned: ['Learned', '已学会', '覚えた'],
    noMic: ['No answer heard. Try again, or type it.', '没有听到答案。请再试一次，或者直接输入。', '聞き取れませんでした。もう一度言うか、入力してください。'],
  };
  const row = L[name];
  return { en: row[0], tr: lang === 'zh' ? row[1] : lang === 'ja' ? row[2] : null };
}

// ------------------------------------------------------------------ the word list

export type WordStatus = 'practise' | 'learned';
export type WordWhy = 'spelling' | 'missed' | 'said';

export interface EslWord {
  /** As the bank names it. */
  en: string;
  /** What the player typed, when the spelling was corrected. */
  typed?: string;
  promptId: string;
  question: string;
  status: WordStatus;
  why: WordWhy;
  /** Times met. */
  n: number;
  /** Times spelt right in a drill or an answer since it was last missed. */
  right: number;
  last: number;
}

export const WORDS_MAX = 400;
let words: Record<string, EslWord> | null = null;

function cleanWord(v: unknown): EslWord | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.en !== 'string' || !o.en.trim() || o.en.length > 120 || typeof o.promptId !== 'string') return null;
  const status: WordStatus = o.status === 'learned' ? 'learned' : 'practise';
  const why: WordWhy = o.why === 'spelling' || o.why === 'said' ? o.why : 'missed';
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  return {
    en: o.en,
    ...(typeof o.typed === 'string' && o.typed.length <= 120 ? { typed: o.typed } : {}),
    promptId: o.promptId,
    question: typeof o.question === 'string' ? o.question.slice(0, 300) : '',
    status,
    why,
    n: Math.max(1, num(o.n)),
    right: num(o.right),
    last: num(o.last),
  };
}

export function loadWords(): Record<string, EslWord> {
  if (!words) {
    const raw = loadKept('eslWords');
    words = {};
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        const w = cleanWord(v);
        if (w) words[k] = w;
      }
    }
  }
  return words;
}

function keepWords(): void {
  const all = loadWords();
  const keys = Object.keys(all);
  if (keys.length > WORDS_MAX) {
    // The oldest learned words go first, then the oldest of the rest.
    keys.sort((a, b) => Number(all[b].status === 'learned') - Number(all[a].status === 'learned') || all[a].last - all[b].last);
    for (const k of keys.slice(0, keys.length - WORDS_MAX)) delete all[k];
  }
  saveKept('eslWords', all);
}

const wordKey = (promptId: string, en: string) => `${promptId}|${keyOf(en)}`;

/**
 * Note a word met in a dive. A misspelt or missed word goes on the list to
 * practise; an answer given in the right spelling counts towards learning it.
 */
export function noteWord(w: { en: string; promptId: string; question: string; why: WordWhy; typed?: string }, now = Date.now()): void {
  const all = loadWords();
  const k = wordKey(w.promptId, w.en);
  const had = all[k];
  if (w.why === 'said') {
    // Said right: a word being practised gets a step nearer learned; a new one is simply learned.
    if (had) {
      had.right += 1;
      had.n += 1;
      had.last = now;
      if (had.right >= 2) had.status = 'learned';
    } else all[k] = { en: w.en, promptId: w.promptId, question: w.question, status: 'learned', why: 'said', n: 1, right: 1, last: now };
  } else if (had) {
    had.n += 1;
    had.last = now;
    if (w.why === 'spelling' || had.status === 'practise') {
      had.status = 'practise';
      had.right = 0;
      had.why = w.why === 'spelling' ? 'spelling' : had.why;
      if (w.typed) had.typed = w.typed;
    }
  } else {
    all[k] = { en: w.en, ...(w.typed ? { typed: w.typed } : {}), promptId: w.promptId, question: w.question, status: 'practise', why: w.why, n: 1, right: 0, last: now };
  }
  keepWords();
}

/** A drill's verdict on a word: right twice in a row and it is learned; wrong and it is back to practise. */
export function drillWord(key: string, right: boolean, now = Date.now()): EslWord | null {
  const w = loadWords()[key];
  if (!w) return null;
  w.last = now;
  if (right) {
    w.right += 1;
    if (w.right >= 2) w.status = 'learned';
  } else {
    w.right = 0;
    w.status = 'practise';
  }
  keepWords();
  return w;
}

export function forgetWord(key: string): void {
  delete loadWords()[key];
  keepWords();
}

/** The list, newest first, with each word's key. */
export function wordList(status?: WordStatus): Array<EslWord & { key: string }> {
  return Object.entries(loadWords())
    .filter(([, w]) => !status || w.status === status)
    .map(([key, w]) => ({ ...w, key }))
    .sort((a, b) => b.last - a.last);
}

/** The questions a revision dive asks: those with the most words to practise, most recent first. */
export function revisionIds(max = 7): string[] {
  const score = new Map<string, { n: number; last: number }>();
  for (const w of wordList('practise')) {
    const s = score.get(w.promptId) ?? { n: 0, last: 0 };
    s.n += 1;
    s.last = Math.max(s.last, w.last);
    score.set(w.promptId, s);
  }
  return [...score.entries()]
    .sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last)
    .slice(0, max)
    .map(([id]) => id);
}

/** A typed word checked in a drill: right as the bank spells it, or gently close. */
export function drillCheck(target: string, typed: string): 'right' | 'close' | 'wrong' {
  const a = keyOf(typed);
  const b = keyOf(target);
  if (!a) return 'wrong';
  if (a === b || a === `${b}s` || `${a}s` === b) return 'right';
  const n = nearness(typed, target);
  return n ? 'close' : 'wrong';
}

/** The words others gave that a player can learn from: the common answers they did not give. */
export function othersSaid(prompt: PromptDef, said: string[], top: string[] = [], n = 5): string[] {
  const mine = new Set(said.map((s) => keyOf(s)));
  const out: string[] = [];
  const seen = new Set<string>();
  const byName = new Map(prompt.answers.map((a) => [keyOf(a.answer), a]));
  const add = (name: string) => {
    const k = keyOf(name);
    if (!k || mine.has(k) || seen.has(k) || !byName.has(k)) return;
    seen.add(k);
    out.push(byName.get(k)!.answer);
  };
  for (const t of top) add(t);
  for (const a of [...prompt.answers].filter((x) => x.tier <= 2).sort((x, y) => x.tier - y.tier)) {
    if (out.length >= n) break;
    add(a.answer);
  }
  return out.slice(0, n);
}
