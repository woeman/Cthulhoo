import { describe, expect, it } from 'vitest';
import { AMBIENT_WHISPERS, BUILT_ZONES, CREATURES, ZONES, artZoneAt, backdropDepth, dragMetres, due, meet, surfaced, totalWhispers, whisperCount, zoneLabel } from '../src/game/freedive';
import type { FreeDiveKept } from '../src/game/storage';

const empty = (): FreeDiveKept => ({ best: 0, bestOn: null, swum: 0, dives: 0, met: {}, ambient: [], pages: [] });

describe('Free Dive', () => {
  it('has ten zones of a kilometre each, the first two built', () => {
    expect(ZONES).toHaveLength(10);
    ZONES.forEach((z, i) => expect([z.top, z.bottom]).toEqual([i * 1000, (i + 1) * 1000]));
    expect(BUILT_ZONES.map((z) => z.n)).toEqual([1, 2]);
  });

  it('draws only built zones, at any depth', () => {
    for (const d of [0, 999, 1000, 2500, 7300, 25_000]) expect(artZoneAt(d).built).toBe(true);
    expect(zoneLabel(500).dreamt).toBe(false);
    expect(zoneLabel(3500).dreamt).toBe(true);
  });

  it('keeps the backdrop rising with depth and short of the Eye at the floor', () => {
    let last = -1;
    for (let d = 0; d < 40_000; d += 250) {
      const b = backdropDepth(d);
      expect(b).toBeGreaterThanOrEqual(last);
      expect(b).toBeLessThan(6650);
      last = b;
    }
  });

  it('gives every zone a hostile and some who only talk', () => {
    for (const z of BUILT_ZONES) {
      const here = CREATURES.filter((c) => c.zone === z.n);
      expect(here.some((c) => c.hostile)).toBe(true);
      expect(here.filter((c) => !c.hostile).length).toBeGreaterThanOrEqual(3);
    }
    expect(totalWhispers()).toBe(AMBIENT_WHISPERS.length + CREATURES.reduce((s, c) => s + c.whispers.length, 0));
  });

  it('drags you down 500 to 2,000 m', () => {
    expect(dragMetres(0)).toBe(500);
    expect(dragMetres(0.999999)).toBe(2000);
  });

  it('keeps the rare things quiet at first', () => {
    expect(due(10, 75, 1, 1, 0)).toBe(false);
    expect(due(80, 75, 1 / 100, 1, 0.005)).toBe(true);
    expect(due(80, 75, 1 / 100, 1, 0.5)).toBe(false);
  });

  it('marks a creature first met below the swum record as dragged', () => {
    let k = { ...empty(), swum: 600 };
    k = meet(k, 'angler', 1500, 0).kept;
    expect(k.met.angler.dragged).toBe(true);
    k = meet(k, 'herald', 300, 1).kept;
    expect(k.met.herald.dragged).toBeUndefined();
    k = meet(k, 'herald', 320, 2).kept;
    expect(k.met.herald.heard).toEqual([1, 2]);
    expect(k.met.herald.at).toBe(300);
    expect(whisperCount(k)).toBe(3);
  });

  it('moves the record only on a deeper dive', () => {
    let k = surfaced(empty(), 1200, 1200);
    expect(k.best).toBe(1200);
    k = surfaced(k, 800, 800);
    expect([k.best, k.dives, k.swum]).toEqual([1200, 2, 1200]);
  });
});
