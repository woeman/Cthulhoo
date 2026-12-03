import { beforeEach, describe, expect, it } from 'vitest';
import { addGlossary, drillCheck, drillWord, eslOn, eslSettings, gentleMatch, noteWord, othersSaid, resetEslForTests, revisionIds, setEsl, soundKey, translateWord, wordBank, wordList } from '../src/game/esl';
import { setEphemeral } from '../src/game/storage';
import type { PromptDef } from '../src/game/types';
import words from '../src/content/esl-words.json';

const fruit: PromptDef = {
  id: 'esl-fruit',
  text: 'Name a fruit.',
  category: 'food',
  answers: [
    { answer: 'Apple', tier: 1 },
    { answer: 'Banana', tier: 1 },
    { answer: 'Strawberry', aliases: ['Strawberries'], tier: 1 },
    { answer: 'Orange', tier: 1 },
    { answer: 'Pineapple', tier: 2 },
    { answer: 'Watermelon', tier: 2 },
    { answer: 'Grape', aliases: ['Grapes'], tier: 1 },
    { answer: 'Raspberry', tier: 2 },
    { answer: 'Lychee', aliases: ['Litchi', 'Lichee'], tier: 3 },
    { answer: 'Pear', tier: 1 },
    { answer: 'Peach', tier: 2 },
    { answer: 'Cherry', tier: 1 },
  ],
  traps: [{ answer: 'Potato', reason: 'A vegetable, not a fruit.' }, { answer: 'Carrot', reason: 'A vegetable.' }],
};

beforeEach(() => {
  setEphemeral(true);
  resetEslForTests();
});

describe('the ESL setting', () => {
  it('is off unless turned on', () => {
    expect(eslOn()).toBe(false);
    setEsl({ on: true });
    expect(eslOn()).toBe(true);
    expect(eslSettings().lang).toBe('zh');
    setEsl({ lang: 'ja' });
    expect(eslSettings()).toEqual({ on: true, lang: 'ja' });
  });
});

describe('gentle spelling', () => {
  it('takes slips English learners make that the game alone refuses', () => {
    for (const [typed, want] of [
      ['Strobery', 'Strawberry'],
      ['Pinaple', 'Pineapple'],
      ['Pinapul', 'Pineapple'],
      ['Lasbery', 'Raspberry'],
      ['Chelly', 'Cherry'],
      ['Cheri', 'Cherry'],
    ]) {
      expect(gentleMatch(fruit, typed)?.answer, typed).toBe(want);
    }
  });

  it('leaves alone what the game already judges', () => {
    expect(gentleMatch(fruit, 'Apple')).toBeNull();
    expect(gentleMatch(fruit, 'Aple')).toBeNull(); // the game's own slip
    expect(gentleMatch(fruit, 'Potato')).toBeNull(); // a trap
  });

  it('never turns a wrong answer into a right one', () => {
    expect(gentleMatch(fruit, 'Potatoe')).toBeNull(); // nearer the trap
    expect(gentleMatch(fruit, 'Car')).toBeNull(); // too short to read
    expect(gentleMatch(fruit, 'Elephant')).toBeNull();
    expect(gentleMatch(fruit, 'Calot')).toBeNull(); // as near the trap Carrot as any fruit
  });

  it('a sound-alike must still be close in letters', () => {
    // played 3 Dec 2026: "Austrailia" was sealed as Ice block (alias Ice lolly) on "something to do with summer"
    const summer: PromptDef = { id: 't-summer', text: 'Name something to do with summer.', category: 'misc', answers: [{ answer: 'Ice block', aliases: ['Ice lolly'], tier: 1 }] };
    expect(gentleMatch(summer, 'Austrailia')).toBeNull();
  });

  it('turns away words that only look alike, and keeps learners\' spellings', () => {
    const tools: PromptDef = { id: 't-tools', text: 'Name a tool.', category: 'misc', answers: [{ answer: 'Gliders', tier: 1 }, { answer: 'Chihuahua', tier: 1 }] };
    expect(gentleMatch(tools, 'Pliers')).toBeNull(); // the same letters, other sounds
    const pets: PromptDef = { id: 't-pets', text: 'Name a pet.', category: 'misc', answers: [{ answer: 'Spider', tier: 1 }, { answer: 'Hamster', tier: 1 }] };
    expect(gentleMatch(pets, 'Spaidar')?.answer).toBe('Spider');
    expect(gentleMatch(pets, 'Hemstur')?.answer).toBe('Hamster');
  });

  it('never picks between two right answers', () => {
    const p: PromptDef = { id: 't', text: 'Name a thing.', category: 'misc', answers: [{ answer: 'Bread', tier: 1 }, { answer: 'Break', tier: 1 }] };
    expect(gentleMatch(p, 'Breat')).toBeNull();
  });

  it('reads sounds alike', () => {
    expect(soundKey('raspberry')).toBe(soundKey('lasbeli'));
    expect(soundKey('phone')).toBe(soundKey('fon'));
  });
});

