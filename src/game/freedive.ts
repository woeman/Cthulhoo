// The Free Dive: an endless, clockless descent for looking at things. Nothing here
// counts towards the career. This file holds what the Free Dive knows (its zones,
// its creatures and what they whisper) and the small pure rules the screen leans
// on, so they can be tested without a browser. The drawing is in
// src/render/freedive-ink.ts and the screen in src/screens/freedive.ts.
//
// Every fact a creature whispers is true. The wording is ours.

import { loadFreeDive, saveFreeDive, type FreeDiveKept } from './storage';

export type CreatureKind = 'herald' | 'seadragon' | 'nautilus' | 'sprats' | 'moray' | 'angler' | 'alarm' | 'siphonophore' | 'vampire' | 'gulper';

export interface Creature {
  id: CreatureKind;
  name: string;
  /** What it is, plainly: shown in the bestiary once met. */
  truly: string;
  zone: number;
  /** Relative chance of an encounter within its zone. */
  weight: number;
  hostile?: boolean;
  /** What it says. Hostile ones say it as they come. */
  whispers: string[];
}

export interface Ornament {
  kind: 'kelp-arch' | 'kelp' | 'shafts' | 'fan' | 'brain' | 'urchin' | 'school' | 'bubbles' | 'jelly' | 'chain' | 'lily' | 'snow' | 'lanterns' | 'ribbon';
  /** Encounters per 100 m. */
  per100: number;
  /** Depth band within the zone where it appears, as 0..1 of the zone. */
  from?: number;
  to?: number;
}

export interface Zone {
  n: number;
  name: string;
  /** A line shown under the name as the zone opens. */
  epigraph: string;
  top: number;
  bottom: number;
  /** Built and playable in this preview. */
  built: boolean;
  ornaments: Ornament[];
}

export const ZONE_SPAN = 1000;
/** Hand-built zones run to here; past it the deep shuffles what it has. */
export const BUILT_TO = 10_000;

/** The ten zones of the plan. Only the first two are built in the preview. */
export const ZONES: Zone[] = [
  {
    n: 1,
    name: 'The Kelp Cathedral',
    epigraph: 'Light comes down in ruled lines, as if someone were still drawing it.',
    top: 0,
    bottom: 1000,
    built: true,
    ornaments: [
      { kind: 'shafts', per100: 3, from: 0, to: 0.35 },
      { kind: 'kelp-arch', per100: 1.3, from: 0, to: 0.7 },
      { kind: 'kelp', per100: 2.6, from: 0, to: 0.85 },
      { kind: 'school', per100: 1.4, from: 0, to: 0.6 },
      { kind: 'bubbles', per100: 3 },
      { kind: 'fan', per100: 1.8, from: 0.2 },
      { kind: 'brain', per100: 1.6, from: 0.25 },
      { kind: 'urchin', per100: 1.2, from: 0.3 },
      { kind: 'ribbon', per100: 0.8, from: 0.5 },
    ],
  },
  {
    n: 2,
    name: 'The Lantern Fields',
    epigraph: 'Below the last of the sun, everything that lives has learned to make its own.',
    top: 1000,
    bottom: 2000,
    built: true,
    ornaments: [
      { kind: 'snow', per100: 5 },
      { kind: 'jelly', per100: 4.2 },
      { kind: 'chain', per100: 1.2 },
      { kind: 'lily', per100: 2.4, from: 0.15 },
      { kind: 'lanterns', per100: 2 },
      { kind: 'fan', per100: 0.8, to: 0.3 },
    ],
  },
  { n: 3, name: 'The Glass Orchards', epigraph: 'Sponges grown from silica, older than any tree, ringing faintly when touched.', top: 2000, bottom: 3000, built: false, ornaments: [] },
  { n: 4, name: 'The Whale-Fall Chapels', epigraph: 'Where a whale comes down, the dark eats at one table for decades.', top: 3000, bottom: 4000, built: false, ornaments: [] },
  { n: 5, name: 'The Brine Lakes', epigraph: 'Lakes at the bottom of the sea, with shores, and waves, and nothing that swims in them twice.', top: 4000, bottom: 5000, built: false, ornaments: [] },
  { n: 6, name: 'The Black Chimneys', epigraph: 'Smoke that is hotter than boiling, and does not boil, because of the weight above it.', top: 5000, bottom: 6000, built: false, ornaments: [] },
  { n: 7, name: 'The Cyclopean Stair', epigraph: 'Steps too tall for any foot, going down, wet with fog that should not be here.', top: 6000, bottom: 7000, built: false, ornaments: [] },
  { n: 8, name: 'Beneath the Floor', epigraph: 'The Drowned City was the bottom. You are below the bottom.', top: 7000, bottom: 8000, built: false, ornaments: [] },
  { n: 9, name: 'The Choir Below Choirs', epigraph: 'Something is singing your name in a key that has not been invented.', top: 8000, bottom: 9000, built: false, ornaments: [] },
  { n: 10, name: 'Where the Sleeper Dreams of You', epigraph: 'It is not asleep. It is only very far away, and coming closer the way a tide does.', top: 9000, bottom: 10_000, built: false, ornaments: [] },
];

