// Sends the disputes kept on this device to the surveyors' desk on the relay,
// and marks the ones that got there. A dispute that cannot be sent (no relay,
// no connection, a private dive) simply waits for the next try.

import { markSent, unsentDisputes } from '../game/disputes';
import { isEphemeral, loadDisputes, playerId, saveDisputes } from '../game/storage';
import { cleanDisputeReport, type DisputeReport } from './disputes';
import { disputesRaise, hasRelay } from './online';

/** This device's mark as the relay takes it (see relayId in the Séance's model). */
const mark = (): string => {
  const base = playerId().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
  return base.length >= 4 ? base : `${base}seat`.padEnd(6, '0');
};

/** Whether a dispute raised here can reach the surveyors at all. */
export const disputesTravel = (): boolean => hasRelay() && !isEphemeral();

let busy: Promise<number> | null = null;
/** A dispute was raised while a send was under way: another follows it. */
let again = false;

async function sendOnce(): Promise<number> {
  try {
    const waiting = unsentDisputes(loadDisputes());
    const reports: DisputeReport[] = [];
    for (const d of waiting) {
      const r = cleanDisputeReport({ prompt: d.promptId, input: d.input, verdict: d.verdict });
      if (r) reports.push(r);
    }
    // One the desk could never take (a teacher's own question, say) is not tried again.
    if (reports.length) await disputesRaise(mark(), reports);
    if (waiting.length) saveDisputes(markSent(loadDisputes(), waiting));
    return reports.length;
  } catch {
    return 0;
  }
}

/** Send every dispute the desk has not had. Resolves to how many went up; never rejects. */
export function sendDisputes(): Promise<number> {
  if (!disputesTravel()) return Promise.resolve(0);
  if (busy) {
    again = true;
    return busy;
  }
  const run: Promise<number> = sendOnce().then((n) => {
    busy = null;
    if (!again) return n;
    again = false;
    return sendDisputes().then((m) => n + m);
  });
  busy = run;
  return run;
}

/** A teacher sends answers the class was refused, straight from the results. Rejects when the relay cannot be reached. */
export function raiseRefused(reports: DisputeReport[]): Promise<number> {
  return disputesRaise(mark(), reports);
}
