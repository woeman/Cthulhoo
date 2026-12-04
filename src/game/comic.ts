// Chapter I of Will's comic of The Call of Cthulhu (H. P. Lovecraft, 1928,
// public domain): "The Horror in Clay", pages 00 to 08, from his lettering
// proof 5 (words from script v2). The panels live in public/archive/ch1/.
// Page 00 surfaces the first time the game is opened; each later page
// surfaces when a Free Dive first reaches its depth (page 3 at 3,000 m).
//
// Lettering positions are as the proof has them: a caption's x, y is its top
// left in % of the panel and w its width in px on a 720 px panel; a bubble's
// x, y is its centre ('gap' = in the gap below the panel) and t its tail tip.

export interface Panel {
  id: string;
  w: number;
  h: number;
  /** Drawn without words: a shorter gap above it. */
  silent?: boolean;
}

export interface Letter {
  k: 'cap' | 'say' | 'big';
  p: string;
  x?: number;
  y: number | 'gap';
  w?: number;
  t?: [number, number];
  jag?: boolean;
  /** A caption in another voice (Chapter II: the old prisoner's legend). */
  v?: 'castro';
  /** A 'big' set in still dark ink on paper, not glowing. */
  ink?: boolean;
  /** A 'big' over part of the panel: its width in %, and its type as panel width / f. */
  bw?: number;
  f?: number;
  /** A 'big' broken into lines. */
  lines?: string[];
  s: string;
}

export interface ComicPage {
  id: string;
  /** 0 to 8 is Chapter I, 9 to 17 Chapter II. */
  n: number;
  /** Free Dive metres at which it surfaces (page 00 comes on the first open). */
  at: number;
  panels: Panel[];
}

const P: Array<[string, number, number, 1?]> = [
  ['00-1', 1024, 1536], ['00-2', 1024, 1536], ['00-3', 1024, 1536],
  ['01-1', 996, 419], ['01-2', 996, 471], ['01-3', 996, 600],
  ['02-1', 996, 475], ['02-2', 1080, 720], ['02-3', 996, 483, 1],
  ['03-1', 1000, 569], ['03-2', 1000, 369], ['03-3', 1024, 1536],
  ['04-1', 998, 353, 1], ['04-2', 998, 1153],
  ['05-1', 1080, 720], ['05-2', 1080, 720], ['05-3', 1024, 1024],
  ['06-1', 1080, 720], ['06-2', 1024, 1536], ['06-3', 1024, 646],
  ['07-1', 1080, 720], ['07-2', 1024, 1536], ['07-3', 1024, 1536],
  ['08-1', 1080, 720], ['08-2', 1080, 720], ['08-3', 1024, 1536],
];

