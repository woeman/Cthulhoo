#!/usr/bin/env node
// Builds the class packs in packs/*.json from the plain-text sources in
// packs/src/<pack>/. See packs/README.md for the source format.
//
//   node scripts/build-packs.mjs            build every pack
//   node scripts/build-packs.mjs --quiet    without the dropped-spelling notes
//
// Then run node scripts/validate-content.mjs, which checks packs/ too.

import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { keysOf } from "./lib/matcher.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(root, "packs", "src");
const outDir = join(root, "packs");
const quiet = process.argv.includes("--quiet");
const notes = [];
const note = (m) => notes.push(m);

// ------------------------------------------------------------ listings ----

function readCsv(path) {
  const rows = [];
  for (const line of readFileSync(path, "utf8").split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const cells = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') quoted = false;
        else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { cells.push(cur); cur = ""; }
      else cur += c;
    }
    cells.push(cur);
    rows.push(cells.map((c) => c.trim()));
  }
  return rows;
}

// Securities that are not a company's ordinary shares.
const NOT_A_COMPANY = /\b(ETF|ETN|ETNs|Fund|Trust|Units?|Warrants?|Rights?|Notes?|Debentures?|Preferred|Preference|Depositary Shares? (each )?[Rr]epresenting (a |an )?(\d+\/\d+|1\/|[Ii]nterest)|% |Portfolio|Index|Acquisition|SPAC|Merger|Bond|Treasury|Subordinated|Senior|Perpetual|Series [A-Z] |Tracking|Closed.End|Municipal|Income Shares|Term Shares|Strategy Shares|Contingent)\b/;
const KEEP_ANYWAY = /\b(Northern Trust|Truist|Trustmark|TrustCo|Trustpilot|Fundamental Global|Rights Management)\b/i;

// "Arhaus, Inc. - Class A Common Stock" -> "Arhaus, Inc."
function companyName(security) {
  let s = security.replace(/\s+/g, " ").trim();
  s = s.split(" - ")[0];
  s = s.replace(/\s*\(.*?\)\s*/g, " ");
  s = s.replace(/,? (each )?(representing|Each Representing|each representing).*$/i, "");
  const tail = /[, ]+(Class [A-Z]\d?|Series [A-Z]|Common Stock|Common Shares?|Ordinary Shares?|Ordinary Share|American Depositary Shares?|American Depository Shares?|American Depositary Receipts?|ADS|ADR|Depositary Shares?|Subordinate Voting Shares?|Voting|Non-Voting|Restricted|Limited Voting|Shares of Beneficial Interest|Shares|Stock|Capital Stock|New|Sponsored|Registered|Registry|Variable|Multiple|Subordinate|\(.*\)|No Par Value|par value.*|\$[\d.]+ [Pp]ar.*|of Beneficial Interest|Common|Ordinary|Beneficial Interest|When Issued|Each|one|Units)\.?$/i;
  s = s.trim();
  for (let i = 0; i < 12 && tail.test(s); i++) s = s.replace(tail, "").trim();
  return s.replace(/[ ,]+$/, "").trim();
}

// "Arhaus, Inc." -> "Arhaus"
function shortName(name) {
  let s = name.replace(/^The /i, "");
  const tail = /[, ]+(Inc|Incorporated|Corp|Corporation|Co|Company|Ltd|Limited|plc|PLC|N\.?V|S\.?A|S\.?E|AG|A\/S|AB|ASA|L\.?P|LLC|L\.L\.C|Holdings?|Group|Holding|& Co|and Company|Worldwide|International|Global|Enterprises|Technologies|Technology|Industries|Brands|Companies|S\.A\.B\. de C\.V|de C\.V|\(.*\))\.?$/i;
  for (let i = 0; i < 4; i++) {
    const next = s.replace(tail, "").replace(/[ ,.&]+$/, "");
    if (next === s || next.replace(/[^A-Za-z0-9]/g, "").length < 3) break;
    s = next;
  }
  return s.trim();
}

