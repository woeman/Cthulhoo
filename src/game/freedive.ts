// The Free Dive: an endless, clockless descent for looking at things. Nothing here
// counts towards the career. This file holds what the Free Dive knows (its zones,
// its creatures and what they whisper) and the small pure rules the screen leans
// on, so they can be tested without a browser. The drawing is in
// src/render/freedive-ink.ts and the screen in src/screens/freedive.ts.
//
// Every fact a creature whispers is true. The wording is ours.

import { loadFreeDive, saveFreeDive, type FreeDiveKept } from './storage';

export type CreatureKind =
  | 'herald' | 'seadragon' | 'nautilus' | 'sprats' | 'moray' | 'angler' | 'alarm' | 'siphonophore' | 'vampire' | 'gulper'
  | 'shrimps' | 'barreleye' | 'dumbo' | 'dragonfish'
  | 'osedax' | 'hagfish' | 'isopod' | 'sleeper'
  | 'brittlestar' | 'seapig' | 'tripod' | 'brine'
  | 'yeti' | 'pompeii' | 'scalyfoot' | 'ember'
  | 'snailfish' | 'amphipod' | 'xeno' | 'keeper'
  | 'chicken' | 'orphanlure' | 'steeple' | 'pavement'
  | 'hymnal' | 'listener' | 'mirroreel' | 'cantor'
  | 'finger' | 'watchers' | 'lastdiver' | 'tide'
  | 'cuttle' | 'mantis' | 'pyrosome' | 'hatchet' | 'giantsquid' | 'oarfish'
  | 'faceless' | 'ghostshark' | 'bellman' | 'cradle' | 'puppet' | 'echo';

/** How a hostile comes for you: a head from above, a mouth from below, or a ring of teeth closing from every side. */
export type Attack = 'above' | 'below' | 'ring';

export interface Creature {
  id: CreatureKind;
  name: string;
  /** What it is, plainly: shown in the bestiary once met. */
  truly: string;
  zone: number;
  /** Relative chance of an encounter within its zone. */
  weight: number;
  hostile?: boolean;
  attack?: Attack;
  /** What it says. Hostile ones say it as they come. */
  whispers: string[];
}