export const CH1_LETTERS: Letter[] = [
  { k: 'cap', p: '00-1', x: 14, y: 11, w: 500, s: 'The most merciful thing in the world, I think, is the inability of the human mind to correlate all its contents.' },
  { k: 'cap', p: '00-2', x: 14, y: 12, w: 500, s: 'We live on a placid island of ignorance in the midst of black seas of infinity, and it was not meant that we should voyage far.' },
  { k: 'cap', p: '00-3', x: 14, y: 33, w: 500, s: 'Some day the piecing together of dissociated knowledge will open up such terrifying vistas of reality…' },
  { k: 'cap', p: '01-1', x: 47, y: -15, w: 350, s: 'My knowledge of the thing began in the winter of 1926–27 with the death of my grand-uncle George Gammell Angell.' },
  { k: 'cap', p: '01-2', x: 46, y: -12, w: 370, s: 'Beneath the clay were several sheets in Professor Angell’s fine, impatient hand. The first gave me the name of the man who had made it.' },
  { k: 'cap', p: '01-3', x: 44, y: 86, w: 390, s: 'My somewhat extravagant imagination yielded simultaneous pictures of an octopus, a dragon, and a human caricature.' },
  { k: 'cap', p: '02-1', x: 3, y: 4, w: 360, s: '1 March 1925. A thin, dark young man of neurotic and excited aspect called on my grand-uncle, bearing a clay tablet still damp and fresh.' },
  { k: 'say', p: '02-2', x: 22, y: 3, w: 220, t: [29, 33], s: 'Professor Angell? I hoped you might read something for me.' },
  { k: 'say', p: '02-2', x: 76, y: 16, w: 200, t: [70, 32], s: 'Come in. The light’s better by the window.' },
  { k: 'say', p: '03-1', x: 36, y: 9, w: 300, t: [60, 19], s: 'This clay is barely dry. What can a reader of old inscriptions tell you about something so new?' },
  { k: 'say', p: '03-2', x: 58, y: 'gap', w: 300, s: 'It is new, indeed, for I made it last night in a dream of strange cities;' },
  { k: 'say', p: '03-3', x: 52, y: 29, w: 300, t: [47, 46], s: 'and dreams are older than brooding Tyre, or the contemplative Sphinx, or garden-girdled Babylon.' },
  { k: 'cap', p: '04-2', x: 4, y: 3, w: 340, s: 'Great Cyclopean cities of titan blocks and sky-flung monoliths, all dripping with green ooze and sinister with latent horror.' },
  { k: 'cap', p: '04-2', x: 50, y: 42, w: 320, s: 'From some undetermined point below had come a voice that was not a voice.' },
  { k: 'cap', p: '05-1', x: 4, y: 5, w: 390, s: '…a chaotic sensation which only fancy could transmute into sound…' },
  { k: 'big', p: '05-1', y: 47, s: 'CTHULHU FHTAGN' },
  { k: 'cap', p: '05-2', x: 3, y: 3, w: 390, s: 'This verbal jumble was the key to the recollection which excited and disturbed Professor Angell.' },
  { k: 'say', p: '05-2', x: 78, y: 20, w: 200, t: [65, 43], s: 'Say that again. Where did you hear those words?' },
  { k: 'say', p: '05-3', x: 26, y: 8, w: 230, t: [51, 25], s: 'Have you ever belonged to any society? Any cult?' },
  { k: 'say', p: '05-3', x: 17, y: 25, w: 150, t: [21, 35], s: 'None, sir. I only dream.' },
  { k: 'cap', p: '06-1', x: 3, y: 4, w: 380, s: 'Wilcox came every day after that, and every day he had dreamed again.' },
  { k: 'cap', p: '06-2', x: 8, y: 5, w: 450, s: '…always some terrible Cyclopean vista of dark and dripping stone, with a subterrene voice or intelligence shouting monotonously…' },
  { k: 'cap', p: '06-3', x: 8, y: -12, w: 480, s: 'The two sounds most frequently repeated are those rendered by the letters “Cthulhu” and “R’lyeh”.' },
  { k: 'cap', p: '07-1', x: 4, y: 6, w: 420, s: 'On March 23d, the manuscript continued, Wilcox failed to appear.' },
  { k: 'cap', p: '07-2', x: 5, y: 4, w: 420, s: '…stricken with an obscure sort of fever and taken to the home of his family in Waterman Street.' },
  { k: 'say', p: '07-2', x: 30, y: 28, w: 140, t: [24, 45], jag: true, s: 'It walks— it’s walking—' },
  { k: 'cap', p: '07-3', x: 12, y: 84, w: 430, s: '…a gigantic thing “miles high” which walked or lumbered about.' },
  { k: 'cap', p: '08-1', x: 3, y: 4, w: 420, s: 'On April 2nd at about 3 p.m. every trace of Wilcox’s malady suddenly ceased.' },
  { k: 'say', p: '08-1', x: 42, y: 33, w: 190, t: [28, 44], s: 'I don’t remember any of it, sir.' },
  { k: 'cap', p: '08-2', x: 4, y: 2, w: 440, s: 'My grand-uncle had not stopped at Wilcox. He had asked his friends what they dreamed, and he had kept the newspapers.' },
  { k: 'cap', p: '08-3', x: 10, y: 6, w: 440, s: 'Between March 23rd and April 2nd, poets and artists far from Providence had dreamed the same city. Not all of them woke.' },
];

// Chapter II, "The Tale of Inspector Legrasse", pages 09 to 17, from his lettering
// proof 1 (words from script v1). The panels live in public/archive/ch2/.
const P2: Array<[string, number, number, 1?]> = [
  ['09-1', 1080, 720], ['09-2', 1080, 720], ['09-3', 1024, 1024],
  ['10-1', 1024, 1536], ['10-2', 1080, 720], ['10-3', 1080, 720],
  ['11-1', 1080, 720], ['11-2', 1024, 1536], ['11-3', 1024, 1024],
  ['12-1', 1080, 720], ['12-2', 1024, 1536], ['12-3', 1080, 720],
  ['13-1', 1080, 720], ['13-2', 1024, 1024], ['13-3', 1080, 720],
  ['14-1', 1024, 1536], ['14-2', 1080, 720], ['14-3', 1024, 1024],
  ['15-1', 1080, 720], ['15-2', 1080, 720], ['15-3', 1024, 1536],
  ['16-1', 1024, 1536], ['16-2', 1080, 720], ['16-3', 1080, 720],
  ['17-1', 1080, 720], ['17-2', 1080, 720], ['17-3', 1024, 1536],
];