function loadListing(file) {
  const seen = new Map();
  for (const [symbol, security] of readCsv(join(srcDir, "listings", file))) {
    if (!symbol || !security || !/^[A-Z]+(\.[A-Z])?$/.test(symbol)) continue; // preferred issues, test issues
    if (NOT_A_COMPANY.test(security) && !KEEP_ANYWAY.test(security)) continue;
    const name = companyName(security);
    if (name.replace(/[^A-Za-z0-9]/g, "").length < 2) continue;
    const key = keysOf(shortName(name), false)[0];
    if (!key) continue;
    const prev = seen.get(key);
    if (prev) prev.symbols.push(symbol); // a second share class of the same company
    else seen.set(key, { name, short: shortName(name), symbols: [symbol] });
  }
  return [...seen.values()];
}

// --------------------------------------------------------------- source ----

function parseSource(path, packId) {
  const text = readFileSync(path, "utf8");
  const [head, ...rest] = text.split(/^---\s*$/m);
  const body = rest.join("---");
  const prompt = {};
  const meta = {};
  for (const line of head.split("\n")) {
    const m = line.match(/^([a-zA-Z]+):\s*(.*)$/);
    if (!m) continue;
    const [, k, v] = m;
    if (k === "exact") prompt.exact = true;
    else if (["listing", "mode", "tail", "curated", "pool"].includes(k)) meta[k] = v.trim();
    else prompt[k] = v.trim();
  }
  if (packId && !prompt.id?.startsWith(`${packId}-`)) throw new Error(`${path}: id must start with "${packId}-"`);
  prompt.category ??= "misc";
  const answers = [];
  const traps = [];
  const decoys = [];
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^([1-6]|[x!-])([*+]?)(~?)\s+(.*)$/);
    if (!m) throw new Error(`${path}: cannot read line "${line}"`);
    const [, kind, star, tilde, restOfLine] = m;
    // "~" after the tier: the text after "::" is a lenient line for every spelling, not lore.
    if (tilde && !/^[1-6]$/.test(kind)) throw new Error(`${path}: "~" belongs on an answer line`);
    const [namesPart, extra] = restOfLine.split(/\s+::\s+/);
    const names = namesPart.split(/\s+\|\s+/).map((s) => s.trim()).filter(Boolean);
    if (kind === "-") decoys.push(...names);
    else if (kind === "x" || kind === "!") {
      if (!extra) throw new Error(`${path}: trap "${names[0]}" needs a reason after ::`);
      const t = { answer: names[0] };
      if (names.length > 1) t.aliases = names.slice(1);
      t.reason = extra.trim();
      traps.push(t);
    } else if (star === "+") {
      // "5+ A | B | C": a run of separate answers of one tier, each its own name.
      // Within such a run, "Name / Other spelling" gives one answer its own spellings.
      names.forEach((entry, i) => {
        const [name, ...own] = entry.split(/\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
        const a = { answer: name, tier: Number(kind) };
        if (own.length) a.aliases = own;
        if (extra && tilde) a.lenient = [{ line: extra.trim() }];
        else if (extra && i === 0) a.lore = extra.trim();
        answers.push(a);
      });
    } else {
      const a = { answer: names[0] };
      if (names.length > 1) a.aliases = names.slice(1);
      a.tier = Number(kind);
      if (extra && tilde) a.lenient = [{ line: extra.trim() }];
      else if (extra) a.lore = extra.trim();
      if (star) a.openSecret = true;
      answers.push(a);
    }
  }
  return { prompt, meta, answers, traps, decoys };
}

// Drops any spelling whose key something earlier already owns, so a long
// generated list can never trip the validator's duplicate check.
function settle(id, answers, traps, decoys, exact) {
  const owners = new Map();
  const forms = (x) => [x.answer, ...(x.aliases ?? [])];
  const claimAll = (list, kind) => {
    const kept = [];
    for (const item of list) {
      const mine = new Set();
      const ok = [];
      for (const form of forms(item)) {
        const keys = keysOf(form, exact);
        const clash = keys.find((k) => owners.has(k) && owners.get(k) !== item);
        const repeat = keys.length > 0 && keys[0] && mine.has(keys[0]);
        if (keys.length === 0 || clash || repeat) {
          if (clash && kind !== "tail") note(`${id}: dropped "${form}" (${item.answer}); "${owners.get(clash).answer}" has it`);
          continue;
        }
        keys.forEach((k) => { owners.set(k, item); mine.add(k); });
        ok.push(form);
      }
      if (ok.length === 0) continue;
      if (ok[0] !== item.answer && kind !== "tail") note(`${id}: "${item.answer}" is now shown as "${ok[0]}"`);
      item.answer = ok[0];
      if (ok.length > 1) item.aliases = ok.slice(1);
      else delete item.aliases;
      kept.push(item);
    }
    return kept;
  };
  // Plurals count as the same spelling in the game, so a form may not be
  // another answer's form plus "s".
  return { claimAll, owners };
}

