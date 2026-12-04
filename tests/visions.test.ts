import { describe, expect, it } from 'vitest';
import { RULES, VISIONS, visionDue, type VisionState } from '../src/ui/visions';
import { ALL_PAGES, CH2_LETTERS, CH2_PAGES, pagesSurfacing, panelSrc } from '../src/game/comic';

const base = (o: Partial<VisionState> = {}): VisionState => ({ start: 0, last: 0, shown: 0, taps: 0, first: false, often: false, ...o });

describe('visions', () => {
  it('waits for the game to settle, keeps them apart and stops at a few a visit', () => {
    expect(visionDue(base(), RULES.settle - 1, 0)).toBe(false);
    expect(visionDue(base(), RULES.settle, 0)).toBe(true);
    expect(visionDue(base({ last: 10_000, shown: 1 }), 10_000 + RULES.gap - 1, 0)).toBe(false);
    expect(visionDue(base({ last: 10_000, shown: 1 }), 10_000 + RULES.gap, 0)).toBe(true);
    expect(visionDue(base({ shown: RULES.most }), 10 * RULES.gap, 0)).toBe(false);
  });

  it('is rare: most taps bring nothing', () => {
    expect(visionDue(base(), 60_000, RULES.chance + 0.001)).toBe(false);
  });

  it('brings one early on the first visit since they arrived', () => {
    expect(visionDue(base({ first: true, taps: RULES.firstBy }), 60_000, 0.99)).toBe(true);
    expect(visionDue(base({ first: true, taps: 2 }), 60_000, 0.99)).toBe(false);
  });

  it('uses only Chapter II panels that exist', () => {
    const ids = new Set(CH2_PAGES.flatMap((p) => p.panels.map((pn) => pn.id)));
    for (const v of VISIONS) {
      expect(ids.has(v.id), v.id).toBe(true);
      expect(panelSrc(v.id)).toBe(`archive/ch2/p${v.id}.webp`);
    }
  });
});

describe('Chapter II in the Archive', () => {
  it('has pages 09 to 17, each at its own thousand metres, after Chapter I', () => {
    expect(CH2_PAGES.map((p) => p.n)).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect(CH2_PAGES.every((p) => p.at === p.n * 1000 && p.panels.length === 3)).toBe(true);
    expect(new Set(ALL_PAGES.map((p) => p.id)).size).toBe(ALL_PAGES.length);
    expect(panelSrc('05-1')).toBe('archive/ch1/p05-1.webp');
  });

  it('letters only panels it has', () => {
    const ids = new Set(CH2_PAGES.flatMap((p) => p.panels.map((pn) => pn.id)));
    for (const l of CH2_LETTERS) expect(ids.has(l.p), l.p).toBe(true);
  });

  it('brings Chapter II up in a Free Dive past 9,000 m', () => {
    const have = ALL_PAGES.filter((p) => p.n < 9).map((p) => p.id);
    expect(pagesSurfacing(9500, have).map((p) => p.id)).toEqual(['coc-2-09']);
  });
});
