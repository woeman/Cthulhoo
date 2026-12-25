// A rough day in a real classroom, played on a relay by scripted phones: about
// thirty students who type badly, share a name, lose the wifi, lock their
// phones, join late, open the link twice, and a teacher whose laptop reloads.
// class-load.mjs times a big class that behaves; this one checks that a class
// which misbehaves still ends with every student scored and nobody stuck.
//
//   cd worker && npx wrangler dev --port 8787 --ip 127.0.0.1     (in one terminal)
//   node dev/class-stress.mjs 30                                 (in another)
//
// Never point it at the live relay (RELAY=…): real players share its free allowance.
// It prints what it found and exits 1 when something went wrong.

import { readFileSync, writeFileSync } from 'node:fs';

const RELAY = (process.env.RELAY ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
const N = Math.max(12, Number(process.argv[2] ?? 30));
const OUT = process.env.OUT ?? '';
const DEPTHS = [0, 100, 250, 400, 600, 800, 1000];
const pack = JSON.parse(readFileSync(new URL('../packs/finance.json', import.meta.url), 'utf8'));
const byId = (id) => pack.prompts.find((p) => p.id === id) ?? pack.prompts[0];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seed = 11;
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
const pick = (list) => list[Math.floor(rand() * list.length)];
const fails = [];
const notes = [];
const fail = (text) => {
  fails.push(text);
  console.log(`  FAIL ${text}`);
};
const note = (text) => {
  notes.push(text);
  console.log(`  note ${text}`);
};
const step = (text) => console.log(`\n— ${text}`);

/** One phone (or the big screen) on the relay. */
class Device {
  constructor(sign, name, id) {
    this.sign = sign;
    this.name = name;
    this.id = id;
    this.view = null;
    this.errors = [];
    this.waits = [];
    this.replies = [];
    this.hostNews = [];
    this.connect();
  }

  connect() {
    this.closed = false;
    this.ws = new WebSocket(`${RELAY.replace(/^http/, 'ws')}/class/${this.sign}/socket`);
    this.open = new Promise((res, rej) => {
      this.ws.onopen = () => res();
      this.ws.onerror = () => rej(new Error(`${this.name}: the socket would not open`));
    });
    this.ws.onclose = () => (this.closed = true);
    this.ws.onmessage = (e) => {
      if (typeof e.data !== 'string' || e.data === 'pong') return;
      const msg = JSON.parse(e.data);
      if (msg.t === 'view') this.view = msg.view;
      else if (msg.t === 'turn' && this.view) this.view = { ...this.view, last: msg.last };
      else if (msg.t === 'host') {
        this.hostNews.push(msg.here);
        if (this.view) this.view = { ...this.view, hostHere: msg.here };
      } else if (msg.t === 'error') this.errors.push(msg);
      if (msg.t === 'heard' || msg.t === 'refused' || (msg.t === 'error' && this.replies.length && ['sealed', 'late', 'phase', 'bad'].includes(msg.code))) this.replies.shift()?.(msg);
      this.waits = this.waits.filter((w) => !w(msg));
    };
    return this.open;
  }

  /** Sit down (again). */
  async hello(rejoin = false, name = this.name) {
    await this.open;
    this.send({ t: 'hello', id: this.id, name, rejoin });
    return this.until((m) => m.t === 'view' || m.t === 'error', 8000, 'a seat').then((m) => (m.t === 'view' ? m.view : m));
  }

  /** The line goes: wifi lost, phone locked, tab closed. Nothing is said to the relay. */
  drop() {
    try {
      this.ws.close();
    } catch {
      /* gone */
    }
  }

  send(msg) {
    if (this.ws.readyState === 1) this.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  until(test, ms = 20_000, what = 'a message') {
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error(`${this.name}: waited ${ms} ms for ${what}`)), ms);
      this.waits.push((msg) => {
        if (!test(msg)) return false;
        clearTimeout(t);
        res(msg);
        return true;
      });
    });
  }

  phase(phase, n, ms = 60_000) {
    if (this.view && this.view.phase === phase && (n === undefined || this.view.n === n)) return Promise.resolve(this.view);
    return this.until((m) => m.t === 'view' && m.view.phase === phase && (n === undefined || m.view.n === n), ms, `the ${phase} view${n ? ` of question ${n}` : ''}`).then((m) => m.view);
  }

  say(text) {
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error(`${this.name}: no word back on “${text}”`)), 15_000);
      this.replies.push((msg) => {
        clearTimeout(t);
        res(msg);
      });
      this.send({ t: 'say', text });
    });
  }
}