describe('the word bank', () => {
  it('gives common answers, the translated first', () => {
    addGlossary({ Apple: ['苹果', 'りんご'], Banana: ['香蕉', 'バナナ'] });
    const bank = wordBank(fruit, 4, '2026-12-04', 'zh');
    expect(bank).toHaveLength(4);
    expect(bank[0].tr).toBeTruthy();
    expect(bank.every((w) => fruit.answers.find((a) => a.answer === w.en)!.tier === 1)).toBe(true);
    expect(wordBank(fruit, 4, '2026-12-04', 'zh')).toEqual(bank);
    expect(translateWord('Apples', 'ja')).toBe('りんご');
    expect(translateWord('Apple', 'en')).toBeNull();
  });

  it('is empty for word play', () => {
    expect(wordBank({ ...fruit, exact: true })).toEqual([]);
  });
});

describe('the word list', () => {
  it('keeps misspelt and missed words to practise, and learns them', () => {
    noteWord({ en: 'Strawberry', promptId: 'esl-fruit', question: 'Name a fruit.', why: 'spelling', typed: 'Strowbery' }, 1);
    noteWord({ en: 'Banana', promptId: 'esl-fruit', question: 'Name a fruit.', why: 'missed' }, 2);
    noteWord({ en: 'Apple', promptId: 'esl-fruit', question: 'Name a fruit.', why: 'said' }, 3);
    expect(wordList('practise').map((w) => w.en)).toEqual(['Banana', 'Strawberry']);
    expect(wordList('learned').map((w) => w.en)).toEqual(['Apple']);
    expect(revisionIds()).toEqual(['esl-fruit']);
    const key = wordList('practise').find((w) => w.en === 'Strawberry')!.key;
    drillWord(key, true);
    expect(wordList('practise').some((w) => w.en === 'Strawberry')).toBe(true);
    drillWord(key, true);
    expect(wordList('learned').some((w) => w.en === 'Strawberry')).toBe(true);
  });

  it('checks a drill gently', () => {
    expect(drillCheck('Strawberry', 'strawberry')).toBe('right');
    expect(drillCheck('Strawberry', 'Strowbery')).toBe('close');
    expect(drillCheck('Strawberry', 'Apple')).toBe('wrong');
  });

  it('lists what others said that the diver did not', () => {
    expect(othersSaid(fruit, ['Apple'], ['Banana', 'Apple', 'Nonsense'], 3)).toEqual(['Banana', 'Strawberry', 'Orange']);
  });
});

describe('the translations file', () => {
  it('holds a Chinese and a Japanese word for each English one', () => {
    const all = (words as { words: Record<string, unknown> }).words;
    for (const [en, v] of Object.entries(all)) {
      expect(Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'string' && x.trim()), en).toBe(true);
    }
  });
});
