// The surveyors' desk: answers the deep refused that a diver says were right.
// The surface relay keeps one list for everyone, so whoever tends the question
// bank reads every dispute in one place. It knows nobody: a report carries the
// device's random mark only so the same device cannot say the same thing twice,
// and the relay keeps a one-way hash of it. Pure, like census.ts: the relay
// keeps, the game draws.

/** What the deep made of the answer when it was disputed. */
export type DisputeVerdict = 'unknown' | 'decoy' | 'trap' | 'ambiguous';
export const DISPUTE_VERDICTS: readonly DisputeVerdict[] = ['unknown', 'decoy', 'trap', 'ambiguous'];

/** Disputes one report may carry (a teacher sends a class's refused answers together). */
export const DISPUTES_BATCH = 20;
/** Different disputed answers the desk holds. Past it, only answers it already holds gain voices. */
export const DISPUTES_MAX = 5000;
/** New voices counted in one day, from everyone: keeps the desk inside the relay's free allowance. */
export const DISPUTES_DAY_MAX = 3000;
/** Disputes one read returns, the most voiced first. */
export const DISPUTES_READ = 1500;

const INPUT_MAX = 80;

export interface DisputeReport {
  prompt: string;
  input: string;
  verdict: DisputeVerdict;
}

/** One disputed answer as the desk holds it. */
export interface DisputeRow {
  prompt: string;
  /** The answer as it was first typed. */
  input: string;
  verdict: DisputeVerdict;
  /** How many devices have disputed it. */
  voices: number;
  /** When it was first and last disputed, wall-clock ms. */
  first: number;
  last: number;
}

/** A question's id as the bank and the class packs write them. */
export const cleanDisputePrompt = (v: unknown): string | null => (typeof v === 'string' && /^[a-z0-9][a-z0-9._:-]{0,79}$/i.test(v) ? v : null);

/** A refused answer as typed, tidied; null when it is not something to keep. */
export function cleanDisputeInput(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s || s.length > INPUT_MAX || /[\u0000-\u001f\u007f]/.test(s)) return null;
  return s;
}

/** Two spellings that differ only by case or spacing are one dispute. */
export const disputeFold = (input: string): string => input.toLowerCase();

export function cleanDisputeReport(raw: unknown): DisputeReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const prompt = cleanDisputePrompt(r.prompt);
  const input = cleanDisputeInput(r.input);
  if (!prompt || !input) return null;
  const verdict = DISPUTE_VERDICTS.includes(r.verdict as DisputeVerdict) ? (r.verdict as DisputeVerdict) : 'unknown';
  return { prompt, input, verdict };
}

const whole = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** A row as the relay sent it, checked: the game trusts nobody's JSON. */
export function cleanDisputeRow(raw: unknown): DisputeRow | null {
  const rep = cleanDisputeReport(raw);
  if (!rep) return null;
  const r = raw as Record<string, unknown>;
  return { ...rep, voices: Math.max(1, whole(r.voices)), first: whole(r.first), last: whole(r.last) };
}

/** The desk as plain text, grouped by question, to paste wherever the bank is tended. */
export function deskText(rows: DisputeRow[], about: (prompt: string) => string | undefined): string {
  const by = new Map<string, DisputeRow[]>();
  for (const r of rows) by.set(r.prompt, [...(by.get(r.prompt) ?? []), r]);
  const out = [`Cthulhoo: answers divers say the deep was wrong to refuse (${rows.length})`];
  for (const [prompt, list] of by) {
    out.push('', `${prompt}${about(prompt) ? `: ${about(prompt)}` : ''}`);
    for (const r of list) out.push(`- "${r.input}" (${r.verdict}${r.voices > 1 ? `, ${r.voices} divers` : ''})`);
  }
  return out.join('\n');
}
