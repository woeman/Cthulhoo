// The surveyors' desk: every answer a diver has said the deep was wrong to
// refuse, in one list (one Durable Object for the whole game). Plain requests,
// no sockets. Three tables: the disputes with how many devices raised each,
// one-way marks that stop a device raising the same one twice, and a count of
// new voices per day.
//
// The Workers Free plan allows 100,000 rows written a day, shared with every
// séance, class and census. A new voice writes three rows (its mark, the
// dispute and the day's count), so a day counts at most DISPUTES_DAY_MAX of
// them and the desk holds at most DISPUTES_MAX different answers.

import { DurableObject } from 'cloudflare:workers';
import { DISPUTES_DAY_MAX, DISPUTES_MAX, DISPUTES_READ, disputeFold, type DisputeReport, type DisputeRow, type DisputeVerdict } from '../../src/party/disputes';
import { relayDay } from '../../src/party/cult';
import type { Env } from './index';

async function markFor(device: string, prompt: string, fold: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${device}|${prompt}|${fold}`)));
  return Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

export class Disputes extends DurableObject<Env> {
  private sql: SqlStorage;
  private held: number | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS seen (mark TEXT PRIMARY KEY) WITHOUT ROWID');
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS disputes (prompt TEXT NOT NULL, fold TEXT NOT NULL, input TEXT NOT NULL, verdict TEXT NOT NULL, voices INTEGER NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY (prompt, fold)) WITHOUT ROWID',
    );
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (day INTEGER PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID');
  }

  /** Disputes from one device. Returns how many were new voices; one already raised by this device is passed over. */
  async raise(device: string, reports: DisputeReport[]): Promise<number> {
    const now = Date.now();
    const day = relayDay(now);
    const marks = await Promise.all(reports.map((r) => markFor(device, r.prompt, disputeFold(r.input))));
    // From here to the end nothing waits, so no other request can come between.
    let today = this.sql.exec<{ n: number }>('SELECT n FROM days WHERE day = ?', day).toArray()[0]?.n ?? 0;
    this.held ??= this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM disputes').one().n;
    let counted = 0;
    reports.forEach((r, i) => {
      if (today >= DISPUTES_DAY_MAX) return;
      const fold = disputeFold(r.input);
      const known = this.sql.exec('SELECT 1 FROM disputes WHERE prompt = ? AND fold = ?', r.prompt, fold).toArray().length > 0;
      if (!known && (this.held ?? 0) >= DISPUTES_MAX) return;
      const fresh = this.ctx.storage.transactionSync(() => {
        if (this.sql.exec('INSERT OR IGNORE INTO seen (mark) VALUES (?)', marks[i]).rowsWritten === 0) return false;
        this.sql.exec(
          'INSERT INTO disputes (prompt, fold, input, verdict, voices, first, last) VALUES (?, ?, ?, ?, 1, ?, ?) ON CONFLICT (prompt, fold) DO UPDATE SET voices = voices + 1, last = excluded.last',
          r.prompt,
          fold,
          r.input,
          r.verdict,
          now,
          now,
        );
        this.sql.exec('INSERT INTO days (day, n) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1', day);
        return true;
      });
      if (!fresh) return;
      counted++;
      today++;
      if (!known) this.held = (this.held ?? 0) + 1;
    });
    return counted;
  }

  /** The desk: the most voiced first, then the newest. `since` leaves out what was last raised before it. */
  async read(since: number): Promise<{ disputes: DisputeRow[]; held: number }> {
    const rows = this.sql
      .exec<{ prompt: string; input: string; verdict: string; voices: number; first: number; last: number }>(
        'SELECT prompt, input, verdict, voices, first, last FROM disputes WHERE last >= ? ORDER BY voices DESC, last DESC LIMIT ?',
        since,
        DISPUTES_READ,
      )
      .toArray();
    this.held ??= this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM disputes').one().n;
    return { disputes: rows.map((r) => ({ ...r, verdict: r.verdict as DisputeVerdict })), held: this.held };
  }
}
