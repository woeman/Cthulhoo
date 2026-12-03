import { describe, expect, it } from 'vitest';
import raw from '../src/content/local-names.json';
import { localNamesFor, withLocalNames } from '../src/game/local-names';
import { keyOf, matchAnswer } from '../src/game/matcher';
import type { PromptDef } from '../src/game/types';
import { WORDS, packOfPrompt } from '../src/screens/classroom/lingo';

const DATA = import.meta.glob('/data/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const PACKS = import.meta.glob('/packs/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const TRANSLATED = import.meta.glob('/packs/i18n/*/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

const promptsOf = (v: unknown): PromptDef[] => {
  const p = v && typeof v === 'object' ? (v as { prompts?: unknown }).prompts : null;
  return Array.isArray(p) ? (p as PromptDef[]) : [];
};
const ALL = new Map<string, PromptDef>();
for (const [f, v] of [...Object.entries(DATA), ...Object.entries(PACKS)]) if (!f.endsWith('index.json')) for (const p of promptsOf(v)) ALL.set(p.id, p);

const SETS = (raw as { sets: Record<string, { questions: string[]; names: Record<string, string[]> }> }).sets;

describe('Chinese and Japanese names for answers', () => {
  it('names only questions there are, and answers they hold', () => {
    for (const [name, set] of Object.entries(SETS)) {
      for (const id of set.questions) expect(ALL.has(id), `${name}: no question ${id}`).toBe(true);
      const held = new Set(set.questions.flatMap((id) => (ALL.get(id)?.answers ?? []).map((a) => a.answer)));
      for (const answer of Object.keys(set.names)) expect(held.has(answer), `${name}: no question of the set holds “${answer}”`).toBe(true);
    }
  });

  it('gives each spelling to one answer of a set, in letters a phone can type', () => {
    for (const [name, set] of Object.entries(SETS)) {
      const owner = new Map<string, string>();
      for (const [answer, names] of Object.entries(set.names)) {
        expect(names.length, `${name}: ${answer} has no names`).toBeGreaterThan(0);
        for (const n of names) {
          const k = keyOf(n);
          expect(k, `${name}: “${n}” reads as nothing`).not.toBe('');
          expect(/[a-z]/.test(k), `${name}: “${n}” holds Latin letters; those belong in the bank`).toBe(false);
          const was = owner.get(k);
          expect(was === undefined || was === answer, `${name}: “${n}” is given to ${was} and ${answer}`).toBe(true);
          owner.set(k, answer);
        }
      }
    }
  });

  it('never takes a spelling another answer or a trap of the question already holds', () => {
    const taken: string[] = [];
    for (const [id, p] of ALL) {
      const local = localNamesFor(id);
      if (!local.size) continue;
      const before = p.answers.map((a) => (a.aliases ?? []).length);
      const after = withLocalNames(p);
      after.answers.forEach((a, i) => {
        const added = (a.aliases ?? []).slice(before[i]);
        const meant = new Set((local.get(a.answer) ?? []).map(keyOf));
        for (const n of added) expect(meant.has(keyOf(n))).toBe(true);
      });
      // What any answer took before is taken the same way after.
      for (const a of p.answers) for (const s of [a.answer, ...(a.aliases ?? [])].slice(0, 3)) {
        const was = matchAnswer(p, s);
        const now = matchAnswer(after, s);
        expect(now.kind, `${id}: “${s}”`).toBe(was.kind);
        if (was.kind === 'accept' && now.kind === 'accept') expect(now.answer.answer).toBe(was.answer.answer);
      }
      for (const [answer, names] of local) {
        if (!p.answers.some((a) => a.answer === answer)) continue;
        for (const n of names) {
          const r = matchAnswer(after, n);
          if (r.kind !== 'accept' || r.answer.answer !== answer) taken.push(`${id}: ${n} (${answer})`);
        }
      }
    }
    // A local name another answer holds is left out rather than moved; none do today.
    expect(taken).toEqual([]);
  });

  it('takes the names in a class, exactly', () => {
    const countries = withLocalNames(ALL.get('geography-countries')!);
    const said = (s: string) => {
      const r = matchAnswer(countries, s);
      return r.kind === 'accept' ? r.answer.answer : r.kind;
    };
    expect(said('法国')).toBe('France');
    expect(said('フランス')).toBe('France');
    expect(said('ふらんす')).toBe('France');
    expect(said('オーストリア')).toBe('Austria');
    expect(said('澳大利亚')).toBe('Australia');
    expect(said('奥地利亚')).toBe('reject');
    expect(said('France')).toBe('France');
    const elements = withLocalNames(ALL.get('chemistry-chemical-elements')!);
    expect(matchAnswer(elements, '氢')).toMatchObject({ kind: 'accept', answer: { answer: 'Hydrogen' } });
    expect(matchAnswer(elements, '水素')).toMatchObject({ kind: 'accept', answer: { answer: 'Hydrogen' } });
    expect(matchAnswer(elements, 'すいそ')).toMatchObject({ kind: 'accept', answer: { answer: 'Hydrogen' } });
    // A question without local names is sent as it was.
    const acids = ALL.get('chemistry-acids')!;
    expect(withLocalNames(acids)).toBe(acids);
  });
});

describe('class pack questions in Chinese and Japanese', () => {
  const files = Object.entries(TRANSLATED);

  it('are published for both languages', () => {
    const langs = new Set(files.map(([f]) => f.split('/')[3]));
    expect([...langs].sort()).toEqual(['ja', 'zh']);
  });

  it('translate questions there are, every one of a pack, within the sizes a phone shows', () => {
    for (const [file, v] of files) {
      const [, , , lang, name] = file.split('/');
      const pack = name.replace(/\.json$/, '');
      const english = promptsOf(PACKS[`/packs/${pack}.json`]);
      expect(english.length, `${file}: no pack ${pack}`).toBeGreaterThan(0);
      const book = (v as { lang?: string; prompts?: Record<string, { text: string; rules?: string }> }) ?? {};
      expect(book.lang).toBe(lang);
      const got = book.prompts ?? {};
      for (const id of Object.keys(got)) {
        expect(english.some((p) => p.id === id), `${file}: no question ${id}`).toBe(true);
        expect(packOfPrompt(id)).toBe(pack);
      }
      for (const p of english) {
        const t = got[p.id];
        expect(t, `${file}: ${p.id} is not translated`).toBeTruthy();
        expect(t.text.trim().length).toBeGreaterThan(0);
        expect(t.text.length).toBeLessThanOrEqual(300);
        expect(!!t.rules, `${file}: ${p.id} rules`).toBe(!!p.rules);
        if (t.rules) expect(t.rules.length).toBeLessThanOrEqual(400);
        // Translated, not copied: some Chinese or Japanese in every line.
        expect(/[぀-ヿ一-鿿]/.test(t.text), `${file}: ${p.id}`).toBe(true);
      }
    }
  });

  it('say the same things in both languages', () => {
    const keys = (o: object) => Object.keys(o).sort();
    expect(keys(WORDS.ja)).toEqual(keys(WORDS.zh));
    expect(WORDS.zh.tiers).toHaveLength(6);
    expect(WORDS.ja.tiers).toHaveLength(6);
  });
});
