import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { matchAnswer } from '../src/game/matcher';
import type { PromptDef } from '../src/game/types';

// The game shows an answer's display name whatever the player typed, so an answer
// must not fold members of a family into one of them ("Bitcoin | Crypto | Ethereum"
// told a player who typed Ethereum that they had said Bitcoin). The families are in
// data/src/answer-families.txt.

const root = join(__dirname, '..');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const families = new Map<string, string>(); // member -> family
for (const line of readFileSync(join(root, 'data/src/answer-families.txt'), 'utf8').split('\n')) {
  const m = /^([^#:][^:]*):\s*(.+)$/.exec(line.trim());
  if (!m) continue;
  // Names for the same thing share a slot ("Hungry Jack's = Burger King"), so they count as one member.
  for (const slot of m[2].split(',')) for (const name of slot.split('=')) families.set(norm(name), `${m[1].trim()}|${norm(slot.split('=')[0])}`);
}

function allPrompts(): PromptDef[] {
  const out: PromptDef[] = [];
  const read = (file: string) => (JSON.parse(readFileSync(file, 'utf8')).prompts ?? []) as PromptDef[];
  for (const f of readdirSync(join(root, 'data')).filter((f) => f.endsWith('.json') && !['days.json', 'difficulty.json', 'theme.json'].includes(f))) out.push(...read(join(root, 'data', f)));
  for (const f of readdirSync(join(root, 'packs')).filter((f) => f.endsWith('.json') && f !== 'index.json')) out.push(...read(join(root, 'packs', f)));
  return out;
}

const prompts = allPrompts();
const byId = new Map(prompts.map((p) => [p.id, p]));

describe('answer families', () => {
  it('never shows one member of a family for another', () => {
    const bad: string[] = [];
    for (const p of prompts) {
      for (const a of p.answers) {
        const own = families.get(norm(a.answer));
        if (!own) continue;
        const family = own.split('|')[0];
        const siblings = (a.aliases ?? []).filter((al) => {
          const f = families.get(norm(al));
          return f !== undefined && f !== own && f.split('|')[0] === family;
        });
        if (siblings.length) bad.push(`${p.id}: "${a.answer}" also takes ${siblings.join(', ')}; show "${family}" or split them`);
      }
    }
    expect(bad).toEqual([]);
  });

  const cases: [string, string, string][] = [
    ['things-you-can-invest-in', 'cryptocurrency', 'Cryptocurrency'],
    ['things-you-can-invest-in', 'Ethereum', 'Cryptocurrency'],
    ['things-you-can-invest-in', 'bitcoin', 'Cryptocurrency'],
    ['economics-saving-money', 'invest', 'Investing'],
    ['economics-saving-money', 'investments', 'Investing'],
    ['finance-budget-tips', 'invest', 'Investing'],
    ['australian-sports-stars', 'Winx', 'Winx'],
  ];
  for (const [id, input, shown] of cases) {
    it(`${id}: "${input}" is shown as ${shown}`, () => {
      const p = byId.get(id);
      expect(p, id).toBeTruthy();
      const r = matchAnswer(p!, input);
      expect(r.kind).toBe('accept');
      if (r.kind === 'accept') expect(r.answer.answer).toBe(shown);
    });
  }
});
