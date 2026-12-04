import { describe, expect, it } from 'vitest';
import bank from '../src/content/placeholder-bank.json';
import { fold, foldKey, genericWords, keyOf, keysOf, matchAnswer, normalize, osaDistance, secondChances, typoAllowance, typoReading } from '../src/game/matcher';
import type { PromptDef } from '../src/game/types';

const prompts = (bank as { prompts: PromptDef[] }).prompts;
const P = (id: string) => prompts.find((p) => p.id === id)!;

describe('normalize', () => {
  it('folds case, accents, punctuation and leading articles', () => {
    expect(normalize('  The Côte d’Ivoire! ')).toBe('cote divoire');
    expect(normalize('Hawaiʻi')).toBe('hawaii');
    expect(normalize('R’lyeh')).toBe('rlyeh');
    expect(normalize('Bosnia & Herzegovina')).toBe('bosnia and herzegovina');
    expect(keyOf('Angler fish')).toBe(keyOf('anglerfish'));
    expect(normalize('Straße')).toBe('strasse');
  });
});

describe('distance', () => {
  it('counts transpositions as one edit', () => {
    expect(osaDistance('jupiter', 'jupietr')).toBe(1);
    expect(osaDistance('austria', 'australia')).toBe(2);
    expect(osaDistance('abc', 'abc')).toBe(0);
  });
  it('gives no allowance under 4 characters', () => {
    expect(typoAllowance(3)).toBe(0);
    expect(typoAllowance(4)).toBe(1);
    expect(typoAllowance(9)).toBe(2);
    expect(typoAllowance(12)).toBe(3);
  });
});

describe('matchAnswer', () => {
  it('accepts exact answers and aliases', () => {
    const r = matchAnswer(P('deep-sea-creatures'), 'angler fish');
    expect(r.kind).toBe('accept');
    if (r.kind === 'accept') expect(r.answer.answer).toBe('Anglerfish');
    expect(matchAnswer(P('solar-system-bodies'), 'io').kind).toBe('accept');
  });

  it('accepts small typos on longer words', () => {
    const r = matchAnswer(P('solar-system-bodies'), 'Ganymeed');
    expect(r.kind === 'accept' && r.answer.answer).toBe('Ganymede');
  });

  it('accepts simple plurals', () => {
    const r = matchAnswer(P('deep-sea-creatures'), 'blobfishes');
    expect(r.kind === 'accept' && r.answer.answer).toBe('Blobfish');
  });

  it('never fuzzes short words', () => {
    expect(matchAnswer(P('solar-system-bodies'), 'ip').kind).toBe('reject');
  });

  it('refuses traps with their reason', () => {
    const r = matchAnswer(P('solar-system-bodies'), 'the Sun');
    expect(r.kind).toBe('trap');
    if (r.kind === 'trap') expect(r.trap.reason).toMatch(/star/);
  });

  it('refuses decoys, and never snaps a decoy onto a nearby answer', () => {
    const p = P('landlocked-countries');
    expect(matchAnswer(p, 'Australia').kind).toBe('decoy');
    // One edit from both Austria (answer) and Australia (decoy): refuse.
    expect(matchAnswer(p, 'Austrlia').kind).not.toBe('accept');
    expect(matchAnswer(p, 'Austria').kind).toBe('accept');
  });

  it('refuses ties between two different answers as ambiguous', () => {
    const p: PromptDef = {
      id: 't',
      text: 't',
      category: 'geography',
      answers: [
        { answer: 'Niger', tier: 3 },
        { answer: 'Nigeria', tier: 1 },
      ],
    };
    expect(matchAnswer(p, 'Nigera').kind).toBe('ambiguous');
    expect(matchAnswer(p, 'Niger').kind).toBe('accept');
  });

  it('rejects nonsense and empty input', () => {
    expect(matchAnswer(P('colours'), 'qwertyuiop').kind).toBe('reject');
    expect(matchAnswer(P('colours'), '    ').kind).toBe('empty');
    expect(matchAnswer(P('colours'), '').kind).toBe('empty');
  });

  it('refuses text that folds to nothing, rather than ignoring it', () => {
    expect(matchAnswer(P('colours'), '   !!  ').kind).toBe('reject');
    expect(matchAnswer(P('colours'), 'Москва').kind).toBe('reject');
  });

  it('matches word-play prompts exactly, with no typos or plurals', () => {
    const p = {
      id: 'palindromes',
      text: 'Name a palindrome.',
      category: 'language',
      exact: true,
      answers: [{ answer: 'Noon', tier: 1 }, { answer: 'Racecar', aliases: ['Race car'], tier: 2 }],
      traps: [{ answer: 'Palindrome', reason: 'Not one itself.' }],
    } as PromptDef;
    expect(matchAnswer(p, 'noon').kind).toBe('accept');
    expect(matchAnswer(p, 'Race-car').kind).toBe('accept');
    expect(matchAnswer(p, 'Moon').kind).toBe('reject');
    expect(matchAnswer(p, 'Noons').kind).toBe('reject');
    expect(matchAnswer(p, 'Racecra').kind).toBe('reject');
    expect(matchAnswer(p, 'palindrome').kind).toBe('trap');
    expect(matchAnswer(p, 'palindromes').kind).toBe('reject');
    expect(matchAnswer({ ...p, exact: undefined }, 'Racecra').kind).toBe('accept');
  });

  it('reads a bare-string alias as one alias, never as single letters', () => {
    const p = {
      id: 'x',
      text: 'x',
      category: 'x',
      answers: [{ answer: 'Vermilion', aliases: 'Cinnabar red' as unknown as string[], tier: 3 }, { answer: 'bogus' } as never],
      traps: [{ reason: 'no answer' } as never],
      decoys: 'Scarlet' as unknown as string[],
    } as PromptDef;
    expect(matchAnswer(p, 'Cinnabar red').kind).toBe('accept');
    expect(matchAnswer(p, 'c').kind).toBe('reject');
    expect(matchAnswer(p, 'Scarlet').kind).toBe('decoy');
    expect(matchAnswer(p, 'Vermilion').kind).toBe('accept');
  });

  it('has no answer that collides with another answer in the same prompt', () => {
    for (const p of prompts) {
      const seen = new Map<string, string>();
      for (const a of p.answers) {
        for (const k of [a.answer, ...(a.aliases ?? [])].map(keyOf)) {
          const prev = seen.get(k);
          if (prev && prev !== a.answer) throw new Error(`${p.id}: "${k}" is both ${prev} and ${a.answer}`);
          seen.set(k, a.answer);
        }
      }
    }
  });
});