// ---------------------------------------------------------------- typing slips

const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const neighbour = (c) => {
  const lower = c.toLowerCase();
  for (const row of KEYS) {
    const i = row.indexOf(lower);
    if (i >= 0) return row[i + 1] ?? row[i - 1];
  }
  return c;
};
const mid = (s) => 1 + Math.floor(rand() * Math.max(1, s.length - 2));
const letters = (s) => /^[A-Za-z]/.test(s);
/** How students really type an answer they know, roughly most common first. */
const SLIPS = {
  'all lower case': (s) => s.toLowerCase(),
  'ALL CAPS': (s) => s.toUpperCase(),
  'spaces around': (s) => `  ${s}  `,
  'full stop': (s) => `${s}.`,
  'exclamation': (s) => `${s}!`,
  '"the" in front': (s) => `the ${s}`,
  'curly apostrophe': (s) => s.replace(/'/g, '’'),
  'a letter missed': (s) => {
    const i = mid(s);
    return s.slice(0, i) + s.slice(i + 1);
  },
  'two letters swapped': (s) => {
    const i = mid(s.slice(0, -1));
    return s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2);
  },
  'a letter doubled': (s) => {
    const i = mid(s);
    return s.slice(0, i) + s[i] + s.slice(i);
  },
  'next key hit': (s) => {
    const i = mid(s);
    return s.slice(0, i) + neighbour(s[i]) + s.slice(i + 1);
  },
  'spaces left out': (s) => s.replace(/\s+/g, ''),
};

// ---------------------------------------------------------------- the class

const NAMES = ['Sam', 'Sam', 'sam', 'Mia', 'Noah', 'Olivia', 'Liam', 'Ava', 'Jack', 'Chloe', 'Wei', 'Yuki', 'Priya', 'Mohammed', 'Zoë', 'Lachlan', 'Harper', 'Isla', 'Oscar', 'Ruby', 'Leo', 'Grace', 'Ethan', 'Matilda', 'Hamish', 'Aaliyah', 'Thomas', 'Ella', 'Archie', 'Sienna', 'Kai', 'Lily', 'Hugo', 'Evie', 'Arlo', 'Willow'];
const ODD_NAMES = ['🦑 Squid Kid', 'Bartholomew Montgomery-Fitzwilliam the Third', '<b>bold</b>', '   ', 'José'];

