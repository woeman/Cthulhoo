// Chinese and Japanese names a class may type for an answer, beside the English
// (src/content/local-names.json). The host's screen adds them to a question just
// before it is asked, so the relay judges them like any other spelling: exactly,
// never as typos (see matcher.ts). A local spelling that another answer of the
// question already holds, as a spelling or a trap, is left out, so adding them
// can never move an answer that was right before.

import raw from '../content/local-names.json';
import { keyOf } from './matcher';
import type { PromptDef } from './types';

interface LocalSet {
  questions: string[];
  names: Record<string, string[]>;
}

const SETS: LocalSet[] = Object.values((raw as { sets: Record<string, LocalSet> }).sets);

/** The local spellings for one question, by its answers as the bank names them; empty when it has none. */
export function localNamesFor(id: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const s of SETS) {
    if (!s.questions.includes(id)) continue;
    for (const [answer, names] of Object.entries(s.names)) out.set(answer, [...(out.get(answer) ?? []), ...names]);
  }
  return out;
}

const listOf = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]).map(String);

/** The question with its local spellings added. The question itself is left as it was. */
export function withLocalNames(prompt: PromptDef): PromptDef {
  const local = localNamesFor(prompt.id);
  if (!local.size) return prompt;
  // Every key the question already holds, and whose it is.
  const owner = new Map<string, string>();
  const hold = (form: unknown, who: string) => {
    const k = keyOf(String(form));
    if (k && !owner.has(k)) owner.set(k, who);
  };
  prompt.answers.forEach((a, i) => [a.answer, ...listOf(a.aliases)].forEach((f) => hold(f, `a${i}`)));
  (prompt.traps ?? []).forEach((t, i) => [t.answer, ...listOf(t.aliases)].forEach((f) => hold(f, `t${i}`)));
  listOf(prompt.decoys).forEach((d) => hold(d, 'decoy'));
  let added = 0;
  const answers = prompt.answers.map((a, i) => {
    const names = local.get(a.answer);
    if (!names) return a;
    const more: string[] = [];
    for (const n of names) {
      const k = keyOf(n);
      if (!k || owner.has(k)) continue;
      owner.set(k, `a${i}`);
      more.push(n);
    }
    if (!more.length) return a;
    added += more.length;
    return { ...a, aliases: [...listOf(a.aliases), ...more] };
  });
  return added ? { ...prompt, answers } : prompt;
}
