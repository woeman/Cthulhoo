// Shared shapes for the question bank, the theme copy and saved progress.
// The bank format is the contract with the question-bank thread (data/*.json).

export type Tier = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Refused / drowned (no answer)

/** Spellings of an answer that count, but only just: the deep takes them and says so. */
export interface LenientGroup {
  /** The spellings it covers, as the bank writes them (the answer's name or aliases). Left out: every spelling. */
  said?: string[];
  /** A remark of its own, which may show the spelling at {said}. Left out: one of the game's general remarks. */
  line?: string;
}

/** A borderline answer as it was taken: the spelling that was meant, as the bank writes it, and its own remark when it has one. */
export interface Leniency {
  said: string;
  line?: string;
}

export interface AnswerDef {
  answer: string;
  aliases?: string[];
  tier: number;
  /** Short true fact shown on the reveal, mostly for tiers 5-6. */
  lore?: string;
  /** The answer people think is clever but everyone says. Still scores its tier. */
  openSecret?: boolean;
  /**
   * A borderline answer, accepted in full with a wry word about how lenient the deep is being:
   * `true` when every spelling of it is a stretch, or the groups of spellings that are.
   */
  lenient?: true | LenientGroup[];
}

export interface TrapDef {
  answer: string;
  aliases?: string[];
  reason: string;
}

export interface PromptDef {
  id: string;
  text: string;
  category: string;
  flavor?: string;
  /** One line on what counts, e.g. "UN member states only". */
  rules?: string;
  answers: AnswerDef[];
  traps?: TrapDef[];
  decoys?: string[];
  /** Word play, where the spelling is the answer: only exact matches count, no typos or plurals. */
  exact?: boolean;
  /** A class pack's question: the pack's name, shown in place of the category's ("Finance"). */
  topic?: string;
  /** A class pack's question: its part of the syllabus ("Markets"). */
  section?: string;
  /** A class pack's question: the date its list was true, when lists date (YYYY-MM-DD). */
  asOf?: string;
  /** A class pack's question: where a dated list comes from, in a line. */
  source?: string;
}

/**
 * What the game knows of a question before its answers are fetched: its words
 * and where it is filed. The day's plan, the topics and the Logbook need no more.
 */
export type PromptMeta = Omit<PromptDef, 'answers' | 'traps' | 'decoys' | 'exact'>;

export interface BankDay {
  date: string; // YYYY-MM-DD
  prompts: string[];
}

export interface BankFile {
  prompts?: PromptDef[];
  days?: BankDay[];
}

export interface TierDef {
  tier: Exclude<Tier, 0>;
  key: string;
  name: string;
  depth: number;
  emoji: string;
  blurb: string;
  /** Reveal lines; one is picked deterministically per answer. */
  lines: string[];
  /** CSS colour used for this tier's glow. */
  color: string;
}

export type ZoneKey = 'surface' | 'twilight' | 'midnight' | 'abyss' | 'hadal' | 'floor';

export interface ZoneDef {
  key: ZoneKey;
  name: string;
  subtitle: string;
  from: number; // metres, inclusive
  to: number; // metres, exclusive
}

export interface Landmark {
  zone: string;
  from: number;
  to: number;
  name: string;
  lines: string[];
}

export interface CultRank {
  minStreak: number;
  name: string;
}

export interface ThemeCopy {
  maxDepth: number;
  promptsPerDay: number;
  secondsPerPrompt: number;
  tiers: TierDef[];
  openSecret: { name: string; emoji: string; blurb: string; lines: string[] };
  refused: {
    name: string;
    emoji: string;
    lines: { unknown: string[]; decoy: string[]; ambiguous: string[]; timeout: string[] };
  };
  zones: ZoneDef[];
  landmarks: Landmark[];
  categories: Record<string, { name: string; title: string }>;
  /** Placeholders: {day} {depth} {emoji} {landmark} {zone} {sanity} {omen} {url} */
  share: { template: string; missEmoji: string };
  howToPlay: string[];
  /** Remarks for an answer taken despite a spelling slip; each shows the right spelling where {answer} stands. */
  slips: { lines: string[] };
  /** Remarks for a borderline answer the deep takes anyway; each may show the spelling where {said} stands. */
  lenient: { lines: string[] };
  cultRanks: CultRank[];
  career: CareerCopy;
  bestiary: CreatureDef[];
}

