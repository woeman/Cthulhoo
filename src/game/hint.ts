import type { PromptDef } from './types';

/**
 * Easy mode's hint: the first letter of the question's plainest common answer
 * (the first tier 1 answer listed, less a leading "The"), and how many words it has.
 */
export function easyHint(prompt: PromptDef): { shown: string; spoken: string } | null {
  if (prompt.exact) return null;
  const pick = prompt.answers.find((a) => a.tier === 1) ?? prompt.answers.find((a) => a.tier === 2);
  const name = pick?.answer.trim().replace(/^the\s+/i, '');
  if (!name) return null;
  const first = name.match(/[a-z0-9]/i)?.[0]?.toUpperCase();
  if (!first) return null;
  const words = name.split(/\s+/).length;
  return { shown: `One answer begins with ${first}${words > 1 ? ` (${words} words)` : ''}.`, spoken: `A hint: one answer begins with ${first}${words > 1 ? `, ${words} words` : ''}.` };
}