async function main() {
  console.log(`A rough lesson for ${N} students on ${RELAY}`);
  const opened = await fetch(`${RELAY}/class`, { method: 'POST' }).then((r) => r.json());
  const { sign, key } = opened;
  if (!sign || !key) throw new Error(`The relay would not open a class: ${JSON.stringify(opened)}`);
  console.log(`  sign ${sign}`);
  let host = new Device(sign, 'teacher', 'host');
  await host.open;
  host.send({ t: 'host', key });
  await host.phase('lobby');

  // ---------------------------------------------------------------- 1. walking in
  step('Walking in: most of the class over ten seconds, with odd and shared names');
  const early = N - 4; // four come late
  const students = [];
  const seatFails = [];
  await Promise.all(
    Array.from({ length: early }, async (_, i) => {
      await sleep(rand() * 10_000);
      const name = i < ODD_NAMES.length ? ODD_NAMES[i] : NAMES[(i - ODD_NAMES.length) % NAMES.length];
      const d = new Device(sign, name, `stress-${String(i).padStart(3, '0')}`);
      students.push(d);
      const v = await d.hello();
      if (v.t === 'error') seatFails.push(`${JSON.stringify(name)} → ${v.code}: ${v.message}`);
    }),
  );
  students.sort((a, b) => a.id.localeCompare(b.id));
  const blank = students.find((d) => d.name === '   ');
  if (seatFails.length) note(`refused a seat: ${seatFails.join('; ')}`);
  if (blank && !blank.errors.some((e) => e.code === 'name')) fail('a blank name was given a seat');
  // The blank-named student tries again with a real name, as the form would make them.
  if (blank) {
    blank.name = 'Tom';
    await blank.connect();
    const v = await blank.hello();
    if (v.t === 'error') fail(`a student who first left the name blank could not sit down after (${v.code})`);
  }
  await host.until((m) => m.t === 'seat' && false, 1500).catch(() => {});
  const roll = (await host.until((m) => m.t === 'view', 5000, 'a fresh view').catch(() => null)) ?? null;
  void roll;
  // Ask the host's screen for its roll by reconnecting it (a reload).
  host.drop();
  host = new Device(sign, 'teacher', 'host');
  await host.open;
  host.send({ t: 'host', key });
  const lobby = await host.phase('lobby');
  const names = (lobby.roll ?? []).map((s) => s.name);
  console.log(`  ${names.length} seated: ${names.join(', ')}`);
  const lowerNames = names.map((n) => n.toLowerCase());
  if (new Set(lowerNames).size !== lowerNames.length) fail('two students share a name on the roll');
  const long = names.find((n) => n.startsWith('Bartholomew'));
  if (long) note(`a 44-letter name is cut to “${long}” (${long.length} letters)`);
  if (names.includes('<b>bold</b>')) note('a name with HTML in it is kept as typed (the screens must show it as text, checked in the phone test)');

  // ---------------------------------------------------------------- 2. a classic question that goes wrong
  step('Question 1 (classic, 30 s): slips, two tabs, a spammer, three lost lines, two late arrivals, the teacher’s laptop reloads');
  const q1 = byId('finance-banks');
  host.send({ t: 'config', mode: 'classic', seconds: 30, tables: 0, questions: 5, topics: ['Finance'] });
  await host.until((m) => m.t === 'view' && m.view.config.seconds === 30, 8000, 'the settings');
  host.send({ t: 'ask', prompt: q1, depths: DEPTHS });
  await Promise.all(students.map((d) => d.phase('asking', 1)));
  const lit = Math.max(0, students[0].view.litAt - students[0].view.now);
  const deadline = students[0].view.deadline - students[0].view.now;
  console.log(`  the question is read for ${lit} ms, then burns for ${Math.round((deadline - lit) / 1000)} s`);
  await sleep(lit);

  const known = q1.answers.filter((a) => a.answer.length >= 6 && letters(a.answer) && a.tier <= 3).map((a) => a.answer);
  const slipNames = Object.keys(SLIPS);
  const slipLog = [];
  const lostForGood = students[6];
  const backSoon = [students[7], students[8]];
  const twoTabs = students[9];
  const spammer = students[10];
  let secondTab = null;

  const jobs = students.map(async (d, i) => {
    await sleep(rand() * 8000);
    if (d === lostForGood || backSoon.includes(d)) return; // handled below
    if (d === twoTabs) {
      // The same phone opens the link in a second tab: both are the same seat.
      secondTab = new Device(sign, d.name, d.id);
      await secondTab.hello(true);
    }
    if (d === spammer) {
      // Mashes the keyboard and hits Enter forty times, then pastes an essay.
      const spam = await Promise.all(Array.from({ length: 40 }, (_, k) => d.say(`asdf${k}`)));
      if (spam.some((m) => m.t === 'heard')) fail('keyboard mashing was taken as an answer');
      d.send({ t: 'say', text: 'x'.repeat(3000) });
      await d.until((m) => m.t === 'error' && m.code === 'bad', 5000, 'the essay refused').catch(() => fail('an over-long message was not refused'));
      if (d.closed) fail('a student who pasted an essay was thrown out of the class');
    }
    const answer = pick(known);
    const slip = slipNames[i % slipNames.length];
    const typed = SLIPS[slip](answer);
    const r = await d.say(typed);
    slipLog.push({ slip, answer, typed, verdict: r.t === 'heard' ? 'taken' : r.verdict ?? r.code, as: r.answer });
    if (r.t !== 'heard') {
      // They look at the screen and type it properly.
      const again = await d.say(answer);
      if (again.t !== 'heard') fail(`${d.name}: “${answer}”, typed properly, was refused (${again.verdict ?? again.code})`);
    }
    if (d === twoTabs) {
      const other = await secondTab.say(pick(known));
      if (other.t === 'heard' || other.code !== 'sealed') fail(`a second tab of the same student could answer again (${other.t} ${other.code ?? other.verdict})`);
    }
  });

  // Three lines drop before they answer: two come back within seconds, one never does.
  await sleep(1500);
  for (const d of [lostForGood, ...backSoon]) d.drop();
  await host.until((m) => m.t === 'seat' && m.seat.id === lostForGood.id && !m.seat.online, 5000, 'a lost line shown on the big screen').catch(() => fail('the big screen was not told a student’s line had dropped'));

  // The teacher's laptop reloads mid-question.
  await sleep(1000);
  host.drop();
  const told = await Promise.all(students.filter((d) => ![lostForGood, ...backSoon].includes(d)).map((d) => d.until((m) => m.t === 'host' && m.here === false, 5000, 'news of the big screen').then(() => 1, () => 0)));
  const toldN = told.reduce((a, b) => a + b, 0);
  if (toldN < told.length) fail(`only ${toldN} of ${told.length} phones were told the big screen had gone`);
  await sleep(2500);
  host = new Device(sign, 'teacher', 'host');
  await host.open;
  host.send({ t: 'host', key });
  const hostBack = await host.phase('asking', 1);
  if (!hostBack) fail('the teacher’s laptop came back to a different page');
  await sleep(300);
  const backNews = students.filter((d) => d.hostNews.at(-1) === true).length;
  if (backNews < told.length) fail(`only ${backNews} phones were told the big screen was back`);

  // Two students come back (the game reconnects with rejoin) and answer.
  for (const d of backSoon) {
    await d.connect();
    const v = await d.hello(true);
    if (v.t === 'error' || v.phase !== 'asking') fail(`${d.name} came back to “${v.phase ?? v.code}”, not the burning question`);
    const r = await d.say(pick(known));
    if (r.t !== 'heard') fail(`${d.name}, back after a drop, could not answer (${r.verdict ?? r.code})`);
  }

  // Two arrive late, mid-question.
  const late = [];
  for (let k = 0; k < 2; k++) {
    const d = new Device(sign, NAMES[(early + k) % NAMES.length] + ' L', `stress-late-${k}`);
    late.push(d);
    const v = await d.hello();
    if (v.t === 'error') fail(`a late student could not sit down mid-question (${v.code})`);
    else if (v.phase !== 'asking') fail(`a late student was shown “${v.phase}”, not the burning question`);
  }
  await Promise.all(jobs);
  await sleep(1500);
  const holdsOpen = host.view.phase === 'asking';
  // The late pair answer in the last seconds.
  for (const d of late) {
    const r = await d.say(pick(known));
    if (r.t !== 'heard') fail(`a late student’s answer was refused (${r.verdict ?? r.code})`);
  }
  const t0 = Date.now();
  const rev1 = await host.phase('reveal', 1, 40_000);
  const closedAfter = Date.now() - t0;
  if (holdsOpen && closedAfter > 4000) note(`with one student’s line lost for good, the question still closed ${closedAfter} ms after the last answer (it does not wait for the absent)`);
  const present = [...students.filter((d) => d !== lostForGood), ...late, secondTab];
  const gotReveal = await Promise.all(present.map((d) => d.phase('reveal', 1, 8000).then(() => 1, () => 0)));
  const missing = gotReveal.filter((x) => !x).length;
  if (missing) fail(`${missing} phones never saw question 1's answers`);
  if (rev1.result.spoke !== present.length - 1) fail(`the big screen says ${rev1.result.spoke} answered; ${present.length - 1} did`);
  const takenBy = slipLog.filter((s) => s.verdict === 'taken').length;
  console.log(`  ${rev1.result.spoke} answered, ${takenBy} of ${slipLog.length} slips taken first time`);

  // The student who lost their line comes back after the answers are out.
  await lostForGood.connect();
  const lostView = await lostForGood.hello(true);
  if (lostView.t === 'error' || lostView.phase !== 'reveal') fail(`a student back after the reveal saw “${lostView.phase ?? lostView.code}”`);
  else if (lostView.you?.outcome?.answers?.length) fail('a student who never answered was scored an answer');

  // ---------------------------------------------------------------- 3. a blitz through a wifi blip
  step('Question 2 (blitz, 60 s): half the class loses the wifi for two seconds mid-blitz');
  const q2 = byId('finance-asx-companies');
  host.send({ t: 'config', mode: 'blitz', seconds: 60, tables: 0, questions: 5 });
  await host.until((m) => m.t === 'view' && m.view.config.mode === 'blitz', 8000, 'the blitz');
  const everyone = [...students, ...late];
  secondTab.drop();
  host.send({ t: 'ask', prompt: q2, depths: DEPTHS });
  await Promise.all(everyone.map((d) => d.phase('asking', 2)));
  const lit2 = Math.max(0, everyone[0].view.litAt - everyone[0].view.now);
  await sleep(lit2);
  const asx = q2.answers.filter((a) => a.answer.length >= 5 && letters(a.answer)).map((a) => a.answer);
  const mine = new Map();
  const blipped = everyone.filter((_, i) => i % 2 === 0);
  const stopAt = Date.now() + 14_000;
  let blipDone = false;
  const blip = (async () => {
    await sleep(5000);
    for (const d of blipped) d.drop();
    await sleep(2000);
    await Promise.all(
      blipped.map(async (d) => {
        await d.connect();
        const v = await d.hello(true);
        if (v.t === 'error' || v.phase !== 'asking' || v.n !== 2) fail(`${d.name} came back from the blip to “${v.phase ?? v.code}”`);
      }),
    );
    blipDone = true;
  })();
  const blitzSlips = [];
  await Promise.all(
    everyone.map(async (d, i) => {
      const got = new Set();
      mine.set(d, got);
      let k = 0;
      while (Date.now() < stopAt) {
        if (d.closed || d.ws.readyState !== 1) {
          await sleep(200);
          continue;
        }
        const answer = pick(asx);
        const slip = slipNames[(i + k++) % slipNames.length];
        const typed = SLIPS[slip](answer);
        let r;
        try {
          r = await d.say(typed);
        } catch {
          continue; // the line went as it spoke: a real student would type it again
        }
        if (r.t === 'heard') got.add(r.answer);
        if (r.t === 'heard' || r.verdict !== 'said') blitzSlips.push({ slip, answer, typed, verdict: r.t === 'heard' ? 'taken' : r.verdict ?? r.code, as: r.answer });
        await sleep(400 + rand() * 600);
      }
    }),
  );
  await blip;
  if (!blipDone) fail('the wifi blip never finished');
  // Anyone back from the blip tries an answer they already had: it must say "said", not take it twice.
  const repeater = blipped.find((d) => mine.get(d).size);
  if (repeater) {
    const r = await repeater.say([...mine.get(repeater)][0]);
    if (r.t === 'heard') fail('after a reconnect, the same answer was taken twice in a blitz');
  }
  host.send({ t: 'reveal' });
  await host.phase('reveal', 2);
  const shown = await Promise.all(everyone.map((d) => d.phase('reveal', 2, 8000).then((v) => v, () => null)));
  const lost = everyone.filter((d, i) => shown[i] && shown[i].you.outcome.answers.length !== mine.get(d).size);
  if (shown.some((v) => !v)) fail(`${shown.filter((v) => !v).length} phones never saw the blitz answers`);
  if (lost.length) fail(`${lost.length} students were scored a different number of blitz answers than they were told were taken (first: ${lost[0].name})`);
  console.log(`  ${[...mine.values()].reduce((n, s) => n + s.size, 0)} answers taken across the blip`);

  // ---------------------------------------------------------------- 4. last diver standing
  step('Question 3 (last diver standing): without tables, then at four tables while a whole table loses its line');
  host.send({ t: 'config', mode: 'last', seconds: 10, tables: 0, questions: 5, lanterns: 2 });
  await host.until((m) => m.t === 'view' && m.view.config.mode === 'last', 8000, 'last diver standing');
  host.send({ t: 'ask', prompt: byId('finance-stock-exchanges'), depths: DEPTHS });
  const refusal = await host.until((m) => m.t === 'error' || (m.t === 'view' && m.view.phase === 'asking'), 5000, 'an answer to the ask');
  if (refusal.t === 'error') note(`with ${everyone.length} students and no tables, last diver standing will not start: “${refusal.message}”`);
  else note('last diver standing started with no tables for the whole class');

  host.send({ t: 'config', mode: 'last', seconds: 10, tables: 4, questions: 5, lanterns: 2 });
  await host.until((m) => m.t === 'view' && m.view.config.tables === 4, 8000, 'four tables');
  // Students may move table between questions; one tries to move to a table that is not there.
  const mover = everyone[3];
  mover.send({ t: 'table', table: 9 });
  await mover.until((m) => m.t === 'error', 3000, 'a refusal').catch(() => fail('moving to a table that does not exist was not refused'));
  const q3 = byId('finance-stock-exchanges');
  host.send({ t: 'ask', prompt: q3, depths: DEPTHS });
  await Promise.all(everyone.map((d) => d.phase('asking', 3)));
  const seatTable = (d) => d.view.you?.table;
  const exch = q3.answers.map((a) => a.answer);
  let used = 0;
  // Two turns played well, then the table on turn loses every line.
  for (let k = 0; k < 2; k++) {
    const on = host.view.last.sides[host.view.last.turn].table;
    const r = await pick(everyone.filter((d) => seatTable(d) === on)).say(exch[used++]);
    if (r.t !== 'heard') fail(`turn ${k + 1}: a right answer was not taken (${r.verdict ?? r.code})`);
    await host.until((m) => m.t === 'turn', 5000, 'the turn passing').catch(() => {});
  }
  const dark = host.view.last.sides[host.view.last.turn].table;
  const darkTable = everyone.filter((d) => seatTable(d) === dark);
  const turnWas = host.view.last.turnN;
  for (const d of darkTable) d.drop();
  const t3 = Date.now();
  const moved = await host.until((m) => m.t === 'turn' && m.last.turnN > turnWas, 25_000, 'the turn moving on from an empty table').then(() => true, () => false);
  if (!moved) fail(`a table whose every phone dropped held the bout up (${darkTable.length} at table ${dark})`);
  else console.log(`  the bout moved on from table ${dark} (all ${darkTable.length} lines down) after ${Date.now() - t3} ms`);
  // They come back, and the bout plays out.
  await Promise.all(
    darkTable.map(async (d) => {
      await d.connect();
      const v = await d.hello(true);
      if (v.t === 'error' || v.phase !== 'asking') fail(`${d.name} came back mid-bout to “${v.phase ?? v.code}”`);
    }),
  );
  const outOfTurn = await pick(everyone.filter((d) => seatTable(d) !== host.view.last.sides[host.view.last.turn].table)).say(exch[used]);
  if (outOfTurn.verdict !== 'wait') fail(`an answer out of turn was not told to wait (${outOfTurn.t} ${outOfTurn.verdict ?? outOfTurn.code})`);
  // A student joins in the middle of the bout.
  const midBout = new Device(sign, 'Very Late', 'stress-late-bout');
  const mv = await midBout.hello();
  if (mv.t === 'error') fail(`a student could not join during a bout (${mv.code})`);
  const midSay = await midBout.say(exch[used]);
  console.log(`  a student who joined mid-bout and spoke was told: ${midSay.t} ${midSay.verdict ?? ''} ${midSay.reason ?? ''}`.trimEnd());
  // Let the bout run on timeouts to its end.
  const boutEnd = await host.phase('reveal', 3, 120_000).catch(() => null);
  if (!boutEnd) fail('the bout never ended on its own');
  else console.log(`  the bout ended “${boutEnd.result.last.ended}” after ${boutEnd.result.last.turns} turns`);
  const all3 = [...everyone, midBout];
  const saw3 = await Promise.all(all3.map((d) => d.phase('reveal', 3, 8000).then(() => 1, () => 0)));
  if (saw3.includes(0)) fail(`${saw3.filter((x) => !x).length} phones never saw the bout end`);

  // ---------------------------------------------------------------- 5. a locked phone, a removal, the end
  step('A phone locked through a whole question, a student sent out, the class ended');
  const sleeper = everyone[12];
  sleeper.drop();
  host.send({ t: 'config', mode: 'classic', seconds: 20, tables: 4, questions: 5 });
  await host.until((m) => m.t === 'view' && m.view.config.mode === 'classic', 8000, 'classic again');
  host.send({ t: 'ask', prompt: byId('finance-cryptocurrencies'), depths: DEPTHS });
  const awake = all3.filter((d) => d !== sleeper);
  await Promise.all(awake.map((d) => d.phase('asking', 4)));
  await sleep(Math.max(0, awake[0].view.litAt - awake[0].view.now));
  await Promise.all(awake.map((d) => d.say(pick(byId('finance-cryptocurrencies').answers).answer).catch(() => null)));
  await host.phase('reveal', 4, 30_000);
  await sleeper.connect();
  const woke = await sleeper.hello(true);
  if (woke.t === 'error' || woke.phase !== 'reveal' || woke.n !== 4) fail(`a phone unlocked after the question saw “${woke.phase ?? woke.code}” of question ${woke.n}`);
  const totalBefore = students[12].view?.you?.total;
  void totalBefore;

  const sentOut = everyone[13];
  host.send({ t: 'remove', id: sentOut.id });
  await sentOut.until((m) => m.t === 'error' && m.code === 'removed', 5000, 'being sent out').catch(() => fail('a student sent out was not told'));
  // Back on the same phone: the game first tries to sit down again, then (asked for a name) afresh.
  const back = new Device(sign, sentOut.name, sentOut.id);
  const bv = await back.hello(true);
  if (bv.t !== 'error') fail('a student sent out could sit down again on the same phone');
  else if (bv.code !== 'removed') fail(`a student sent out who reloads is told “${bv.message}” (${bv.code}), not that the teacher sent them out`);
  const back2 = new Device(sign, sentOut.name, sentOut.id);
  const bv2 = await back2.hello(false);
  if (bv2.t !== 'error' || bv2.code !== 'removed') fail(`a student sent out could sit down again on the same phone by joining afresh (${bv2.t} ${bv2.code ?? bv2.phase})`);
  back2.drop();

  host.send({ t: 'end' });
  const ended = await host.phase('ended');
  const stillHere = all3.filter((d) => d !== sentOut);
  const sawEnd = await Promise.all(stillHere.map((d) => d.phase('ended', undefined, 8000).then(() => 1, () => 0)));
  if (sawEnd.includes(0)) fail(`${sawEnd.filter((x) => !x).length} phones never saw the class end`);
  console.log(`  the class ended with ${ended.seats} on the roll; the deepest went ${ended.standings?.[0]?.total ?? '?'} m`);

  // ---------------------------------------------------------------- what the slips showed
  step('How the deep took the slips (classic and blitz together)');
  const all = [...slipLog, ...blitzSlips];
  const bySlip = new Map();
  for (const s of all) {
    const row = bySlip.get(s.slip) ?? { tries: 0, taken: 0, refused: [] };
    row.tries++;
    if (s.verdict === 'taken') row.taken++;
    else row.refused.push(s);
    bySlip.set(s.slip, row);
  }
  for (const [slip, row] of bySlip) console.log(`  ${slip.padEnd(20)} ${row.taken}/${row.tries} taken${row.refused.length ? ` · refused e.g. ${row.refused.slice(0, 3).map((s) => `“${s.typed}” (${s.verdict})`).join(', ')}` : ''}`);
  const errs = all3.flatMap((d) => d.errors.filter((e) => !['removed', 'bad', 'sealed', 'phase'].includes(e.code)).map((e) => `${d.name}: ${e.code} ${e.message}`));
  if (errs.length) note(`${errs.length} other errors, e.g. ${errs.slice(0, 3).join('; ')}`);
  if (OUT) writeFileSync(OUT, JSON.stringify({ sign, fails, notes, slips: all }, null, 1));
  for (const d of [host, ...all3, back]) d.drop();
}

main()
  .catch((e) => fail(e.stack ?? e.message))
  .finally(() => {
    console.log(fails.length ? `\n${fails.length} failed` : '\nThe class held.');
    setTimeout(() => process.exit(fails.length ? 1 : 0), 300);
  });