export interface Ornament {
  kind:
    | 'kelp-arch' | 'kelp' | 'shafts' | 'fan' | 'brain' | 'urchin' | 'school' | 'bubbles' | 'jelly' | 'chain' | 'lily' | 'snow' | 'lanterns' | 'ribbon'
    | 'sponge' | 'glasstree' | 'ribs' | 'vertebrae' | 'bonefield' | 'lake' | 'mussels' | 'mist' | 'chimney' | 'tubeworms' | 'shimmer'
    | 'stair' | 'monolith' | 'roots' | 'slab' | 'crack' | 'pipes' | 'rings' | 'mandala' | 'watcher' | 'tendril' | 'motes'
    | 'reef' | 'coldreef';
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

/** The ten zones, all built. Past 10,000 m the deep shuffles them. */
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
      { kind: 'reef', per100: 1.6, from: 0.12, to: 0.9 },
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
      { kind: 'coldreef', per100: 1.4, from: 0.2 },
    ],
  },
  {
    n: 3,
    name: 'The Glass Orchards',
    epigraph: 'Sponges grown from silica, older than any tree, ringing faintly when touched.',
    top: 2000,
    bottom: 3000,
    built: true,
    ornaments: [
      { kind: 'snow', per100: 4 },
      { kind: 'sponge', per100: 3.2 },
      { kind: 'glasstree', per100: 2.6 },
      { kind: 'jelly', per100: 1, to: 0.3 },
      { kind: 'coldreef', per100: 0.9, to: 0.6 },
      { kind: 'lanterns', per100: 1 },
    ],
  },
  {
    n: 4,
    name: 'The Whale-Fall Chapels',
    epigraph: 'Where a whale comes down, the dark eats at one table for decades.',
    top: 3000,
    bottom: 4000,
    built: true,
    ornaments: [
      { kind: 'snow', per100: 5 },
      { kind: 'ribs', per100: 1.3 },
      { kind: 'vertebrae', per100: 1.6 },
      { kind: 'bonefield', per100: 2.4 },
      { kind: 'lanterns', per100: 0.8 },
    ],
  },
  {
    n: 5,
    name: 'The Brine Lakes',
    epigraph: 'Lakes at the bottom of the sea, with shores, and waves, and nothing that swims in them twice.',
    top: 4000,
    bottom: 5000,
    built: true,
    ornaments: [
      { kind: 'snow', per100: 3 },
      { kind: 'lake', per100: 0.9 },
      { kind: 'mussels', per100: 2.8 },
      { kind: 'mist', per100: 2.2 },
      { kind: 'bubbles', per100: 1.2 },
    ],
  },
  {
    n: 6,
    name: 'The Black Chimneys',
    epigraph: 'Smoke that is hotter than boiling, and does not boil, because of the weight above it.',
    top: 5000,
    bottom: 6000,
    built: true,
    ornaments: [
      { kind: 'chimney', per100: 2.4 },
      { kind: 'tubeworms', per100: 2.6 },
      { kind: 'shimmer', per100: 2 },
      { kind: 'bubbles', per100: 1.5 },
    ],
  },
  {
    n: 7,
    name: 'The Cyclopean Stair',
    epigraph: 'Steps too tall for any foot, going down, wet with fog that should not be here.',
    top: 6000,
    bottom: 7000,
    built: true,
    ornaments: [
      { kind: 'stair', per100: 1.2 },
      { kind: 'monolith', per100: 2.4 },
      { kind: 'mist', per100: 3 },
      { kind: 'snow', per100: 2 },
    ],
  },
  {
    n: 8,
    name: 'Beneath the Floor',
    epigraph: 'The Drowned City was the bottom. You are below the bottom.',
    top: 7000,
    bottom: 8000,
    built: true,
    ornaments: [
      { kind: 'roots', per100: 1.6 },
      { kind: 'slab', per100: 2.8 },
      { kind: 'crack', per100: 1.2 },
      { kind: 'watcher', per100: 0.8, from: 0.5 },
      { kind: 'motes', per100: 3 },
    ],
  },
  {
    n: 9,
    name: 'The Choir Below Choirs',
    epigraph: 'Something is singing your name in a key that has not been invented.',
    top: 8000,
    bottom: 9000,
    built: true,
    ornaments: [
      { kind: 'pipes', per100: 2 },
      { kind: 'rings', per100: 2.4 },
      { kind: 'mandala', per100: 1 },
      { kind: 'watcher', per100: 1.2 },
      { kind: 'motes', per100: 3 },
    ],
  },
  {
    n: 10,
    name: 'Where the Sleeper Dreams of You',
    epigraph: 'It is not asleep. It is only very far away, and coming closer the way a tide does.',
    top: 9000,
    bottom: 10_000,
    built: true,
    ornaments: [
      { kind: 'tendril', per100: 1.6 },
      { kind: 'watcher', per100: 2.6 },
      { kind: 'motes', per100: 5 },
      { kind: 'mandala', per100: 0.6 },
      { kind: 'crack', per100: 0.6 },
    ],
  },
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
    attack: 'above',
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
    attack: 'below',
    whispers: ['My mouth is larger than I am. Imagine what that means for you.'],
  },
  // The Glass Orchards
  {
    id: 'shrimps',
    name: 'The Married Prisoners',
    truly: 'A pair of sponge shrimps. They swim into a glass sponge when small, grow too big to leave, and live out their lives inside it together.',
    zone: 3,
    weight: 3,
    whispers: ['We came in when we were small. Now we are too large for the door, and we have each other, and the glass.', 'The bars of our house were grown, not built. We hear them ring when the current turns.'],
  },
  {
    id: 'barreleye',
    name: 'The Glass-Headed Watcher',
    truly: 'A barreleye fish. Its head is a clear dome, and its tube-shaped eyes turn inside it to look straight up, or forward.',
    zone: 3,
    weight: 3,
    whispers: ['My skull is a window. I look up through it, all day, at nothing, in case.', 'You think those two marks on my face are eyes. They are where I smell you.'],
  },
  {
    id: 'dumbo',
    name: 'The Small Ghost With Ears',
    truly: 'A dumbo octopus. It flaps two ear-like fins to swim, and lives deeper than any other octopus known.',
    zone: 3,
    weight: 2,
    whispers: ['I swallow my food whole. I have never needed to chew anything I loved.', 'I live deeper than any of my kind. They stopped following me a long way up.'],
  },
  {
    id: 'dragonfish',
    name: 'The Red-Lamp Hunter',
    truly: 'A black dragonfish. It shines a red light most deep-sea animals cannot see, and hunts by it, unseen.',
    zone: 3,
    weight: 1,
    hostile: true,
    attack: 'above',
    whispers: ['I see you by a red light you cannot see. You have been lit for some time.'],
  },
  // The Whale-Fall Chapels
  {
    id: 'osedax',
    name: 'The Bone Flowers',
    truly: 'Osedax, bone-eating worms. They have no mouth and no gut; they bore into whale bones with acid and feed through roots.',
    zone: 4,
    weight: 3,
    whispers: ['We have no mouths. We have roots, and we put them into what is left of you.', 'Every one of us you can see is a mother. The fathers are tiny, and live inside us.'],
  },
  {
    id: 'hagfish',
    name: 'The Slime Saint',
    truly: 'A hagfish. Grabbed, it fills the water with buckets of slime in seconds, then ties itself in a knot to wipe itself clean.',
    zone: 4,
    weight: 3,
    whispers: ['Hold me, and I will fill your mouth with slime until you let go. Then I will tie myself in a knot and leave.', 'I have a skull and hardly a spine at all. I have been like this for three hundred million years.'],
  },
  {
    id: 'isopod',
    name: 'The Patient Pilgrim',
    truly: 'A giant isopod, a woodlouse the size of a cat. One kept in an aquarium in Japan went five years without eating.',
    zone: 4,
    weight: 2,
    whispers: ['I ate once, five years ago. I am not hungry yet. I am only waiting for you to stop moving.', 'I am the woodlouse from under your stone, grown in the dark to the size of a cat.'],
  },
  {
    id: 'sleeper',
    name: 'The Four-Hundred-Year Mouth',
    truly: 'A sleeper shark. Its cousin, the Greenland shark, can live for about four hundred years, slow and always hungry.',
    zone: 4,
    weight: 1,
    hostile: true,
    attack: 'below',
    whispers: ['I was born before your oldest building. I am slow, and I am still hungry.'],
  },
  // The Brine Lakes
  {
    id: 'brittlestar',
    name: 'The Five-Armed Listener',
    truly: 'A brittle star. Some kinds have no eyes but sense light with the whole surface of their bodies.',
    zone: 5,
    weight: 3,
    whispers: ['I have no eyes. I am all eye. Every part of me knows where you are.', 'Lose an arm, and I grow it back. Lose me, and the arm does not grow back a me.'],
  },
  {
    id: 'seapig',
    name: 'The Grazing Herd',
    truly: 'Sea pigs: deep-sea sea cucumbers that walk the floor in herds on tube feet, eating mud. Small crabs ride underneath them.',
    zone: 5,
    weight: 3,
    whispers: ['We walk in herds and eat the floor. The floor is mostly the dead.', 'A crab rides under each of us. We have never asked it why.'],
  },
  {
    id: 'tripod',
    name: 'The One Who Stands',
    truly: 'A tripod fish. It stands still on three long fin rays, facing into the current, and waits for food to drift into it.',
    zone: 5,
    weight: 2,
    whispers: ['I stand on three stilts facing the dark and wait. Something always comes.', 'I am both male and female. When I find no one, I am enough.'],
  },
  {
    id: 'brine',
    name: 'The Lake That Keeps',
    truly: 'A brine pool. Its water is so salty and starved of oxygen that animals swimming in are stunned or killed, and kept perfectly.',
    zone: 5,
    weight: 1,
    hostile: true,
    attack: 'below',
    whispers: ['Whatever swims into me is kept forever, pickled and perfect. I have kept every one.'],
  },
  // The Black Chimneys
  {
    id: 'yeti',
    name: 'The Furred Gardener',
    truly: 'A yeti crab. It grows bacteria in the hair on its arms, waves them over the vents to feed them, then eats them.',
    zone: 6,
    weight: 3,
    whispers: ['I keep a garden in my fur. I dance for it. Then I eat it.', 'No one knew of me until two thousand and five. I knew of you.'],
  },
  {
    id: 'pompeii',
    name: 'The Worm in the Fire',
    truly: 'A Pompeii worm, one of the most heat-tolerant animals known. It lives in tubes on the chimneys, its tail in scalding water.',
    zone: 6,
    weight: 3,
    whispers: ['My tail is in water hot enough to cook you. My head is in water cool enough to drink. I am fine.', 'I wear a fleece of bacteria. It wears me back.'],
  },
  {
    id: 'scalyfoot',
    name: 'The Iron-Footed',
    truly: 'The scaly-foot snail. It builds its shell and the scales of its foot from iron minerals: the only animal known to do so.',
    zone: 6,
    weight: 2,
    whispers: ['I made myself armour out of iron, because of what lives here.', 'A magnet would pull me off the wall. Please do not bring a magnet.'],
  },
  {
    id: 'ember',
    name: 'The Ember Maw',
    truly: 'Not an animal: the mouth of a black smoker, where vent water reaches about 400 degrees and still does not boil.',
    zone: 6,
    weight: 1,
    hostile: true,
    attack: 'ring',
    whispers: ['My breath is hot enough to melt lead, and it does not boil, because of the weight of the sea on it.'],
  },
  // The Cyclopean Stair
  {
    id: 'snailfish',
    name: 'The Pale Unfinished',
    truly: 'A hadal snailfish, the deepest fish ever filmed alive, at about 8,300 m. Its skull is not fully hardened; the pressure holds it together.',
    zone: 7,
    weight: 3,
    whispers: ['My bones are not finished. The weight of the sea holds me together, as a hand holds water.', 'Bring me up, and I come apart in your hands.'],
  },
  {
    id: 'amphipod',
    name: 'The Giant of the Trench',
    truly: 'A supergiant amphipod: a beach-hopper relative that grows to about 34 cm in the deep trenches.',
    zone: 7,
    weight: 3,
    whispers: ['Up there my kind hop in your seaweed, the size of a fingernail. Down here I am the size of your forearm.', 'We arrive in hundreds at anything that falls. We are very quick.'],
  },
  {
    id: 'xeno',
    name: 'The One Cell',
    truly: 'A xenophyophore: a single living cell that can grow as big as a hand, building itself a house of mud and grit.',
    zone: 7,
    weight: 2,
    whispers: ['I am one cell. One. As big as your hand. Think what that means about everything you are made of.', 'I build my body from the dust of the dead, and I keep their metals.'],
  },
  {
    id: 'keeper',
    name: 'The Keeper of the Stair',
    truly: 'A shape on the steps, never seen whole. What it said was true: at these depths the sea presses about 700 times harder than air.',
    zone: 7,
    weight: 1,
    hostile: true,
    attack: 'above',
    whispers: ['Here the sea presses with the weight of a small car on every fingernail. Let me add mine.'],
  },
  // Beneath the Floor
  {
    id: 'chicken',
    name: 'The Headless Dancer',
    truly: 'Enypniastes, a swimming sea cucumber nicknamed the headless chicken monster. You can see its gut through its body.',
    zone: 8,
    weight: 3,
    whispers: ['You can see my insides from where you are. I can see yours too.', 'I walk the floor, and when I am afraid I lift off and swim, and glow.'],
  },
  {
    id: 'orphanlure',
    name: 'The Lure With No Fish',
    truly: 'Not known to science. It looks like an anglerfish lure with nothing behind it. What it said is true: the oldest deep-sea water has not touched air for about a thousand years.',
    zone: 8,
    weight: 3,
    whispers: ['Some of the water around you has not touched the air for a thousand years. It remembers the air. It does not miss it.', 'Follow the light. There is nothing behind it. There never was.'],
  },
  {
    id: 'steeple',
    name: 'The Inverted Steeple',
    truly: 'Not known to science: a tower that hangs point-down and breathes. What it said is true: the deepest sea is over two kilometres deeper than Everest is tall.',
    zone: 8,
    weight: 2,
    whispers: ['Put your tallest mountain in the deepest trench, and two kilometres of sea would close over its peak.', 'I was a church once, the right way up. Then the city sank, and I kept going.'],
  },
  {
    id: 'pavement',
    name: 'The Mouth Beneath the Pavement',
    truly: 'Not known to science. A ring of teeth in the underside of the Drowned City. What it said is true: more than three million shipwrecks lie on the sea floor.',
    zone: 8,
    weight: 1,
    hostile: true,
    attack: 'ring',
    whispers: ['Three million ships are lying on the floor above me. I have eaten the sailors of none of them. I was waiting for you.'],
  },
  // The Choir Below Choirs
  {
    id: 'hymnal',
    name: 'The Hymnal',
    truly: 'Not known to science: a turning wheel of light that sings. What it said is true: in the deep sound channel a whale can be heard a thousand kilometres away.',
    zone: 9,
    weight: 3,
    whispers: ['A whale can sing in one ocean and be heard a thousand kilometres away. I sing back. They never answer.', 'In nineteen ninety-seven the whole Pacific heard one sound. It was only ice. That time.'],
  },
  {
    id: 'listener',
    name: 'The Many-Ringed Listener',
    truly: 'Not known to science: rings within rings, all empty, all turned towards you. What it said is true: most of the deep floor has never been mapped in detail.',
    zone: 9,
    weight: 3,
    whispers: ['The surface of the moon is mapped better than this floor. No one has looked here. Except me. At you.', 'I am all ears. I was all eyes once, but I closed them.'],
  },
  {
    id: 'mirroreel',
    name: 'The Mirror Eel',
    truly: 'Not known to science: an eel that is always its own reflection. What it said is true: a spoonful of seawater holds tens of millions of viruses.',
    zone: 9,
    weight: 2,
    whispers: ['A spoonful of the sea holds tens of millions of viruses. You have swallowed some. They are mostly kind.', 'There are two of me. Only one of us is real. We take turns.'],
  },
  {
    id: 'cantor',
    name: 'The Cantor',
    truly: 'Not known to science: a long throat that sings from above. What it said is true: sperm whales sleep upright in short naps, hanging in the water.',
    zone: 9,
    weight: 1,
    hostile: true,
    attack: 'above',
    whispers: ['The whales sleep standing up in the water, like the drowned. I sing to them. Now I sing to you.'],
  },
  // Where the Sleeper Dreams of You
  {
    id: 'finger',
    name: 'The Dreamer’s Finger',
    truly: 'Never seen whole: the very tip of something far too big. What it said is true: some deep-sea corals have been alive for over four thousand years.',
    zone: 10,
    weight: 3,
    whispers: ['There are corals down here four thousand years old. To me they are seedlings.', 'This is only the tip of me. Do not try to see the rest. You would need to be further away than the moon.'],
  },
  {
    id: 'watchers',
    name: 'The Watchers',
    truly: 'Rings that hang in the dark in pairs, turning to follow you. What they said is true: most deep-sea species have never been named.',
    zone: 10,
    weight: 3,
    whispers: ['Most of us have never been named. You may name us. We will name you back.', 'We are not eyes. We are where eyes would be, if it wanted to see you. It does not need to.'],
  },
  {
    id: 'lastdiver',
    name: 'The Last Diver',
    truly: 'An empty diving helmet that swims on its own. What it said is true: a plastic bag has been found at the bottom of the Mariana Trench, almost 11 km down.',
    zone: 10,
    weight: 2,
    whispers: ['Someone dropped a plastic bag, and it sank eleven kilometres, to the very bottom. I followed it down. I was looking for you.', 'I came down to see the floor, as you did. Look at me now.'],
  },
  {
    id: 'tide',
    name: 'The Tide That Breathes In',
    truly: 'Not a creature: the deep itself, inhaling. What it said is true: the sea absorbs about a quarter of the carbon dioxide people release.',
    zone: 10,
    weight: 1,
    hostile: true,
    attack: 'ring',
    whispers: ['I breathe in a quarter of everything you breathe out. Now I am breathing in you.'],
  },
  {
    id: 'cuttle',
    name: 'The Walking Flame',
    truly: 'A flamboyant cuttlefish. It walks on the sea floor on its arms and fins, and waves of colour run over its skin. Its flesh is poisonous.',
    zone: 1,
    weight: 2,
    whispers: ['I do not swim. I walk, like you did once, before you came down here.', 'Every colour on me is a word. You are standing in the middle of a sentence.'],
  },
  {
    id: 'mantis',
    name: 'The Little Hammer',
    truly: 'A peacock mantis shrimp. Its club strikes about as fast as a bullet leaves a pistol, and its eyes see kinds of light no human ever will.',
    zone: 1,
    weight: 2,
    whispers: ['I can break the glass of your mask with one blow. I am choosing not to.', 'I see colours you have no names for. You are one of them.'],
  },
  {
    id: 'pyrosome',
    name: 'The Burning Sleeve',
    truly: 'A pyrosome: one tube made of thousands of tiny animals, glowing when anything touches it. Some grow long enough for a diver to swim inside.',
    zone: 2,
    weight: 2,
    whispers: ['We are thousands, and we are one, and we are glad you came. Touch us and we light up.', 'A diver once swam inside one of us. We did not mind. We do not mind anything.'],
  },
  {
    id: 'hatchet',
    name: 'The Silver Coin',
    truly: 'A hatchetfish. The lights on its belly copy the faint light from above, so a hunter below sees no shadow at all.',
    zone: 2,
    weight: 3,
    whispers: ['I wear the sky on my belly, so nothing below me knows I am here.', 'Look up. Do you see me? No. That is the trick.'],
  },
  {
    id: 'giantsquid',
    name: 'The Eye Like a Plate',
    truly: 'A giant squid. Its eyes are about the size of dinner plates, the largest of any animal. It was first filmed alive in the deep in 2012.',
    zone: 3,
    weight: 1,
    whispers: ['My eye is as wide as your face. It has been on you for some time.', 'For centuries they said I was a story. I let them.'],
  },
  {
    id: 'oarfish',
    name: 'The Serpent Standing Up',
    truly: 'A giant oarfish, the longest bony fish: eight metres or more. It hangs upright in the water, and it is likely where sea serpent stories come from.',
    zone: 4,
    weight: 2,
    whispers: ['I stand in the water like a word written down the page.', 'Sailors drew me with teeth and wings. I have neither. I have patience.'],
  },
  {
    id: 'faceless',
    name: 'The Faceless',
    truly: 'A faceless cusk eel. Found once in 1874, then not seen again until 2017, four kilometres down off the coast of Australia.',
    zone: 5,
    weight: 2,
    whispers: ['They lost me for a hundred and forty-three years. I was here the whole time.', 'I have no face to show you, so I borrowed yours. Do you mind?'],
  },
  {
    id: 'ghostshark',
    name: 'The Stitched Ghost',
    truly: 'A ghost shark, or chimaera. Its family parted from the sharks about four hundred million years ago, and the lines along its sides look like stitches.',
    zone: 6,
    weight: 2,
    whispers: ['I was sewn together before the first tree. The stitches have held.', 'My cousins took the sunlit water. I took this. I chose well.'],
  },
  {
    id: 'bellman',
    name: 'The Bellman',
    truly: 'Not known to science. A figure ringing a bell with no clapper. What it said is true: sound travels about four times faster in water than in air.',
    zone: 7,
    weight: 2,
    whispers: ['The bell has no tongue. You hear it anyway. That is how you know it is for you.', 'Down here a sound reaches you four times faster. Listen. It is already here.'],
  },
  {
    id: 'cradle',
    name: 'The Empty Cradle',
    truly: 'Not known to science. A cradle, rocking. What it said is true: the deep sea stays at about two to four degrees all year round.',
    zone: 8,
    weight: 2,
    whispers: ['It is always cold enough here to keep things. Nothing spoils. Nothing wakes.', 'Hush. Something is asleep in here, and it is nearly your size.'],
  },
  {
    id: 'puppet',
    name: 'The One on Strings',
    truly: 'Not known to science. A jointed shape hanging from threads that go up into the dark. What it said is true: some male anglerfish fuse to the female and live joined to her for life.',
    zone: 9,
    weight: 2,
    whispers: ['Some here join their bodies to another and never let go. I was joined to something above. I cannot see what.', 'The strings go up, and up. Do you have strings? Look.'],
  },
  {
    id: 'echo',
    name: 'Your Echo',
    truly: 'Not known to science. Your own outline, a moment behind you. What it said is true: the last of the sunlight is gone by about a thousand metres.',
    zone: 10,
    weight: 2,
    whispers: ['The sun gave up on you nine kilometres ago. I did not.', 'I am the shape you make in the dark. I will be here when you go.'],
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
  ring: { warn: 'A ring of teeth is closing round you. Swim, either way. Fast.', escaped: 'It closes on nothing, and sinks back into the dark.', caught: 'It held you, a long moment, and then spat you upward.' },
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
  // past 10 km each kilometre borrows a zone, favouring the strange deep ones
  const k = Math.floor(depth / ZONE_SPAN);
  const r = rng(hash(k * 7919 + 13));
  const pool = r() < 0.55 ? BUILT_ZONES.filter((b) => b.n >= 6) : BUILT_ZONES;
  return pool[Math.floor(r() * pool.length)];
}