export const BUILT_ZONES = ZONES.filter((z) => z.built);

export const CREATURES: Creature[] = [
  // The Kelp Cathedral
  {
    id: 'herald',
    name: 'The Glass Herald',
    truly: 'A comb jelly. It makes no rainbow of its own: rows of beating hairs break the light that falls on it.',
    zone: 1,
    weight: 3,
    whispers: [
      'I am not shining. I am only beating, and your light breaks on me.',
      'Eight rows of little oars, and not one of them has ever stopped.',
      'Some of my kind eat their own kind. We are very clear about it.',
    ],
  },
  {
    id: 'seadragon',
    name: 'The Weed Bishop',
    truly: 'A leafy seadragon. The fathers carry the eggs on their tails until they hatch.',
    zone: 1,
    weight: 2,
    whispers: [
      'My husband carried our children on his tail. I carried only the shape of the weeds.',
      'I do not swim. I am drifted, and I agree with the drift.',
    ],
  },
  {
    id: 'nautilus',
    name: 'The Chambered Abbot',
    truly: 'A nautilus. Its family has kept the same coiled shell for about five hundred million years.',
    zone: 1,
    weight: 2,
    whispers: [
      'I have kept this shell for five hundred million years. How long have you kept your face?',
      'I live in the last room of my house. All the others are full of air and my old selves.',
      'Ninety arms, and not one sucker among them. I hold on by wanting.',
    ],
  },
  {
    id: 'sprats',
    name: 'The Sprat Choir',
    truly: 'A school of herring. At night they talk to each other by letting bubbles out from behind.',
    zone: 1,
    weight: 3,
    whispers: [
      'We speak in bubbles, at night, from the end you do not listen to.',
      'One of us is afraid, and so all of us turn. That is what a school is.',
    ],
  },
  {
    id: 'moray',
    name: 'The Moray Abbess',
    truly: 'A moray eel. Behind its jaws is a second set, which shoots forward to drag prey down its throat.',
    zone: 1,
    weight: 1,
    hostile: true,
    whispers: ['I have a second mouth behind my first. It comes forward to fetch you.'],
  },
  // The Lantern Fields
  {
    id: 'angler',
    name: 'The Lamplighter',
    truly: 'A deep-sea anglerfish. In some kinds the tiny male bites the female and fuses to her for life.',
    zone: 2,
    weight: 3,
    whispers: [
      'My husband found me in the dark and became part of me. I do not remember his face. I have it somewhere.',
      'The light on my brow is not mine. It is full of bacteria, and they are very patient.',
      'Swim to the lamp. Everything does.',
    ],
  },
  {
    id: 'alarm',
    name: 'The Unwed Bell',
    truly: 'Atolla, the alarm jellyfish. When something bites it, it spins a ring of blue light to call in something bigger.',
    zone: 2,
    weight: 3,
    whispers: [
      'When I am eaten I scream in light, so that something larger comes for the one eating me.',
      'I have never been alone. I have only been waiting for the second mouth.',
    ],
  },
  {
    id: 'siphonophore',
    name: 'The Long Procession',
    truly: 'A siphonophore: not one animal but a colony of many, strung into one hunting line that can outreach a blue whale.',
    zone: 2,
    weight: 2,
    whispers: [
      'I am not one animal. I am a town that agreed to swim.',
      'Some of us eat, some of us swim, some of us only sting. None of us remembers voting.',
    ],
  },
  {
    id: 'vampire',
    name: 'The Cloak That Feeds on Snow',
    truly: 'The vampire squid. Despite the name it drinks no blood: it eats marine snow, the drift of dead things from above.',
    zone: 2,
    weight: 2,
    whispers: [
      'They named me for blood. I eat only what falls: the dead, snowing.',
      'When I am frightened I turn myself inside out and become a cathedral of spines.',
    ],
  },
  {
    id: 'gulper',
    name: 'The Hollow Jaw',
    truly: 'A gulper eel. Its hinged mouth is far bigger than the rest of it, and opens like a net.',
    zone: 2,
    weight: 1,
    hostile: true,
    whispers: ['My mouth is larger than I am. Imagine what that means for you.'],
  },
];