describe('symbol spelling', () => {
  it('keeps C, C++ and C# apart', () => {
    expect(keyOf('C')).toBe('c');
    expect(keyOf('C++')).toBe('cplusplus');
    expect(keyOf('C#')).toBe('csharp');
    expect(keyOf('F#')).toBe('fsharp');
  });
});

describe('folding', () => {
  it('spells out St, Mt, Ft and Dr only before another word', () => {
    expect(fold('st lucia')).toBe('saint lucia');
    expect(fold('mt everest')).toBe('mount everest');
    expect(fold('ft william')).toBe('fort william');
    expect(fold('dr who')).toBe('doctor who');
    expect(fold('ft')).toBe('ft');
    expect(fold('mt')).toBe('mt');
  });

  it('reads regnal numbers every way, but never the first word', () => {
    for (const s of ['henry viii', 'henry 8', 'henry 8th', 'henry the eighth', 'henry the 8th', 'henry the viii']) expect(foldKey(s)).toBe('henry8');
    expect(foldKey('Louis the Twenty Third')).toBe('louis23');
    expect(fold('xi jinping')).toBe('xi jinping');
    expect(fold('mix')).toBe('mix');
    expect(fold('malcolm x')).toBe('malcolm 10');
  });

  it('turns runs of number words into digits', () => {
    expect(fold('nineteen eighty four')).toBe('19 84');
    expect(foldKey('Nineteen Eighty-Four')).toBe(keyOf('1984'));
    expect(fold('one hundred and one dalmatians')).toBe('101 dalmatians');
    expect(fold('two thousand and six')).toBe('2006');
    expect(fold('catch twenty two')).toBe('catch 22');
    expect(fold('rock and roll')).toBe('rock and roll');
  });

  it('only ever adds a key, so the plain spelling still forgives typos', () => {
    expect(keysOf('Seven Samurai')).toEqual(['sevensamurai', '7samurai']);
    expect(keysOf('Saturn')).toEqual(['saturn']);
    expect(keysOf('St Lucia', true)).toEqual(['stlucia']);
    expect(keysOf('  ')).toEqual([]);
  });

  it('accepts folded spellings, and typos on spelled-out numbers', () => {
    const p: PromptDef = {
      id: 'f',
      text: 'f',
      category: 'history',
      answers: [
        { answer: 'Henry VIII', tier: 2 },
        { answer: 'Saint Lucia', tier: 4 },
        { answer: 'Nineteen Eighty-Four', aliases: ['1984'], tier: 3 },
        { answer: 'Seven Samurai', tier: 5 },
      ],
    };
    const got = (input: string) => {
      const r = matchAnswer(p, input);
      return r.kind === 'accept' ? r.answer.answer : r.kind;
    };
    expect(got('Henry the Eighth')).toBe('Henry VIII');
    expect(got('henry 8th')).toBe('Henry VIII');
    expect(got('St. Lucia')).toBe('Saint Lucia');
    expect(got('nineteen eighty four')).toBe('Nineteen Eighty-Four');
    expect(got('1984')).toBe('Nineteen Eighty-Four');
    expect(got('7 Samurai')).toBe('Seven Samurai');
    expect(got('Sevn Samurai')).toBe('Seven Samurai');
  });

  it('never folds word play', () => {
    const p: PromptDef = { id: 'w', text: 'w', category: 'language', exact: true, answers: [{ answer: 'Seven', tier: 2 }] };
    expect(matchAnswer(p, 'Seven').kind).toBe('accept');
    expect(matchAnswer(p, '7').kind).toBe('reject');
  });
});

