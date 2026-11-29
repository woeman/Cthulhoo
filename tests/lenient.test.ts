import { describe, expect, it } from 'vitest';
import { cleanPrompt } from '../src/game/bank';
import { LENIENT_LINES, LENIENT_LINE_MAX, cleanLenient, lenientFor, lenientRemark, usableLenient } from '../src/game/lenient';
import { matchAnswer } from '../src/game/matcher';
import { buildTheme } from '../src/game/theme';
import type { PromptDef } from '../src/game/types';

const whales: PromptDef = {
  id: 'whales',
  text: 'Name a whale.',
  category: 'nature',
  answers: [
    {
      answer: 'Sperm Whale',
      aliases: ['Cachalot', 'Moby Dick', 'Mocha Dick', 'Monstro'],
      tier: 1,
      lenient: [{ said: ['Moby Dick', 'Mocha Dick'], line: 'One whale in particular, and made up. The deep waves {said} through.' }, { said: ['Monstro'] }],
    },
    { answer: 'Blue Whale', aliases: ['Sulphur-bottom'], tier: 1 },
    { answer: 'Narwhal', aliases: ['Sea unicorn', 'Narwhale'], tier: 2, lenient: true },
  ],
  traps: [{ answer: 'Whale shark', reason: 'A shark, for all its name.' }],
};

const taken = (prompt: PromptDef, input: string) => {
  const r = matchAnswer(prompt, input);
  return r.kind === 'accept' ? { answer: r.answer.answer, via: r.via, fuzzy: r.fuzzy, lenient: lenientFor(r.answer, r.via) } : null;
};

describe('the spelling an answer was taken by', () => {
  it('is the bank’s own spelling, however the answer was reached', () => {
    expect(taken(whales, 'sperm whale')?.via).toBe('Sperm Whale');
    expect(taken(whales, 'CACHALOT')?.via).toBe('Cachalot');
    expect(taken(whales, 'cachalots')?.via).toBe('Cachalot'); // a plural
    expect(taken(whales, 'moby-dick')?.via).toBe('Moby Dick');
    expect(taken(whales, 'the Moby Dick whale')?.via).toBe('Moby Dick'); // the question's own word, left out
    expect(taken(whales, 'Moby Dik')).toMatchObject({ via: 'Moby Dick', fuzzy: true }); // a slip of the finger
    expect(taken(whales, 'Sulphur bottom')?.via).toBe('Sulphur-bottom');
  });

  it('folds as the matcher folds', () => {
    const saints: PromptDef = { id: 's', text: 'Name an island.', category: 'geography', answers: [{ answer: 'Saint Lucia', aliases: ['Hewanorra'], tier: 2 }] };
    expect(taken(saints, 'St Lucia')?.via).toBe('Saint Lucia');
    expect(taken(saints, 'hewanorra')?.via).toBe('Hewanorra');
  });

  it('changes no verdict', () => {
    expect(matchAnswer(whales, 'Whale shark').kind).toBe('trap');
    expect(matchAnswer(whales, 'Porpoise').kind).toBe('reject');
    expect(matchAnswer(whales, '').kind).toBe('empty');
  });
});