/** Things the dark says with no creature near. True, every one. */
export const AMBIENT_WHISPERS: string[] = [
  'Red is the first colour the sea takes from you. A little way down, blood runs black.',
  'Three in every four animals in the open sea can make their own light. They are not doing it for you.',
  'Sound goes four times faster through water than through air. You will hear it long before it arrives.',
  'Half the breath in your lungs was made by something drifting near the surface, too small to see.',
  'At a thousand metres there is a channel where whale song does not fade. It crosses oceans and is not answered.',
  'Down here the weight of the sea would press a foam cup down to the size of a thimble.',
  'Most of the deep has never been looked at by anything with a name.',
  'Snow falls here all the time. It is made of everything that died above you.',
];

/** What the deep says when a dive has gone on a long time. */
export const LONG_DIVE_LINES = [
  'You have been down a long while. Up there, someone has left a light on for you.',
  'The deep is tired of being looked at. Go up, little lamp. It will still be here.',
];

export const HOSTILE_LINES = {
  below: { warn: 'Something beneath you has opened. Rise.', escaped: 'It closes on water.', caught: 'It tasted you, and let you go.' },
  above: { warn: 'Something has uncoiled above you. Dive.', escaped: 'It strikes the place you were.', caught: 'It dragged you up into the light, and spat you out.' },
};

export const TENTACLE_LINES = {
  warn: 'The water thickens. Something is reaching.',
  offer: 'It is offering. Touch it, and be taken deeper.',
  declined: 'It withdraws, as if it will remember this.',
  grabbed: 'It has you.',
  landed: 'It let go. You were not meant to be here yet.',
};

export const zoneAt = (depth: number): Zone => {
  const i = Math.max(0, Math.floor(depth / ZONE_SPAN));
  if (i < ZONES.length) return ZONES[i];
  return ZONES[ZONES.length - 1];
};

/**
 * The built zone whose art is drawn at a depth. In the preview, past the built
 * zones the deep shuffles them by kilometre, so the run never ends.
 */
export function artZoneAt(depth: number): Zone {
  const z = zoneAt(depth);
  if (z.built && depth < z.bottom) return z;
  const k = Math.floor(depth / ZONE_SPAN);
  return BUILT_ZONES[hash(k * 7919 + 13) % BUILT_ZONES.length];
}

/** The name shown for a depth's zone: an unbuilt zone is named, but drawn from the shuffle. */
export function zoneLabel(depth: number): { name: string; epigraph: string; dreamt: boolean } {
  const z = zoneAt(depth);
  if (depth >= BUILT_TO) return { name: 'The Shuffled Deep', epigraph: 'Past ten kilometres the deep repeats itself, as dreams do, but never in order.', dreamt: true };
  if (z.built) return { name: z.name, epigraph: z.epigraph, dreamt: false };
  return { name: z.name, epigraph: `${z.epigraph} (Not yet drawn: the preview dreams the shallower zones here instead.)`, dreamt: true };
}

/**
 * Free Dive metres to the depth the shared abyss background is painted at.
 * The first zone holds the bone paper of the surface for longer and turns to
 * glowing lines as it ends; the second opens into the Gloaming's lamplight and
 * the Stygian cyan. Below, the background darkens slowly, and never reaches
 * the floor, where the great Eye would open.
 */