/** Names for the kilometres past 10,000 m, put together by the shuffle. */
const DEEP_ADJ = ['Unlit', 'Weeping', 'Inverted', 'Hollow', 'Singing', 'Bone-White', 'Patient', 'Unnamed', 'Ninefold', 'Breathing', 'Forgotten', 'Swallowed', 'Second', 'Mouthless', 'Upturned', 'Listening'];
const DEEP_NOUN = ['Nursery', 'Cathedral', 'Orchard', 'Choir', 'Throat', 'Ossuary', 'Library', 'Garden', 'Stair', 'Mirror', 'Hymn', 'Tide', 'Cradle', 'Parish', 'Archive', 'Lung'];
const DEEP_EPI = [
  'You have been here before. It was not like this.',
  'The deep has run out of new shapes and started making them from yours.',
  'Everything here is the right way up except you.',
  'The light you brought is the only light that has ever been here, and it is being studied.',
  'Further down, the water stops pretending to be water.',
  'Something has rearranged the shallower places for you, as a gift.',
  'The pressure is the sea holding you very close.',
  'Count the rings. There is always one more than you counted.',
  'Your lamp is flickering. It is not your lamp.',
  'Nobody has come this far. Nobody has come back from further.',
  'A choir is practising. They are practising you.',
  'It is not dark here. Your eyes have simply been taken somewhere else.',
];