describe('second chances', () => {
  it('takes the words a question uses to say what it wants', () => {
    expect([...genericWords('Name a kind of shark.')].sort()).toEqual(['kind', 'shark']);
    expect([...genericWords('Name a God or Goddess of Norse mythology.')].sort()).toEqual(['god', 'goddess', 'mythology', 'norse']);
    expect([...genericWords('Name a US state.')]).toEqual(['state']);
    expect(genericWords(undefined).size).toBe(0);
  });

  it('reads an input without a title, the question’s words, a year or “teh”, shortest last', () => {
    const generic = genericWords('Name a musical.');
    expect(secondChances('barbie the musical', generic)).toEqual(['barbie']);
    expect(secondChances('sir isaac newton', new Set())).toEqual(['isaac newton']);
    expect(secondChances('teh lion king 1994', new Set())).toEqual(['lion king 1994', 'teh lion king', 'lion king']);
    expect(secondChances('cheddar', genericWords('Name a cheese.'))).toEqual([]);
  });

  it('keeps one word, and a question’s word that comes before “of”', () => {
    expect(secondChances('cheese', genericWords('Name a cheese.'))).toEqual([]);
    expect(secondChances('sea of japan', genericWords('Name a sea.'))).toEqual([]);
    expect(secondChances('king', new Set())).toEqual([]);
  });

  it('forgives typos without the question’s words and a year, never without a title', () => {
    expect(typoReading('mojto cocktail', genericWords('Name a cocktail.'))).toBe('mojto');
    expect(typoReading('toy stroy 1995', new Set())).toBe('toy stroy');
    expect(typoReading('sir issac newton', new Set())).toBeNull();
  });

  it('calls an answer fuzzy only when a spelling slip was forgiven', () => {
    const cheese: PromptDef = { id: 'c', text: 'Name a cheese.', category: 'food', answers: [{ answer: 'Cheddar', tier: 1 }] };
    const film: PromptDef = { id: 'f', text: 'Name a Pixar film.', category: 'culture', answers: [{ answer: 'Toy Story', tier: 1 }] };
    const fuzzy = (p: PromptDef, input: string) => {
      const r = matchAnswer(p, input);
      return r.kind === 'accept' ? r.fuzzy : r.kind;
    };
    expect(fuzzy(cheese, 'cheddar')).toBe(false);
    expect(fuzzy(cheese, 'Cheddar cheese')).toBe(false);
    expect(fuzzy(cheese, 'Chedar')).toBe(true);
    expect(fuzzy(cheese, 'Chedar cheese')).toBe(true);
    expect(fuzzy(film, 'Toy Story (1995)')).toBe(false);
    expect(fuzzy(film, 'Toy Stroy 1995')).toBe(true);
  });
});