// Every built question on disk by id (data/ except the easy file, and packs/), for "pool:".
let lookup = null;
function bankLookup() {
  if (lookup) return lookup;
  lookup = new Map();
  for (const dir of ["data", "packs"]) {
    for (const f of readdirSync(join(root, dir)).filter((f) => f.endsWith(".json") && f !== "easy.json" && f !== "index.json")) {
      const bank = JSON.parse(readFileSync(join(root, dir, f), "utf8"));
      for (const q of Array.isArray(bank.prompts) ? bank.prompts : []) if (!lookup.has(q.id)) lookup.set(q.id, q);
    }
  }
  return lookup;
}

function buildPrompt(path, packId) {
  const parsed = parseSource(path, packId);
  const { prompt, meta, traps, decoys } = parsed;
  let answers = parsed.answers;
  if (meta.curated) {
    // Reuse another prompt's hand-picked lines; this file's own lines win.
    const mine = new Map(answers.map((a) => [a.answer, a]));
    const theirs = parseSource(join(dirname(path), meta.curated), null).answers.filter((a) => !mine.has(a.answer));
    answers = [...answers, ...theirs.map((a) => ({ ...a, tier: Math.min(a.tier, 5), lore: undefined }))].sort((a, b) => a.tier - b.tier);
  }
  const exact = prompt.exact === true;
  let all = answers;
  let tail = [];
  if (meta.listing) {
    const listing = loadListing(meta.listing);
    const bySymbol = new Map();
    for (const row of listing) for (const s of row.symbols) bySymbol.set(s, row);
    const used = new Set();
    all = [];
    for (const a of answers) {
      // A curated line starts with the ticker: "1 AAPL | Apple | iPhone maker"
      // A leading "+NYSE:" or "+NASDAQ:" adds a company the snapshot lacks.
      const forced = a.answer.match(/^\+([A-Z]+):(.+)$/);
      if (forced && !meta.listing.startsWith(forced[1].toLowerCase())) continue;
      const symbol = forced ? forced[2] : a.answer;
      const names = a.aliases ?? [];
      const row = bySymbol.get(symbol) ?? (forced ? { name: names[0], short: names[0], symbols: [symbol] } : null);
      if (!row) continue; // listed on the other exchange, or gone
      used.add(row);
      if (meta.mode === "tickers") {
        all.push({ answer: symbol, aliases: row.symbols.filter((s) => s !== symbol), tier: a.tier, lore: a.lore ?? `${names[0] ?? row.short}.` });
      } else {
        const out = { answer: names[0] ?? row.short, aliases: [...names.slice(1), row.short, row.name, ...row.symbols], tier: a.tier };
        if (a.lore) out.lore = a.lore;
        all.push(out);
      }
    }
    const tailTier = Number(meta.tail ?? 5);
    for (const row of listing) {
      if (used.has(row)) continue;
      if (meta.mode === "tickers") tail.push({ answer: row.symbols[0], aliases: row.symbols.slice(1), tier: tailTier, lore: `${row.short}.` });
      else tail.push({ answer: row.short, aliases: [row.name], tier: tailTier });
    }
    for (const a of [...all, ...tail]) if (a.aliases && a.aliases.length === 0) delete a.aliases;
  }
  if (meta.pool) {
    // "pool: bones, organs": a broad question also accepts everything these
    // narrower questions accept, one tier deeper (4 at least, 5 at most) and
    // without lore, wherever its own lines do not already cover the spelling.
    const ownKey = new Map();
    for (const o of all) for (const f of [o.answer, ...(o.aliases ?? [])]) for (const k of keysOf(f, exact)) if (!ownKey.has(k)) ownKey.set(k, o);
    for (const id of meta.pool.split(",").map((x) => x.trim()).filter(Boolean)) {
      const from = bankLookup().get(id);
      if (!from) throw new Error(`${path}: pool names unknown question "${id}"`);
      for (const a of from.answers) {
        // A pooled answer that this question already names (any spelling in
        // common) is the same thing: its other spellings join that answer, so a
        // slip of "Koala" is never credited as a deeper pooled "Native bear".
        const forms = [a.answer, ...(a.aliases ?? [])];
        const home = forms.map((f) => ownKey.get(keysOf(f, exact)[0])).find(Boolean);
        if (home) {
          home.aliases = [...(home.aliases ?? []), ...forms];
          continue;
        }
        const out = { answer: a.answer, tier: Math.min(5, Math.max(4, a.tier + 1)) };
        if (a.aliases?.length) out.aliases = [...a.aliases];
        tail.push(out);
      }
    }
  }
  const s = settle(prompt.id, all, traps, decoys, exact);
  const outAnswers = s.claimAll(all, "answer");
  const outTraps = s.claimAll(traps, "trap");
  const decoyItems = s.claimAll(decoys.map((d) => ({ answer: d })), "decoy");
  const outTail = s.claimAll(tail, "tail");
  const out = { id: prompt.id, text: prompt.text, category: prompt.category };
  if (prompt.flavor) out.flavor = prompt.flavor;
  if (prompt.rules) out.rules = prompt.rules;
  if (exact) out.exact = true;
  for (const k of ["section", "asOf", "source"]) if (prompt[k]) out[k] = prompt[k];
  out.answers = [...outAnswers, ...outTail];
  if (outTraps.length) out.traps = outTraps;
  if (decoyItems.length) out.decoys = decoyItems.map((d) => d.answer);
  return out;
}