/** A permanent depth on the career scale: once passed, you never drift back above it. */
export interface MilestoneDef {
  depth: number;
  /** "The Roofs of the Drowned City" */
  name: string;
  /** The form used in a title: "the Roofs of the Drowned City" */
  place: string;
  line: string;
}

/** Copy for lifetime depth and the Logbook. Every list is chosen from with a stable seed. */
export interface CareerCopy {
  /** "{epithet} {role} of {place}" */
  title: string;
  milestones: MilestoneDef[];
  /** The place in a title before the first milestone. */
  surfacePlace: string;
  /** Epithets by career depth: the last band whose `from` is passed. */
  epithets: Array<{ from: number; words: string[] }>;
  /** Epithets that replace the depth one: a long lantern, drifting back up, a new diver. */
  stateEpithets: { unsleeping: string[]; surfacing: string[]; newcomer: string[] };
  /** Roles by topic (category key), plus "none" before any topic stands out. */
  roles: Record<string, string[]>;
  /** Synopsis lines, in the third person ("It ..."). {topic} {days} {streak} placeholders. */
  synopsis: {
    strong: Record<string, string[]>;
    weak: Record<string, string[]>;
    fast: string[];
    slow: string[];
    rare: string[];
    common: string[];
    night: string[];
    day: string[];
    streak: string[];
    drifting: string[];
    newcomer: string[];
    warded: string[];
  };
  /** Telegrams for the title screen. {metres} {days} {mult} {week} placeholders. */
  drift: string[];
  wardSpent: string[];
  wardEarned: string[];
  multiplier: string[];
  ward: { name: string; blurb: string };
}

/** A creature in the bestiary, revealed now and then by a rare answer in its zone. */
export interface CreatureDef {
  id: string;
  name: string;
  zone: ZoneKey;
  kind: 'real' | 'mythos';
  /** One line in the expedition's voice. */
  line: string;
  /** A true fact for real animals; a scrap of lore for the others. */
  fact: string;
}

/** One finished (or timed-out) prompt inside a dive. */
export interface AnswerRecord {
  promptId: string;
  /** What the player typed for the accepted answer. */
  input: string | null;
  /** Canonical accepted answer, or null if they ran out of air. */
  answer: string | null;
  tier: Tier;
  openSecret?: boolean;
  /** Metres gained from this prompt, after omens. */
  depth: number;
  rejects: string[];
  timeMs: number;
  /** The prompt's topic when it was answered, so Sigils survive the bank changing. */
  category?: string;
}

export interface ActivePrompt {
  index: number;
  /** Wall-clock ms when the timer started; time keeps running across reloads. */
  startedAt: number;
  rejects: string[];
  whisperUsed?: boolean;
  /** Easy mode: the free first-letter hint has been shown for this question. */
  hinted?: boolean;
  /** ESL help: the word bank has been opened for this question. */
  banked?: boolean;
}

export interface DayRecord {
  day: number;
  date: string; // YYYY-MM-DD local
  omen: string;
  promptIds: string[];
  answers: AnswerRecord[];
  sanity: number; // 0..100
  finished: boolean;
  active?: ActivePrompt | null;
  whisperUsed?: boolean;
  practice?: boolean;
  /** An Easy mode dive: easy questions, 40 seconds each and a first-letter hint. It counts like any other. */
  easy?: boolean;
  /** Wall-clock ms when the dive began (for the Logbook's synopsis). */
  playedAt?: number;
}

export interface Settings {
  muted: boolean;
  volume: number; // 0..1
  reducedMotion: 'auto' | 'on' | 'off';
  haptics: boolean;
  /** The recorded music under the game's own sound. */
  music: boolean;
  /** Rare glimpses of the comic's panels flashing up as you play. */
  visions: boolean;
}