const CHANT = ['Ph’nglui mglw’nafh', 'Cthulhu R’lyeh', 'wgah’nagl fhtagn.'];

export const CH2_LETTERS: Letter[] = [
  { k: 'cap', p: '09-1', x: 3, y: 4, w: 360, s: 'St. Louis, 1908. The annual meeting of the American Archaeological Society.' },
  { k: 'cap', p: '09-1', x: 52, y: 6, w: 330, s: 'Once before, it appears, Professor Angell had seen the hellish outlines of the nameless monstrosity…' },
  { k: 'cap', p: '09-2', x: 3, y: 4, w: 400, s: 'His name was John Raymond Legrasse, and he was by profession an Inspector of Police.' },
  { k: 'cap', p: '09-3', x: 2, y: 101, w: 430, s: '…a grotesque, repulsive, and apparently very ancient stone statuette whose origin he was at a loss to determine.' },
  { k: 'say', p: '09-3', x: 26, y: -10, w: 190, t: [50, 8], s: 'We took it in a raid, in the swamps south of New Orleans.' },
  { k: 'say', p: '09-3', x: 79, y: -9, w: 150, s: 'Can any of you tell me what it is?' },
  { k: 'cap', p: '10-1', x: 5, y: 2, w: 420, s: 'Its vast, awesome, and incalculable age was unmistakable;' },
  { k: 'cap', p: '10-1', x: 6, y: 85, w: 520, s: 'yet not one link did it shew with any known type of art belonging to civilisation’s youth—or indeed to any other time.' },
  { k: 'cap', p: '10-2', x: 3, y: 101, w: 440, s: '…one man in that gathering who suspected a touch of bizarre familiarity in the monstrous shape and writing…' },
  { k: 'say', p: '10-2', x: 72, y: -9, w: 230, t: [42, 17], s: 'I have seen its like once before. High up on the West Greenland coast.' },
  { k: 'cap', p: '10-3', x: 3, y: 4, w: 420, s: '…around which they danced when the aurora leaped high over the ice cliffs.' },
  { k: 'cap', p: '11-1', x: 25, y: 4, w: 420, s: 'There then followed an exhaustive comparison of details, and a moment of really awed silence…' },
  { k: 'big', p: '11-2', y: 51, f: 30, ink: true, x: 4, bw: 43, lines: CHANT, s: CHANT.join(' ') },
  { k: 'big', p: '11-2', y: 51, f: 30, ink: true, x: 53, bw: 43, lines: CHANT, s: CHANT.join(' ') },
  { k: 'cap', p: '11-3', x: 3, y: -9, w: 400, s: 'This text, as given, ran something like this:' },
  { k: 'say', p: '11-3', x: 22, y: 15, w: 150, t: [47, 30], s: 'In his house at R’lyeh dead Cthulhu waits dreaming.' },
  { k: 'cap', p: '12-1', x: 3, y: 4, w: 520, s: 'On November 1st, 1907, there had come to the New Orleans police a frantic summons from the swamp and lagoon country to the south.' },
  { k: 'cap', p: '12-2', x: 6, y: 4, w: 480, s: '…for miles splashed on in silence through the terrible cypress woods where day never came.' },
  { k: 'cap', p: '12-3', x: 50, y: 4, w: 340, s: '…each one of the cowed squatters refused point-blank to advance another inch toward the scene of unholy worship.' },
  { k: 'cap', p: '13-1', x: 3, y: 3, w: 420, s: 'Only poetry or madness could do justice to the noises heard by Legrasse’s men…' },
  { k: 'cap', p: '13-2', x: 10, y: 8, w: 480, s: 'There were legends of a hidden lake unglimpsed by mortal sight, in which dwelt a huge, formless white polypous thing with luminous eyes;' },
  { k: 'cap', p: '13-3', x: 3, y: 3, w: 470, s: '…from what seemed a well-drilled chorus of hoarse voices would rise in sing-song chant that hideous phrase or ritual:' },
  { k: 'big', p: '13-3', y: 80, f: 24, lines: ['Ph’nglui mglw’nafh Cthulhu', 'R’lyeh wgah’nagl fhtagn.'], s: 'Ph’nglui mglw’nafh Cthulhu R’lyeh wgah’nagl fhtagn.' },
  { k: 'cap', p: '14-1', x: 6, y: 3, w: 480, s: '…stood a great granite monolith some eight feet in height; on top of which, incongruous with its diminutiveness, rested the noxious carven statuette.' },
  { k: 'cap', p: '14-2', x: 56, y: 75, w: 310, s: 'Four of them reeled, one fainted, and two were shaken into a frantic cry which the mad cacophony of the orgy fortunately deadened.' },
  { k: 'cap', p: '14-3', x: 6, y: 3, w: 430, s: 'One of the men, an excitable Spaniard named Joseph D. Galvez, fancied he saw more.' },
  { k: 'cap', p: '14-3', x: 42, y: 70, w: 390, s: '…of the faint beating of great wings, and of a glimpse of shining eyes and a mountainous white bulk beyond the remotest trees.' },
  { k: 'cap', p: '15-1', x: 3, y: 3, w: 420, s: 'For five minutes the resultant din and chaos were beyond description.' },
  { k: 'cap', p: '15-2', x: 3, y: -13, w: 440, s: 'What the police did learn came mostly from one immensely aged prisoner named Castro.' },
  { k: 'say', p: '15-2', x: 82, y: 56, w: 150, t: [48, 36], s: 'We worship the Great Old Ones, who lived ages before there were any men,' },
  { k: 'say', p: '15-2', x: 84, y: 'gap', w: 150, s: 'and who came to the young world out of the sky.' },
  { k: 'cap', p: '15-3', x: 6, y: 3, w: 460, v: 'castro', s: 'They all lay in stone houses in Their great city of R’lyeh, preserved by the spells of mighty Cthulhu…' },
  { k: 'cap', p: '15-3', x: 38, y: 16, w: 380, v: 'castro', s: 'Some day he would call, when the stars were ready…' },
  { k: 'cap', p: '16-1', x: 14, y: 13, w: 440, v: 'castro', s: 'That is not dead which can eternal lie,' },
  { k: 'cap', p: '16-1', x: 20, y: 79, w: 440, v: 'castro', s: 'And with strange aeons even death may die.' },
  { k: 'cap', p: '16-2', x: 2, y: 45, w: 185, s: 'I thought young Wilcox had heard of the cult somehow, and had been imposing on my uncle.' },
  { k: 'cap', p: '16-2', x: 56, y: 79, w: 310, s: '…I made a trip to Providence to see the sculptor and give him the rebuke I thought proper…' },
  { k: 'say', p: '16-3', x: 53, y: 21, w: 180, t: [23, 30], s: 'Its geometry was all wrong. And always, from underground, the calling.' },
  { k: 'cap', p: '16-3', x: 40, y: 55, w: 300, s: '…the ceaseless, half-mental calling from underground: “Cthulhu fhtagn”, “Cthulhu fhtagn”.' },
  { k: 'cap', p: '17-1', x: 10, y: 3, w: 520, s: 'I visited New Orleans, talked with Legrasse and others of that old-time raiding-party, saw the frightful image…' },
  { k: 'cap', p: '17-2', x: 30, y: 3, w: 440, s: 'One thing I began to suspect, and which I now fear I know, is that my uncle’s death was far from natural.' },
  { k: 'cap', p: '17-3', x: 5, y: 3, w: 480, s: 'I think Professor Angell died because he knew too much, or because he was likely to learn too much.' },
  { k: 'cap', p: '17-3', x: 8, y: 13, w: 470, s: 'Whether I shall go as he did remains to be seen, for I have learned much now.' },
];