export function backdropDepth(m: number): number {
  const d = Math.max(0, m);
  if (d <= 1000) return d * 0.65;
  if (d <= 2000) return 650 + (d - 1000) * 1.55;
  return Math.min(6400, 2200 + (d - 2000) * 0.32);
}

// ------------------------------------------------------------ randomness

/** A small integer hash (for chunks and shuffles). */
export function hash(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/** A seeded random stream in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWeighted<T extends { weight: number }>(list: T[], r: number): T {
  const total = list.reduce((s, c) => s + c.weight, 0);
  let x = r * total;
  for (const c of list) {
    x -= c.weight;
    if (x < 0) return c;
  }
  return list[list.length - 1];
}

// ------------------------------------------------------------ the rare events

/** How rare the dangers and the gifts are, in seconds of diving. */
export const RARITY = {
  /** No hostile before this much of a dive, nor within this long of the last. */
  hostileQuiet: 75,
  /** Chance per second of a hostile once the quiet is over. */
  hostilePerSec: 1 / 110,
  tentacleQuiet: 120,
  tentaclePerSec: 1 / 150,
  /** After a tentacle lands you, nothing hostile comes for this long. */
  safeAfterDrag: 60,
  /** Seconds to get away once warned. */
  fleeSecs: 4.5,
  /** Metres to swim in that time. */
  fleeMetres: 90,
  /** Metres a hostile drags you up by, at least and at most. */
  caughtUp: [220, 420] as const,
  /** Metres a tentacle takes you down by. */
  dragDown: [500, 2000] as const,
  /** Long dives: the deep starts asking you to surface after these many minutes. */
  longMinutes: [15, 25] as const,
};

/** Whether a rare event fires this frame, given seconds since its last and a frame of dt seconds. */
export function due(sinceLast: number, quiet: number, perSec: number, dt: number, r: number): boolean {
  if (sinceLast < quiet) return false;
  return r < perSec * dt;
}

/** How far a tentacle takes you, from a random number. */
export const dragMetres = (r: number): number => Math.round(RARITY.dragDown[0] + (RARITY.dragDown[1] - RARITY.dragDown[0]) * r * r);

// ------------------------------------------------------------ what is kept

export interface Sighting {
  id: CreatureKind;
  /** Depth first met. */
  at: number;
  /** First met while deeper than the diver had ever swum unaided. */
  dragged?: boolean;
  /** Indexes of whispers heard from it. */
  heard: number[];
}

/** Record a creature met: returns the updated record and whether it was a first meeting. */
export function meet(kept: FreeDiveKept, id: CreatureKind, depth: number, whisper: number | null): { kept: FreeDiveKept; first: boolean } {
  const was = kept.met[id] as Sighting | undefined;
  const heard = new Set(was?.heard ?? []);
  if (whisper !== null) heard.add(whisper);
  const dragged = was ? was.dragged : depth > kept.swum + 1;
  const s: Sighting = { id, at: was?.at ?? Math.round(depth), heard: [...heard].sort((a, b) => a - b), ...(dragged ? { dragged: true } : {}) };
  return { kept: { ...kept, met: { ...kept.met, [id]: s } }, first: !was };
}

export function heardAmbient(kept: FreeDiveKept, i: number): FreeDiveKept {
  return kept.ambient.includes(i) ? kept : { ...kept, ambient: [...kept.ambient, i].sort((a, b) => a - b) };
}

/** A dive's end: the record moves only by a deeper dive. */
export function surfaced(kept: FreeDiveKept, deepest: number, swum: number): FreeDiveKept {
  const d = Math.round(deepest);
  return {
    ...kept,
    dives: kept.dives + 1,
    best: Math.max(kept.best, d),
    bestOn: d > kept.best ? new Date().toISOString().slice(0, 10) : kept.bestOn,
    swum: Math.max(kept.swum, Math.round(swum)),
  };
}

export const whisperCount = (kept: FreeDiveKept): number =>
  kept.ambient.length + Object.values(kept.met).reduce((s, m) => s + ((m as Sighting).heard?.length ?? 0), 0);

export const totalWhispers = (): number => AMBIENT_WHISPERS.length + CREATURES.reduce((s, c) => s + c.whispers.length, 0);

export { loadFreeDive, saveFreeDive, type FreeDiveKept };