describe('borderline answers', () => {
  it('marks the spellings the bank calls a stretch, and no others', () => {
    expect(taken(whales, 'Moby Dick')?.lenient).toEqual({ said: 'Moby Dick', line: 'One whale in particular, and made up. The deep waves {said} through.' });
    expect(taken(whales, 'mocha dick')?.lenient?.said).toBe('Mocha Dick');
    expect(taken(whales, 'Monstro')?.lenient).toEqual({ said: 'Monstro' });
    expect(taken(whales, 'Sperm whale')?.lenient).toBeNull();
    expect(taken(whales, 'Cachalot')?.lenient).toBeNull();
    expect(taken(whales, 'Blue whale')?.lenient).toBeNull();
  });

  it('still counts the answer in full', () => {
    const r = matchAnswer(whales, 'Moby Dick');
    expect(r.kind === 'accept' && r.answer.tier).toBe(1);
    expect(r.kind === 'accept' && r.answer.answer).toBe('Sperm Whale');
  });

  it('marks a slip of the finger on a marked spelling too', () => {
    expect(taken(whales, 'Moby Dik')).toMatchObject({ fuzzy: true, lenient: { said: 'Moby Dick' } });
    expect(taken(whales, 'Monstroo')).toMatchObject({ fuzzy: true, lenient: { said: 'Monstro' } });
    expect(taken(whales, 'Cachalott')).toMatchObject({ fuzzy: true, lenient: null });
  });

  it('marks every spelling of an answer that is a stretch whole', () => {
    expect(taken(whales, 'Narwhal')?.lenient).toEqual({ said: 'Narwhal' });
    expect(taken(whales, 'sea unicorn')?.lenient).toEqual({ said: 'Sea unicorn' });
    expect(taken(whales, 'narwhals')?.lenient).toEqual({ said: 'Narwhal' });
  });

  it('lets a marked spelling cover the spellings that read as the same words', () => {
    const squid = { lenient: [{ said: ['Calamari', 'St Elmo squid', 'Squid the Eighth'] }] };
    expect(lenientFor(squid, 'Calamaris')).toEqual({ said: 'Calamaris' });
    expect(lenientFor(squid, 'calamari')).toEqual({ said: 'calamari' });
    expect(lenientFor(squid, 'Saint Elmo squid')).toEqual({ said: 'Saint Elmo squid' });
    expect(lenientFor(squid, 'Squid VIII')).toEqual({ said: 'Squid VIII' });
    expect(lenientFor(squid, 'Kalamari')).toBeNull();
    expect(lenientFor(squid, 'Squid')).toBeNull();
    expect(lenientFor({ lenient: [{ said: ['Calamaris'] }] }, 'Calamari')).toEqual({ said: 'Calamari' });
  });

  it('takes the first group that fits, and a group that names no spellings fits them all', () => {
    const a = { lenient: [{ said: ['Ice'], line: 'Cold comfort.' }, { line: 'The rest of it.' }] };
    expect(lenientFor(a, 'Ice')).toEqual({ said: 'Ice', line: 'Cold comfort.' });
    expect(lenientFor(a, 'Glacier ice')).toEqual({ said: 'Glacier ice', line: 'The rest of it.' });
    expect(lenientFor({ lenient: [{}, { said: ['Ice'], line: 'Never reached.' }] }, 'Ice')).toEqual({ said: 'Ice' });
  });

  it('reads nothing into a flag it cannot read', () => {
    expect(cleanLenient(true)).toEqual([{}]);
    expect(cleanLenient(false)).toBeUndefined();
    expect(cleanLenient('yes')).toBeUndefined();
    expect(cleanLenient({ said: ['Ice'] })).toBeUndefined();
    expect(cleanLenient([])).toBeUndefined();
    expect(cleanLenient([null, 7, 'Ice', ['Ice']])).toBeUndefined();
    // A group that names its spellings and names none is no group: it must not flag the whole answer.
    expect(cleanLenient([{ said: [] }, { said: [7, ''] }, { said: null }])).toBeUndefined();
    expect(cleanLenient([{ said: 'Ice' }])).toEqual([{ said: ['Ice'] }]);
    expect(cleanLenient([{ said: ['Ice', 3, ' '], line: '  Cold   comfort. ' }])).toEqual([{ said: ['Ice'], line: 'Cold comfort.' }]);
    // A line too long to show is left out; the general lines stand in.
    expect(cleanLenient([{ said: ['Ice'], line: 'x'.repeat(LENIENT_LINE_MAX + 1) }])).toEqual([{ said: ['Ice'] }]);
    expect(cleanLenient([{ line: 7 }])).toEqual([{}]);
    for (const bad of [undefined, null, false, 'yes', 1, {}, []]) expect(lenientFor({ lenient: bad as never }, 'Ice')).toBeNull();
    expect(lenientFor({ lenient: true }, '')).toBeNull();
  });

  it('survives the loading of a question, cleaned', () => {
    const p = cleanPrompt({
      id: 'rocks',
      text: 'Name a rock.',
      answers: [
        { answer: 'Rock salt', aliases: ['Halite', 'Salt'], tier: 3, lenient: [{ said: ['Salt'] }, { said: [] }] },
        { answer: 'Glacier ice', aliases: ['Ice'], tier: 5, lenient: true },
        { answer: 'Granite', tier: 1, lenient: 'no' },
      ],
    })!;
    expect(p.answers.map((a) => a.lenient)).toEqual([[{ said: ['Salt'] }], [{}], undefined]);
    expect(taken(p, 'salt')?.lenient).toEqual({ said: 'Salt' });
    expect(taken(p, 'halite')?.lenient).toBeNull();
    expect(taken(p, 'ice')?.lenient).toEqual({ said: 'Ice' });
    expect(taken(p, 'granite')?.lenient).toBeNull();
  });
});