// ---------------------------------------------------- easy daily file ----
// The easy daily questions are written in the same plain-text format, in
// data/src/easy/*.txt (each names its own category), and built into
// data/easy.json. They are ordinary daily questions once built.
const easyDir = join(root, "data", "src", "easy");
if (existsSync(easyDir)) {
  const prompts = readdirSync(easyDir).filter((f) => f.endsWith(".txt")).sort().map((f) => buildPrompt(join(easyDir, f), null));
  if (prompts.length) {
    writeFileSync(join(root, "data", "easy.json"), JSON.stringify({ prompts }) + "\n");
    console.log(`easy daily questions: ${prompts.length} prompts, ${prompts.reduce((n, q) => n + q.answers.length, 0)} answers`);
  }
}

// ---------------------------------------------------- more daily file ----
// More Classic daily questions, written in the same plain-text format in
// data/src/daily/*.txt (each names its own category), are built into
// data/daily-more.json. Unlike the easy file they are planned into Classic
// dives like any question in data/<category>.json.
const moreDir = join(root, "data", "src", "daily");
if (existsSync(moreDir)) {
  const prompts = readdirSync(moreDir).filter((f) => f.endsWith(".txt")).sort().map((f) => buildPrompt(join(moreDir, f), null));
  if (prompts.length) {
    writeFileSync(join(root, "data", "daily-more.json"), JSON.stringify({ prompts }) + "\n");
    console.log(`more daily questions: ${prompts.length} prompts, ${prompts.reduce((n, q) => n + q.answers.length, 0)} answers`);
  }
}

// Every daily question in data/, by id, for the reused questions below.
const daily = new Map();
for (const f of readdirSync(join(root, "data")).filter((f) => f.endsWith(".json"))) {
  const bank = JSON.parse(readFileSync(join(root, "data", f), "utf8"));
  for (const q of Array.isArray(bank.prompts) ? bank.prompts : []) daily.set(q.id, q);
}

// ----------------------------------------------------------------- main ----