/** How the shuffled deep bends a kilometre: what it borrows, how it twists it, and how hard. */
export interface Mutation {
  /** 0 near 10 km, rising towards 1 by about 40 km. */
  intensity: number;
  /** Degrees the colours are turned. */
  hue: number;
  /** The plate is mirrored down its middle, like a kaleidoscope. */
  mirror: boolean;
  /** How much the drawing sways and leans. */
  warp: number;
  /** Rare: light and dark trade places. */
  negative: boolean;
  /** Pairs of empty rings that hang in the dark and turn to follow you. */
  watchers: number;
}

const CALM: Mutation = { intensity: 0, hue: 0, mirror: false, warp: 0, negative: false, watchers: 0 };

export function mutationAt(depth: number): Mutation {
  const km = Math.floor(depth / ZONE_SPAN);
  if (depth < 7000) return CALM;
  if (depth < BUILT_TO) {
    // the last three zones are already going wrong
    const k = (depth - 7000) / 3000;
    return { intensity: k * 0.35, hue: 0, mirror: false, warp: k * 0.4, negative: false, watchers: km >= 9 ? 1 : 0 };
  }
  const intensity = Math.min(1, 0.3 + (depth - BUILT_TO) / 30_000);
  const r = rng(hash(km * 104729 + 7));
  return {
    intensity,
    hue: r() < 0.25 ? 0 : Math.round(r() * 360 * Math.min(1, 0.3 + intensity)),
    mirror: r() < 0.2 + intensity * 0.4,
    warp: 0.3 + intensity * r(),
    negative: depth > 15_000 && r() < 0.08 + intensity * 0.12,
    watchers: Math.floor(r() * (1 + intensity * 4)),
  };
}