describe('lenient remarks', () => {
  it('has a good pool of short lines, each showing the spelling once', () => {
    expect(LENIENT_LINES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(LENIENT_LINES).size).toBe(LENIENT_LINES.length);
    for (const line of LENIENT_LINES) {
      expect(line.split('{said}').length - 1, line).toBe(1);
      expect(line.replace('{said}', '').length, line).toBeLessThanOrEqual(96);
      expect(line, line).not.toMatch(/[—–]/);
    }
  });

  it('never says the answer was wrong, refused or worth less', () => {
    const doubt = /\b(wrong|incorrect|error|mistak|refus|reject|fail|invalid|try again|guess|half|penalt|docked|fewer|less depth)/i;
    for (const line of LENIENT_LINES) expect(line, line).not.toMatch(doubt);
  });

  it('shows the spelling’s own line when it has one', () => {
    const r = lenientRemark(LENIENT_LINES, { said: 'Moby Dick', line: 'One whale in particular. The deep waves {said} through.' }, 'whales');
    expect(r).toEqual({ before: 'One whale in particular. The deep waves ', said: 'Moby Dick', after: ' through.', text: 'One whale in particular. The deep waves Moby Dick through.' });
    const plain = lenientRemark(LENIENT_LINES, { said: 'Salt', line: 'That is a seasoning. The deep lets it pass.' }, 'rocks');
    expect(plain).toEqual({ before: 'That is a seasoning. The deep lets it pass.', said: '', after: '', text: 'That is a seasoning. The deep lets it pass.' });
    expect(lenientRemark(LENIENT_LINES, { said: 'Salt', line: '{said}, {said}, {said}.' }, 'rocks').text).toBe('Salt, Salt, Salt.');
  });

  it('draws a general line otherwise: the same one for the same question and spelling', () => {
    const r = lenientRemark(LENIENT_LINES, { said: 'Salt' }, 'rocks');
    expect(r.said).toBe('Salt');
    expect(r.text).toBe(`${r.before}Salt${r.after}`);
    expect(r.text).not.toContain('{said}');
    expect(LENIENT_LINES).toContain(`${r.before}{said}${r.after}`);
    expect(lenientRemark(LENIENT_LINES, { said: 'Salt' }, 'rocks')).toEqual(r);
    expect(lenientRemark(LENIENT_LINES, { said: 'SALT' }, 'rocks').before).toBe(r.before);
    const lines = new Set(Array.from({ length: 80 }, (_, i) => lenientRemark(LENIENT_LINES, { said: `Salt ${i}` }, 'rocks').before));
    expect(lines.size).toBeGreaterThan(15);
    // A line of its own that cannot be shown falls back on the general ones.
    expect(lenientRemark(LENIENT_LINES, { said: 'Salt', line: ' ' }, 'rocks')).toEqual(r);
  });

  it('never doubles the stop after a spelling that ends in one', () => {
    for (let i = 0; i < 120; i++) {
      expect(lenientRemark(LENIENT_LINES, { said: 'Washington, D.C.' }, `q${i}`).text).not.toMatch(/\.\./);
      expect(lenientRemark(LENIENT_LINES, { said: 'Oklahoma!' }, `q${i}`).text).not.toMatch(/!\./);
    }
  });

  it('takes the bank’s own general lines when it gives any', () => {
    expect(usableLenient(undefined)).toBe(LENIENT_LINES);
    expect(usableLenient([])).toBe(LENIENT_LINES);
    expect(usableLenient([7, '', '  '])).toBe(LENIENT_LINES);
    expect(usableLenient(['The deep allows it.', 7, 'Fine: {said}.'])).toEqual(['The deep allows it.', 'Fine: {said}.']);
    expect(buildTheme({}).lenient.lines).toBe(LENIENT_LINES);
    const own = buildTheme({ lenient: { lines: ['Fine: {said}.'] } }).lenient.lines;
    expect(own).toEqual(['Fine: {said}.']);
    expect(lenientRemark(own, { said: 'Salt' }, 'rocks').text).toBe('Fine: Salt.');
    expect(lenientRemark([], { said: 'Salt' }, 'rocks').text).toContain('Salt');
  });
});