const index = [];
for (const packId of readdirSync(srcDir).sort()) {
  const dir = join(srcDir, packId);
  const metaPath = join(dir, "pack.json");
  if (!existsSync(metaPath)) continue;
  const pack = JSON.parse(readFileSync(metaPath, "utf8"));
  if (pack.id !== packId) throw new Error(`${metaPath}: id should be "${packId}"`);
  // A .txt file is a hand-written source. A .json file is a daily question
  // reused under a pack id: while that question is in data/, its wording,
  // answers, refusals and decoys are taken from there on every build, so a
  // pack never accepts less than the daily game. The .json file is rewritten
  // to match, and stands alone for questions that are not in data/ yet.
  const prompts = readdirSync(dir).filter((f) => /^\d.*\.(txt|json)$/.test(f)).sort().map((f) => {
    if (f.endsWith(".txt")) return buildPrompt(join(dir, f), packId);
    const file = join(dir, f);
    const text = readFileSync(file, "utf8");
    let copied = JSON.parse(text);
    if (!copied.id?.startsWith(`${packId}-`)) throw new Error(`${f}: id must start with "${packId}-"`);
    const live = daily.get(copied.id.slice(packId.length + 1));
    if (live) {
      const fresh = { id: copied.id };
      for (const [k, v] of Object.entries(live)) if (k !== "id") fresh[k] = v;
      for (const k of ["section", "asOf", "source"]) if (copied[k]) fresh[k] = copied[k];
      copied = fresh;
      const out = JSON.stringify(copied, null, 1);
      if (out !== text) { writeFileSync(file, out); note(`${copied.id}: refreshed from the daily question`); }
    }
    return copied;
  });
  if (prompts.length === 0) continue; // a pack with no questions yet is not published
  writeFileSync(join(outDir, `${packId}.json`), JSON.stringify({ pack, prompts }) + "\n");
  const answers = prompts.reduce((n, p) => n + p.answers.length, 0);
  index.push({ ...pack, file: `${packId}.json`, prompts: prompts.length, answers });
  console.log(`${packId}: ${prompts.length} prompts, ${answers} answers`);
}
index.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
writeFileSync(join(outDir, "index.json"), JSON.stringify({ packs: index }, null, 1) + "\n");
if (!quiet) for (const n of notes) console.log(`note  ${n}`);

// ---------------------------------------------------- difficulty labels ----
// data/difficulty.json is built, never edited by hand, from data/src/difficulty.txt
// (lines "easy: id, id, ..." and "hard: id, id, ..."; # starts a comment) and the
// easy daily file: every question in data/easy.json is easy and asked only in
// Easy mode ("easyOnly"), so the Classic plan never moves for them. A class
// pack's copy of a daily question (<pack>-<daily id>) takes the daily label
// unless it has its own. Anything unlabelled is medium.
{
  const labels = new Map();
  const src = join(root, "data", "src", "difficulty.txt");
  if (existsSync(src)) {
    for (const raw of readFileSync(src, "utf8").split("\n")) {
      const line = raw.replace(/#.*/, "").trim();
      if (!line) continue;
      const m = line.match(/^(easy|hard):\s*(.*)$/);
      if (!m) throw new Error(`data/src/difficulty.txt: cannot read line "${line}"`);
      for (const id of m[2].split(",").map((x) => x.trim()).filter(Boolean)) {
        if (labels.has(id) && labels.get(id) !== m[1]) throw new Error(`data/src/difficulty.txt: "${id}" is labelled both easy and hard`);
        labels.set(id, m[1]);
      }
    }
  }
  const easyFile = join(root, "data", "easy.json");
  const easyOnly = existsSync(easyFile) ? JSON.parse(readFileSync(easyFile, "utf8")).prompts.map((p) => p.id) : [];
  for (const id of easyOnly) labels.set(id, "easy");
  for (const entry of index) {
    const packId = entry.file.replace(/\.json$/, "");
    for (const p of JSON.parse(readFileSync(join(outDir, entry.file), "utf8")).prompts) {
      const daily = p.id.slice(packId.length + 1);
      if (!labels.has(p.id) && labels.has(daily)) labels.set(p.id, labels.get(daily));
    }
  }
  const difficulty = Object.fromEntries([...labels].sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(join(root, "data", "difficulty.json"), JSON.stringify({ difficulty, easyOnly: [...easyOnly].sort() }, null, 1) + "\n");
  const count = (lv) => [...labels.values()].filter((v) => v === lv).length;
  console.log(`difficulty: ${count("easy")} easy, ${count("hard")} hard (${easyOnly.length} asked only in Easy mode)`);
}
