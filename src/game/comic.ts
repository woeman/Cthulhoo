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
  s: string;
}

export interface ComicPage {
  id: string;
  /** 0 to 8. */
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

export const CH1_PAGES: ComicPage[] = Array.from({ length: 9 }, (_, n) => ({
  id: `coc-1-${String(n).padStart(2, '0')}`,
  n,
  at: n * 1000,
  panels: P.filter(([id]) => id.startsWith(`0${n}-`)).map(([id, w, h, silent]) => ({ id, w, h, ...(silent ? { silent: true } : {}) })),
}));

export const panelSrc = (id: string) => `archive/ch1/p${id}.webp`;

/** Pages a Free Dive to this depth brings up that have not surfaced yet. */
export function pagesSurfacing(depth: number, have: readonly string[]): ComicPage[] {
  return CH1_PAGES.filter((p) => p.n > 0 && depth >= p.at && !have.includes(p.id));
}
