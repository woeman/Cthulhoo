import { describe, expect, it } from 'vitest';
import { STORY, STORY_VOICES, buildStory, gateOpen, gateWords, storyFacts, storyNote, storyProgress, type StoryFacts } from '../src/game/story';
import { PLACEHOLDER_THEME } from '../src/game/theme';

const facts = (f: Partial<StoryFacts> = {}): StoryFacts => ({ career: 0, streak: 0, dives: 0, relics: 0, ...f });

const SMALL = buildStory({
  id: 'small',
  title: 'The Wire File',
  unit: { one: 'wire', many: 'wires' },
  fragments: [
    { id: 'a', at: { dives: 1 }, title: 'A', text: ['one'] },
    { id: 'b', at: { career: 1000 }, title: 'B', voice: 'wire', text: ['two STOP'] },
    { id: 'c', at: { streak: 7 }, title: 'C', voice: 'hand', text: 'three' },
    { id: 'd', at: { career: 5000, relics: 2 }, title: 'D', text: ['four'], hint: 'something rare' },
  ],
});

describe('buildStory', () => {
  it('leaves out a fragment with no id, no words or no gate, and a repeated id', () => {
    const s = buildStory({
      fragments: [
        { id: 'ok', at: { career: 10 }, text: ['x'] },
        { id: 'ok', at: { career: 20 }, text: ['again'] },
        { id: '', at: { career: 10 }, text: ['x'] },
        { id: 'no-gate', text: ['x'] },
        { id: 'empty-gate', at: {}, text: ['x'] },
        { id: 'zero-gate', at: { career: 0 }, text: ['x'] },
        { id: 'no-words', at: { career: 10 }, text: ['  '] },
        'nonsense',
      ],
    });
    expect(s.fragments.map((f) => f.id)).toEqual(['ok']);
    expect(s.fragments[0].text).toEqual(['x']);
  });

  it('falls back to sensible names, and an unknown voice to the log', () => {
    const s = buildStory({ fragments: [{ id: 'x', at: { dives: 1 }, voice: 'shout', text: ['x'] }] });
    expect(s.title).toBe('The Recovered Log');
    expect(s.unit).toEqual({ one: 'page', many: 'pages' });
    expect(s.fragments[0].voice).toBe('log');
    expect(buildStory(null).fragments).toEqual([]);
  });
});

describe('gates', () => {
  it('needs every key given', () => {
    expect(gateOpen({ career: 5000, relics: 2 }, facts({ career: 9000, relics: 1 }))).toBe(false);
    expect(gateOpen({ career: 5000, relics: 2 }, facts({ career: 5000, relics: 2 }))).toBe(true);
  });

  it('says what a sealed fragment waits for', () => {
    expect(gateWords({ career: 15000 })).toBe('15,000 m of career depth');
    expect(gateWords({ dives: 1 })).toBe('your first dive');
    expect(gateWords({ streak: 7 })).toBe('a lantern lit for 7 days');
    expect(gateWords({ career: 5000, relics: 1 })).toBe('5,000 m of career depth and your first relic');
  });

  it('reads the deepest and longest a career has been, so nothing found is taken back', () => {
    expect(storyFacts({ best: 9000, bestStreak: 12, daysPlayed: 20 }, 3)).toEqual({ career: 9000, streak: 12, dives: 20, relics: 3 });
  });
});

describe('storyProgress', () => {
  it('finds nothing for a new diver and points at the first dive', () => {
    const p = storyProgress(SMALL, facts());
    expect(p.found).toEqual([]);
    expect(p.total).toBe(4);
    expect(storyNote(SMALL, p)).toBe('The first wire waits for your first dive');
  });

  it('keeps the story order and the folio of each fragment', () => {
    const p = storyProgress(SMALL, facts({ dives: 3, career: 800, streak: 7 }));
    expect(p.found.map((x) => [x.fragment.id, x.folio])).toEqual([
      ['a', 1],
      ['c', 3],
    ]);
    expect(p.next).toEqual({ folio: 2, waits: '1,000 m of career depth' });
  });

  it('counts the unread, and tells of a fragment only once', () => {
    const f = facts({ dives: 3, career: 1200, streak: 7 });
    const first = storyProgress(SMALL, f);
    expect(first.unread).toBe(3);
    expect(first.fresh.map((x) => x.fragment.id)).toEqual(['a', 'b', 'c']);
    const later = storyProgress(SMALL, f, ['a'], ['a', 'b', 'gone-from-the-story']);
    expect(later.unread).toBe(2);
    expect(later.fresh.map((x) => x.fragment.id)).toEqual(['c']);
    expect(storyNote(SMALL, later)).toBe('3 of 4 wires · 2 unread');
  });

  it('uses a fragment’s own hint, and has no next once all is found', () => {
    const nearly = storyProgress(SMALL, facts({ dives: 3, career: 6000, streak: 7, relics: 1 }));
    expect(nearly.next).toEqual({ folio: 4, waits: 'something rare' });
    const all = storyProgress(SMALL, facts({ dives: 3, career: 6000, streak: 7, relics: 2 }), ['a', 'b', 'c', 'd']);
    expect(all.next).toBeNull();
    expect(storyNote(SMALL, all)).toBe('4 of 4 wires');
  });
});

describe('the story the game ships with', () => {
  it('is whole: every fragment has a gate, words, a title and a known voice', () => {
    expect(STORY.fragments.length).toBeGreaterThanOrEqual(12);
    for (const f of STORY.fragments) {
      expect(f.title).not.toBe('Untitled');
      expect(f.found).not.toBe('');
      expect(STORY_VOICES).toContain(f.voice);
    }
  });

  it('gives a first-day diver something, and its depths are in order', () => {
    expect(storyProgress(STORY, facts({ dives: 1, career: 1 })).found.length).toBeGreaterThanOrEqual(1);
    const depths = STORY.fragments.map((f) => f.at.career).filter((d): d is number => d !== undefined);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
  });

  it('keeps the house rules: no exclamation marks and no borrowed names', () => {
    const words = STORY.fragments.flatMap((f) => [f.title, f.found, f.note, ...f.text]).join('\n');
    expect(words).not.toMatch(/!/);
    expect(words).not.toMatch(/cthulhu|r'?lyeh|necronomicon|lovecraft|dagon|shoggoth/i);
  });

  it('places a page at a career milestone only where the milestone is', () => {
    const marks = new Set(PLACEHOLDER_THEME.career.milestones.map((m) => m.depth));
    for (const f of STORY.fragments) if (f.at.career !== undefined && f.at.career >= 1000) expect(marks.has(f.at.career), f.id).toBe(true);
  });
});
