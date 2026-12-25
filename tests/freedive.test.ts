import { describe, expect, it } from 'vitest';
import { AMBIENT_WHISPERS, BUILT_TO, BUILT_ZONES, CREATURES, HAZARD_LINES, HOSTILE_LINES, REEF_AT, ZONES, oracleLine, artZoneAt, backdropDepth, dragMetres, due, meet, mutationAt, patchAt, pressureAt, surfaced, totalWhispers, whisperCount, zoneLabel } from '../src/game/freedive';
import type { FreeDiveKept } from '../src/game/storage';

const empty = (): FreeDiveKept => ({ best: 0, bestOn: null, swum: 0, dives: 0, met: {}, ambient: [], pages: [] });

describe('Free Dive', () => {
  it('has sixteen zones of a kilometre each, all built, the reef at 10 km among them', () => {
    expect(ZONES).toHaveLength(16);
    ZONES.forEach((z, i) => expect([z.top, z.bottom, z.n]).toEqual([i * 1000, (i + 1) * 1000, i + 1]));
    expect(BUILT_ZONES.map((z) => z.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(REEF_AT).toBe(10_000);
    expect(BUILT_TO).toBe(16_000);
  });

  it('gives each zone below the city its own sound, hazard and colours', () => {
    const below = ZONES.filter((z) => z.top >= REEF_AT);
    expect(below).toHaveLength(6);
    expect(new Set(below.map((z) => z.voice)).size).toBe(6);
    expect(new Set(below.map((z) => z.hazard)).size).toBe(6);
    for (const z of below) {
      expect(HAZARD_LINES[z.hazard!].warn).toBeTruthy();
      expect(HAZARD_LINES[z.hazard!].ok).toBeTruthy();
      expect(CREATURES.some((c) => c.zone === z.n && c.oracle)).toBe(true);
    }
    expect(new Set(below.map((z) => mutationAt(z.top + 500).hue)).size).toBe(6);
  });

  it('tells of other days, giving the past away and only the first letter of what is to come', () => {
    expect(oracleLine('Name a moon of Jupiter.', 'Callisto', -1)).toBe('Yesterday the surface was asked: Name a moon of Jupiter. Almost no one thought of Callisto. I did.');
    const ahead = oracleLine('Name a moon of Jupiter?', 'callisto', 3);
    expect(ahead).toContain('In three days the surface will be asked: Name a moon of Jupiter.');
    expect(ahead).toContain('begins with C');
    expect(ahead).not.toMatch(/callisto/i);
    expect(oracleLine('Q', 'A', 1)).toMatch(/^Tomorrow/);
    expect(oracleLine('Q', 'A', -9)).toMatch(/^Nine days ago/);
  });

  it('gives every creature a unique id and the hostiles below the city a way to come', () => {
    expect(new Set(CREATURES.map((c) => c.id)).size).toBe(CREATURES.length);
    for (const c of CREATURES.filter((x) => x.zone > 10 && x.hostile)) expect(c.attack).toBeTruthy();
  });

  it('draws only built zones, at any depth', () => {
    for (const d of [0, 999, 1000, 2500, 7300, 12_500, 25_000]) expect(artZoneAt(d).built).toBe(true);
    expect(zoneLabel(500).dreamt).toBe(false);
    expect(zoneLabel(3500).dreamt).toBe(false);
    expect(zoneLabel(14_500)).toMatchObject({ name: 'The Hush', dreamt: false });
    expect(zoneLabel(16_500).dreamt).toBe(true);
  });

  it('names the deep past 16 km differently, kilometre by kilometre', () => {
    const names = new Set<string>();
    for (let km = 16; km < 66; km++) names.add(zoneLabel(km * 1000 + 500).name);
    expect(names.size).toBeGreaterThan(30);
  });

  it('gets heavier and stranger with depth, but never stuck', () => {
    expect(pressureAt(0)).toBe(1);
    expect(pressureAt(10_000)).toBeLessThan(pressureAt(2000));
    expect(pressureAt(500_000)).toBeGreaterThanOrEqual(0.3);
    expect(patchAt(1000)).toEqual({ thick: false, current: 0 });
    let patches = 0;
    for (let d = 2500; d < 40_000; d += 400) if (patchAt(d).thick || patchAt(d).current) patches++;
    expect(patches).toBeGreaterThan(10);
    expect(mutationAt(3000).intensity).toBe(0);
    expect(mutationAt(30_000).intensity).toBeGreaterThan(mutationAt(12_000).intensity);
  });

  it('has words for every way of being attacked', () => {
    for (const c of CREATURES.filter((x) => x.hostile)) expect(HOSTILE_LINES[c.attack ?? 'above'].warn).toBeTruthy();
  });

  it('keeps the backdrop rising through the named zones, wandering after, and always short of the Eye', () => {
    let last = -1;
    for (let d = 0; d < 80_000; d += 250) {
      const b = backdropDepth(d);
      if (d <= 10_000) expect(b).toBeGreaterThanOrEqual(last);
      expect(b).toBeLessThan(6650);
      expect(b).toBeGreaterThan(d > 10_000 ? 2000 : -1);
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

  it('counts the reef crossing and a subsequent deeper swim as the same dive', () => {
    const reef = surfaced({ ...empty(), pages: ['page-10'] }, 10_041, 9_600);
    expect([reef.best, reef.swum, reef.dives]).toEqual([10_041, 9_600, 1]);
    expect(surfaced(reef, 10_041, 9_600, true)).toEqual(reef);
    const deeper = surfaced(reef, 12_000, 9_600, true);
    expect([deeper.best, deeper.swum, deeper.dives]).toEqual([12_000, 9_600, 1]);
    expect(deeper.pages).toEqual(['page-10']);
    expect(surfaced(deeper, 500, 500).dives).toBe(2);
  });
});