/** The name shown for a depth's zone, and whether it is the shuffled deep. */
export function zoneLabel(depth: number): { name: string; epigraph: string; dreamt: boolean } {
  const z = zoneAt(depth);
  if (depth < BUILT_TO) return { name: z.name, epigraph: z.epigraph, dreamt: false };
  const km = Math.floor(depth / ZONE_SPAN);
  const r = rng(hash(km * 31337 + 1));
  const a = DEEP_ADJ[Math.floor(r() * DEEP_ADJ.length)];
  const n = DEEP_NOUN[Math.floor(r() * DEEP_NOUN.length)];
  return { name: `The ${a} ${n}`, epigraph: DEEP_EPI[Math.floor(r() * DEEP_EPI.length)], dreamt: true };
}

/**
 * How far one swipe carries you at a depth: the pressure. 1 at the surface,
 * about 0.6 at 10 km, 0.45 at 25 km, never below 0.3, so it slows but never stops.
 */
export function pressureAt(depth: number): number {
  return Math.max(0.3, 1 / Math.pow(1 + Math.max(0, depth) / 8000, 0.65));
}

/** Patches of the deep, 400 m each: some thick (slower still), some with a current that carries you. */
export interface Patch {
  thick: boolean;
  /** Metres a second the current carries you: positive is down. */
  current: number;
}

