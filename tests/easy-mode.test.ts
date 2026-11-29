import { describe, expect, it } from 'vitest';
import { easyPromptsForDay, promptsForDay } from '../src/game/daily';
import { makeBank } from '../src/game/bank';
import { easyHint } from '../src/game/hint';
import { omenById } from '../src/game/omens';
import { BASE_TIME_MS, EASY_TIME_MS, timeLimitMs } from '../src/game/scoring';
import type { PromptDef } from '../src/game/types';

const cats = ['food', 'nature', 'science', 'misc', 'culture', 'sport', 'myth', 'history', 'geography', 'language'];
const qs = (n: number, pre: string) => Array.from({ length: n }, (_, i) => ({ id: `${pre}${i}`, category: cats[i % cats.length] }));

describe('Easy mode', () => {
  it('plans seven easy questions a day, never one of that day’s Classic seven', () => {
    const classic = qs(70, 'c');
    const easy = [...qs(40, 'e'), ...classic.slice(0, 30)];
    for (let day = 1; day <= 60; day++) {
      const today = promptsForDay(classic, day);
      const ids = easyPromptsForDay(easy, day, today);
      expect(ids).toHaveLength(7);
      expect(new Set(ids).size).toBe(7);
      expect(ids.some((id) => today.includes(id))).toBe(false);
      expect(ids.every((id) => easy.some((p) => p.id === id))).toBe(true);
      // The same for everyone.
      expect(easyPromptsForDay(easy, day, today)).toEqual(ids);
    }
  });

  it('keeps the Classic plan as it was when Easy-only questions are added', () => {
    const index = [...qs(70, 'c'), ...qs(20, 'e')].map((p) => ({ ...p, text: p.id, v: '' }));
    const bank = makeBank({ index, easyOnly: qs(20, 'e').map((p) => p.id), difficulty: { ...Object.fromEntries(qs(20, 'e').map((p) => [p.id, 'easy'])), c1: 'easy', c2: 'hard' } });
    expect(bank.prompts.map((p) => p.id)).toEqual(qs(70, 'c').map((p) => p.id));
    expect(bank.easy.map((p) => p.id)).toEqual(['c1', ...qs(20, 'e').map((p) => p.id)]);
    expect(bank.has('e3')).toBe(true);
    expect([bank.level('c1'), bank.level('c2'), bank.level('c3')]).toEqual(['easy', 'hard', 'medium']);
  });

  it('gives 40 seconds a question, whatever the omen says of the air', () => {
    expect(timeLimitMs(omenById('still'))).toBe(BASE_TIME_MS);
    for (const id of ['still', 'slack', 'blood']) expect(timeLimitMs(omenById(id), true)).toBe(EASY_TIME_MS);
  });

  it('hints the first letter of the plainest common answer, never for word play', () => {
    const p = (answers: PromptDef['answers'], exact?: boolean): PromptDef => ({ id: 'x', text: 'Name a thing.', category: 'misc', answers, exact });
    expect(easyHint(p([{ answer: 'Zebra', tier: 3 }, { answer: 'The Earth', tier: 1 }]))?.shown).toBe('One answer begins with E.');
    expect(easyHint(p([{ answer: 'Ice cream', tier: 1 }]))?.shown).toBe('One answer begins with I (2 words).');
    expect(easyHint(p([{ answer: 'Apple', tier: 1 }]))?.shown).toBe('One answer begins with A.');
    expect(easyHint(p([{ answer: 'Apple', tier: 1 }], true))).toBeNull();
  });
});