describe('place words', () => {
  const bridges: PromptDef = {
    id: 'test-bridges',
    category: 'geography',
    text: 'Name a famous bridge.',
    answers: [
      { answer: 'Sydney Harbour Bridge', tier: 1 },
      { answer: 'Tower Bridge', tier: 1 },
      { answer: 'Brooklyn Bridge', tier: 1 },
      { answer: 'Rialto', tier: 2 },
      { answer: 'Bridge of Sighs', tier: 2 },
    ],
    traps: [{ answer: 'Big Ben', reason: 'A clock tower, not a bridge.' }],
  } as unknown as PromptDef;
  const mountains: PromptDef = {
    id: 'test-mountains',
    category: 'geography',
    text: 'Name a famous mountain.',
    answers: [
      { answer: 'Mount Everest', tier: 1 },
      { answer: 'Kilimanjaro', tier: 1 },
      { answer: 'Mount Kosciuszko', tier: 1 },
    ],
  } as unknown as PromptDef;
  const lakes: PromptDef = {
    id: 'test-lakes',
    category: 'geography',
    text: 'Name a lake or waterfall.',
    answers: [
      { answer: 'Lake Victoria', tier: 1 },
      { answer: 'Loch Ness', tier: 1 },
      { answer: 'Victoria Falls', tier: 2 },
    ],
  } as unknown as PromptDef;
  const accepted = (p: PromptDef, input: string) => {
    const r = matchAnswer(p, input);
    return r.kind === 'accept' ? r.answer.answer : r.kind;
  };

  it('accepts an answer without its place word', () => {
    expect(accepted(bridges, 'Sydney Harbour')).toBe('Sydney Harbour Bridge');
    expect(accepted(bridges, 'Tower')).toBe('Tower Bridge');
    expect(accepted(bridges, 'brooklyn')).toBe('Brooklyn Bridge');
    expect(accepted(bridges, 'Sighs')).toBe('Bridge of Sighs');
    expect(accepted(mountains, 'Everest')).toBe('Mount Everest');
    expect(accepted(mountains, 'Kosciuszko')).toBe('Mount Kosciuszko');
    expect(accepted(lakes, 'Ness')).toBe('Loch Ness');
  });
  it('accepts an answer with a place word the bank leaves out', () => {
    expect(accepted(bridges, 'Rialto Bridge')).toBe('Rialto');
    expect(accepted(mountains, 'Mount Kilimanjaro')).toBe('Kilimanjaro');
    expect(accepted(mountains, 'Mt Kilimanjaro')).toBe('Kilimanjaro');
    expect(accepted(mountains, 'Mt Everest')).toBe('Mount Everest');
  });
  it('never lets a shorter reading steal or blur another answer', () => {
    // "Victoria" could be Lake Victoria or Victoria Falls: like any shared name, it goes to the better known.
    expect(accepted(lakes, 'Victoria')).toBe('Lake Victoria');
    expect(accepted(lakes, 'Victoria Falls')).toBe('Victoria Falls');
    expect(matchAnswer(bridges, 'Big Ben').kind).toBe('trap');
    // A typo of a whole name is still read as that name, not as a shortened one.
    expect(accepted(bridges, 'Sydny Harbour Bridge')).toBe('Sydney Harbour Bridge');
  });
  it('leaves questions that are not about places alone', () => {
    const sea: PromptDef = {
      id: 'test-sea-creatures',
      category: 'nature',
      text: 'Name a creature that lives in the sea.',
      answers: [{ answer: 'Sea lion', tier: 1 }],
    } as unknown as PromptDef;
    expect(accepted(sea, 'Lion')).toBe('reject');
  });
});

describe('trials, battles and spoken short forms', () => {
  const trials: PromptDef = {
    id: 'test-trials',
    category: 'history',
    text: 'Name a famous trial.',
    answers: [
      { answer: 'Salem Witch Trials', tier: 1 },
      { answer: 'Nuremberg Trials', tier: 1 },
      { answer: 'Scopes Trial', aliases: ['Scopes Monkey Trial'], tier: 2 },
    ],
  } as unknown as PromptDef;
  const battles: PromptDef = {
    id: 'test-battles',
    category: 'history',
    text: 'Name a historic battle.',
    answers: [
      { answer: 'Battle of Hastings', tier: 1 },
      { answer: 'Battle of Waterloo', tier: 1 },
      { answer: 'Siege of Troy', tier: 2 },
    ],
  } as unknown as PromptDef;
  const songs: PromptDef = {
    id: 'test-songs',
    category: 'culture',
    text: 'Name a pop song.',
    answers: [
      { answer: 'I Wanna Dance with Somebody', tier: 2 },
      { answer: "Gonna Make You Sweat", tier: 3 },
    ],
  } as unknown as PromptDef;
  const said = (p: PromptDef, input: string) => {
    const r = matchAnswer(p, input);
    return r.kind === 'accept' ? r.answer.answer : r.kind;
  };

  it('accepts a trial or battle without the word', () => {
    expect(said(trials, 'Salem witch')).toBe('Salem Witch Trials');
    expect(said(trials, 'Nuremberg')).toBe('Nuremberg Trials');
    expect(said(trials, 'Scopes monkey')).toBe('Scopes Trial');
    expect(said(battles, 'Hastings')).toBe('Battle of Hastings');
    expect(said(battles, 'Troy')).toBe('Siege of Troy');
  });

  it('treats want to and wanna as one', () => {
    expect(said(songs, 'I want to dance with somebody')).toBe('I Wanna Dance with Somebody');
    expect(said(songs, 'Going to make you sweat')).toBe('Gonna Make You Sweat');
  });
});