export const PATCH_M = 400;

export function patchAt(depth: number): Patch {
  if (depth < 2500) return { thick: false, current: 0 };
  const i = Math.floor(depth / PATCH_M);
  const r = rng(hash(i * 7907 + 3));
  const roll = r();
  const deep = Math.min(1, depth / 20_000);
  if (roll < 0.12 + deep * 0.1) return { thick: true, current: 0 };
  if (roll < 0.22 + deep * 0.12) return { thick: false, current: (r() < 0.65 ? 1 : -1) * (14 + r() * 22) };
  return { thick: false, current: 0 };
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
  if (d <= 10_000) return 2200 + (d - 2000) * 0.5;
  // the shuffled deep: the backdrop wanders between the Stygian and the Abyss, never to the Eye
  return 4400 + Math.sin(d / 2300) * 1500 + Math.sin(d / 710) * 400;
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

/** The reef checkpoints a dive. Continuing that dive may deepen its record only. */
export function surfaced(kept: FreeDiveKept, deepest: number, swum: number, alreadyCounted = false): FreeDiveKept {
  const d = Math.round(deepest);
  return {
    ...kept,
    dives: kept.dives + (alreadyCounted ? 0 : 1),
    best: Math.max(kept.best, d),
    bestOn: d > kept.best ? new Date().toISOString().slice(0, 10) : kept.bestOn,
    swum: Math.max(kept.swum, Math.round(swum)),
  };
}

export const whisperCount = (kept: FreeDiveKept): number =>
  kept.ambient.length + Object.values(kept.met).reduce((s, m) => s + ((m as Sighting).heard?.length ?? 0), 0);

export const totalWhispers = (): number => AMBIENT_WHISPERS.length + CREATURES.reduce((s, c) => s + c.whispers.length, 0);

export { loadFreeDive, saveFreeDive, type FreeDiveKept };