export const CH1_PAGES: ComicPage[] = Array.from({ length: 9 }, (_, n) => ({
  id: `coc-1-${String(n).padStart(2, '0')}`,
  n,
  at: n * 1000,
  panels: P.filter(([id]) => id.startsWith(`0${n}-`)).map(([id, w, h, silent]) => ({ id, w, h, ...(silent ? { silent: true } : {}) })),
}));

export const CH2_PAGES: ComicPage[] = Array.from({ length: 9 }, (_, i) => {
  const n = i + 9;
  const nn = String(n).padStart(2, '0');
  return {
    id: `coc-2-${nn}`,
    n,
    at: n * 1000,
    panels: P2.filter(([id]) => id.startsWith(`${nn}-`)).map(([id, w, h, silent]) => ({ id, w, h, ...(silent ? { silent: true } : {}) })),
  };
});

/** Every page of the comic so far, in the order the deep gives them back. */
export const ALL_PAGES: ComicPage[] = [...CH1_PAGES, ...CH2_PAGES];

/** Which chapter a page belongs to: its numeral. */
export const chapterOf = (p: ComicPage): 'I' | 'II' => (p.n >= 9 ? 'II' : 'I');

export const panelSrc = (id: string) => `archive/${Number(id.slice(0, 2)) >= 9 ? 'ch2' : 'ch1'}/p${id}.webp`;

/** Pages a Free Dive to this depth brings up that have not surfaced yet. */
export function pagesSurfacing(depth: number, have: readonly string[]): ComicPage[] {
  return ALL_PAGES.filter((p) => p.n > 0 && depth >= p.at && !have.includes(p.id));
}
