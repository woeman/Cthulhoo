// A diver's side of the Convocation, on their own phone: waiting for the host,
// answering by candlelight (one answer in a classic question, every one they can
// in a blitz), and reading how they and the class did once the answers surface.

import { lenientRemark } from '../../game/lenient';
import { eslLabel, eslOn, eslSpellLine, eslSpellNote, gentleMatch, loadGlossary, noteWord } from '../../game/esl';
import { matchAnswer } from '../../game/matcher';
import type { PromptDef } from '../../game/types';
import { bilingual, micButton, othersBlock, spellNote, wordBankBlock } from '../../ui/esl';
import { filedUnder } from '../../game/packs';
import { pickLine } from '../../game/theme';
import type { Leniency } from '../../game/types';
import type { ClassAnswerRow, ClassView } from '../../party/class-types';
import { DEAF_MS, type ClassHeard, type ClassRefusal } from '../../party/class-link';
import { signSpoken } from '../../party/codes';
import { fmtMetres, h } from '../../ui/dom';
import { lenientNode } from '../../ui/lenient';
import { handSvg } from '../seance/art';
import { questionBlock, riseMs } from '../seance/candle';
import { sameWords } from '../seance/model';
import { addTry, answerForm, CandleRow, sealEl, signEl, tierName, unsaidList, type FormParts } from '../seance/parts';
import { Scene, uniq, type Ctx } from '../seance/scene';
import { htmlLang, prefetchTopics, takesLocalNames, translated, translatedNow, words, type Words } from './lingo';
import { answerList, boutLine, classLine, classStandings, lanternsEl, MODE_COPY, mySide, nth, placeOf, plural, questionOf, tableBoard, tableName, tableRows, tableStyle } from './parts';

/** Where this diver's table stands, in words: "Kraken is 2nd of 4 tables". */
function tableLine(view: ClassView): string | null {
  const t = view.you?.table;
  if (!t || !view.config.tables) return null;
  const rows = tableRows(view);
  const mine = rows.find((r) => r.table === t);
  if (!mine) return null;
  return `${tableName(t)} is ${nth(mine.rank)} of ${rows.length} tables, at ${fmtMetres(mine.total)} m.`;
}

/** Marks text written in the diver's own language. */
const langAttr = (): Record<string, string> => (words() ? { lang: htmlLang() } : {});

function waitLine(n: number): string {
  const w = words();
  return n ? (w?.watchNext ?? 'Watch the big screen. The host will ask the next question.') : (w?.watchFirst ?? 'Watch the big screen. The host will ask the first question.');
}

/** "Question 3 of 10", in the diver's language. */
function questionLine(view: Pick<ClassView, 'n' | 'config'>): string {
  const w = words();
  return w ? w.question(view.n, Math.max(view.n, view.config.questions)) : questionOf(view);
}

// ------------------------------------------------------------------ the lobby

export interface DiverLobbyActions {
  table(table: number): void;
}

/** Seated and waiting: who you are to the class, your table if there are tables, and how it will be held. */
export class DiverLobbyScene extends Scene {
  readonly key = 'cv-lobby';
  private count: HTMLElement;
  private read: HTMLElement;
  private tables: HTMLElement;
  private view: ClassView;

  constructor(
    ctx: Ctx,
    view: ClassView,
    private actions: DiverLobbyActions,
  ) {
    super(ctx);
    this.view = view;
    const titleId = uniq('cv-lobby');
    this.count = h('p', { class: 'cv-here' });
    this.read = h('p', { class: 'sc-config-read' });
    this.tables = h('section', { class: 'plate cv-pick-table', 'aria-label': 'Your table', hidden: true });
    this.el = h(
      'div',
      { class: 'sc-scene cv-diver-lobby', 'aria-labelledby': titleId },
      h(
        'div',
        { class: 'sc-sign-block cv-seated' },
        h('p', { class: 'kicker', ...langAttr() }, words()?.youAreIn ?? 'You are in'),
        this.heading('h2', view.you?.name ?? 'Seated', 'cv-seated-name', titleId),
        signEl(view.sign, signSpoken(view.sign), 'sc-sign cv-seated-sign'),
        this.count,
      ),
      this.tables,
      h('div', { class: 'sc-wait' }, h('p', { class: 'sc-wait-line', ...langAttr() }, waitLine(view.n)), this.read),
    );
    this.update(view);
  }

  update(view: ClassView) {
    const tablesWere = this.view.config.tables;
    this.view = view;
    const w = words();
    this.count.textContent = view.seats <= 1 ? (w?.first ?? 'You are the first to sit down.') : (w?.seated(view.seats) ?? `${plural(view.seats, 'diver')} seated.`);
    if (w) this.count.setAttribute('lang', htmlLang());
    prefetchTopics(view.config.topics);
    this.read.textContent = `${classLine(view.config)}. ${MODE_COPY[view.config.mode].how}`;
    const n = view.config.tables;
    this.tables.hidden = !n;
    if (!n) return;
    const mine = view.you?.table ?? 0;
    const row = h('div', { class: 'cv-table-opts', role: 'group', 'aria-label': 'Move to another table' });
    for (let t = 1; t <= n; t++) {
      const b = h(
        'button',
        { class: `cv-table-opt${t === mine ? ' is-mine' : ''}`, type: 'button', style: tableStyle(t), 'aria-pressed': String(t === mine) },
        h('span', { class: 'cv-table-opt-n' }, tableName(t)),
        h('span', { class: 'cv-table-opt-c' }, plural(view.tableSeats?.[t] ?? 0, 'diver')),
      );
      b.addEventListener('click', () => {
        if (t === this.view.you?.table) return;
        this.click();
        this.actions.table(t);
      });
      row.append(b);
    }
    const focused = this.tables.contains(document.activeElement) ? [...this.tables.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
    this.tables.replaceChildren(h('h3', { class: 'sc-h' }, 'Your table ', h('span', { class: 'sc-count', style: tableStyle(mine) }, tableName(mine))), row, h('p', { class: 'cv-table-note' }, `Sit with your friends: tap a table to move to it. ${view.config.mode === 'last' ? 'Your table takes its turns together, and anyone at it may answer.' : 'A table wins its deepest different answers.'}`));
    if (focused >= 0) (row.children[focused] as HTMLElement | undefined)?.focus({ preventScroll: true });
    if (tablesWere !== n || (mine && mine !== this.told)) {
      this.told = mine;
      this.env.announce(`You are at table ${tableName(mine)}.`);
    }
  }

  private told = 0;
}

// ------------------------------------------------------------------ a question burning

export interface DiverAskActions {
  /** Say an answer to the deep. False when it could not be said (the line is down). */
  say(text: string): boolean;
}

export class DiverAskScene extends Scene {
  readonly key: string;
  private clock: CandleRow;
  private parts: FormParts;
  private slot: HTMLElement;
  private count: HTMLElement;
  private mine: HTMLElement;
  private tally: HTMLElement;
  private sealed: string[] = [];
  private pending = 0;
  private locked = false;
  private warned = new Set<number>();
  private blitz: boolean;
  private view: ClassView;
  private w: Words | null = null;
  private q: HTMLElement;
  private rules: HTMLElement | null;
  private flavor: HTMLElement | null;
  private english: HTMLElement;
  private qnote: HTMLElement | null = null;
  /** ESL help: the question whole, answers and all, when it can be had on this phone. */
  private full: PromptDef | null = null;
  /** ESL help: a spelling read gently, sent as the answer it is close to. */
  private gentle: { input: string; answer: string } | null = null;

  constructor(
    ctx: Ctx,
    key: string,
    view: ClassView,
    private actions: DiverAskActions,
  ) {
    super(ctx);
    this.key = key;
    this.view = view;
    this.blitz = view.config.mode === 'blitz';
    const prompt = view.prompt!;
    const qid = uniq('cv-q');
    const rid = uniq('cv-rules');
    // In the diver's own language when the question has been translated; the English stays beside it.
    const w = (this.w = words());
    const tx = w ? translatedNow(prompt.id) : null;
    const { q, rules, flavor } = questionBlock(tx ? { ...prompt, text: tx.text, rules: tx.rules ?? prompt.rules } : prompt, qid, rid);
    this.q = q;
    this.rules = rules;
    this.flavor = flavor;
    this.english = h('p', { class: 'cv-q-english', hidden: true });
    this.qnote = w ? h('p', { class: 'cv-q-note', lang: htmlLang() }, takesLocalNames(prompt.id) ? w.localOk : w.englishOnly) : null;
    if (tx) this.translate(tx);
    else if (w)
      void translated(prompt.id).then((t) => {
        if (this.gone) return;
        if (t) this.translate(t);
        else if (this.qnote) this.qnote.textContent = `${w.noTranslation} ${this.qnote.textContent}`;
      });
    const filed = filedUnder(this.env.theme, prompt);
    this.parts = answerForm(prompt.rules ? `${qid} ${rid}` : qid, () => this.env.sound?.key?.());
    if (w) {
      this.parts.input.placeholder = w.placeholder;
      this.parts.button.textContent = w.seal;
      this.parts.button.setAttribute('lang', htmlLang());
    }
    if (this.blitz) {
      this.parts.input.placeholder = w?.another ?? 'Another name…';
      this.parts.input.setAttribute('enterkeyhint', 'send');
    }
    this.clock = new CandleRow({
      now: () => this.ctx.now(),
      litAt: view.litAt,
      deadline: view.deadline,
      reduced: ctx.reduced,
      count: Math.max(view.n, view.config.questions),
      index: view.n - 1,
      onSecond: (secs) => this.second(secs),
      onOut: () => this.burntOut(),
    });
    this.count = h('p', { class: 'cv-in' });
    this.tally = h('p', { class: 'cv-tally', hidden: true });
    this.mine = h('ul', { class: 'cv-mine', 'aria-label': 'Your sealed answers' });
    this.slot = h('div', { class: 'sc-answer-slot' }, this.parts.form);
    const madCat = filed ? h('p', { class: 'category' }, filed) : null;
    const plate = h(
      'div',
      { class: 'plate question-plate sc-qplate' },
      h('p', { class: 'kicker', ...langAttr() }, `${questionLine(view)}${this.blitz ? ` · ${w?.blitz ?? 'Blitz'}` : ''}`),
      madCat,
      q,
      rules,
      flavor,
      this.english,
      this.qnote,
      h('div', { class: 'sc-wick' }, this.clock.el, h('div', { class: 'sc-wick-side' }, this.count)),
      this.slot,
      this.parts.feedback,
      this.blitz ? h('div', { class: 'cv-mine-wrap' }, this.tally, this.mine) : null,
      this.parts.tries,
    );
    this.el = h('div', { class: `sc-scene sc-candle-scene cv-ask${this.blitz ? ' is-blitz' : ''}`, 'aria-labelledby': qid }, plate);
    if (eslOn()) void this.eslTools(plate, prompt.id);
    this.parts.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit();
    });
    this.bindKeyboard();
    this.stops.push(() => this.clock.stop());
    for (const t of view.you?.tries ?? []) addTry(this.parts.tries, t);
    const had = view.you?.sealed ?? [];
    for (const s of had) this.seal(s.input, s.answer, false);
    if (had.length && !this.blitz) this.focus = q;
    else {
      this.focus = this.parts.input;
      this.focusDelay = Math.min(riseMs(prompt.text, ctx.reduced), 900);
    }
    this.clock.start();
    this.later(() => this.mad(madCat), 50);
    this.update(view);
  }

  /** Show the question in the diver's language, with the English below it. */
  private translate(t: { text: string; rules?: string }) {
    const lang = htmlLang();
    const prompt = this.view.prompt;
    if (this.q.textContent !== t.text) this.q.textContent = t.text;
    this.q.setAttribute('lang', lang);
    if (this.rules && t.rules) {
      this.rules.textContent = t.rules;
      this.rules.setAttribute('lang', lang);
    }
    if (this.flavor) this.flavor.hidden = true;
    if (prompt && this.w) {
      this.english.replaceChildren(h('span', { class: 'cv-q-english-k', lang }, this.w.english), h('span', { lang: 'en' }, prompt.text));
      this.english.hidden = false;
    }
  }

  /** ESL help on a class phone: the speak button, and the word bank once the question is here whole. */
  private async eslTools(plate: HTMLElement, id: string) {
    const tools = h('div', { class: 'esl-tools' });
    const mic = micButton(
      this.parts.input,
      (heard) => {
        const full = this.full;
        const pick = full ? (heard.find((t) => matchAnswer(full, t).kind === 'accept') ?? heard.find((t) => gentleMatch(full, t))) : null;
        if (!pick) return false;
        this.parts.input.value = pick;
        this.submit();
        return true;
      },
      (msg) => this.note(msg),
    );
    if (mic) tools.append(mic);
    plate.insertBefore(tools, this.parts.feedback);
    try {
      await Promise.all([loadGlossary(), this.env.topics?.ensure([id])]);
    } catch {
      return;
    }
    if (this.gone) return;
    this.full = this.env.byId.get(id) ?? null;
    const bank = this.full ? wordBankBlock(this.full, String(this.view.n), { focusBack: () => this.parts.input.focus() }) : null;
    if (bank) tools.append(bank);
  }

  private submit() {
    if (this.locked || this.pending || (!this.blitz && this.sealed.length)) return;
    let text = this.parts.input.value.trim();
    if (!text) {
      this.parts.input.focus();
      return;
    }
    // ESL help: a spelling close enough to one answer, and to nothing wrong, is sent as that answer.
    this.gentle = null;
    if (eslOn() && this.full && matchAnswer(this.full, text).kind === 'reject') {
      const g = gentleMatch(this.full, text);
      if (g) {
        this.gentle = { input: text, answer: g.answer };
        text = g.answer;
      }
    }
    if (!this.actions.say(text)) {
      this.note(this.w?.lineLost ?? 'The line to the surface is lost. Say it again when it comes back.');
      return;
    }
    // The deep answers from the surface: hold the line until it does.
    this.parts.button.setAttribute('aria-busy', 'true');
    // No word back at all: the line stalled and is being dialled again. Say so, and keep the answer in the box to send again.
    this.pending = this.later(() => {
      this.release();
      if (!this.gone && !this.locked && (this.blitz || !this.sealed.length)) this.note(this.w?.lineLost ?? 'The line to the surface is lost. Say it again when it comes back.');
    }, DEAF_MS + 1000);
  }

  private release() {
    if (this.pending) clearTimeout(this.pending);
    this.pending = 0;
    this.parts.button.removeAttribute('aria-busy');
  }

  /** The deep took it. */
  heard(hd: ClassHeard) {
    this.release();
    if (this.gone) return;
    this.seal(hd.input, hd.answer, true, hd.lenient);
  }

  /** The deep would not take it: the daily's own words for why. */
  refuse(r: ClassRefusal) {
    this.release();
    if (this.gone || (!this.blitz && this.sealed.length)) return;
    const fb = this.parts.feedback;
    fb.textContent = '';
    const w = this.w;
    if (r.verdict === 'said') {
      const words = w?.already ?? r.reason ?? 'You have already given that one.';
      fb.append(h('span', { class: 'sc-note' }, words));
      this.env.announce(words);
    } else {
      const lines = this.env.theme.refused.lines;
      // A trap's own reason is the bank's, in English; the rest are said in the diver's language.
      const line = r.verdict === 'trap' && r.reason ? r.reason : w ? (r.verdict === 'decoy' ? w.decoy : r.verdict === 'ambiguous' ? w.ambiguous : w.unknown) : pickLine(r.verdict === 'decoy' ? lines.decoy : r.verdict === 'ambiguous' ? lines.ambiguous : lines.unknown, this.view.prompt?.id ?? '', r.text);
      const name = w?.refused ?? this.env.theme.refused.name;
      fb.append(h('span', { class: 'said', ...langAttr() }, w ? w.said(name, r.text) : `${name}: “${r.text}”.`), ' ', h('span', r.verdict === 'trap' && r.reason ? {} : langAttr(), line));
      this.env.shout(`${name}: ${r.text}. ${line}`);
      addTry(this.parts.tries, r.text);
      this.env.sound?.refuse?.();
      this.env.buzz?.(45);
      const form = this.parts.form;
      form.classList.remove('shake');
      void form.offsetWidth;
      if (!this.ctx.reduced) form.classList.add('shake');
    }
    this.parts.input.value = '';
    if (!this.locked) this.parts.input.focus();
    requestAnimationFrame(() => this.keepInView());
  }

  /** A quiet word under the line that is not a refusal (the line is down, the candle has gone out). */
  note(message: string) {
    this.release();
    const fb = this.parts.feedback;
    fb.textContent = '';
    fb.append(h('span', { class: 'sc-note' }, message));
    this.env.announce(message);
  }

  private seal(input: string, answer: string, say: boolean, lenient?: Leniency) {
    if (this.sealed.includes(answer)) return;
    this.sealed.push(answer);
    const w = this.w;
    // ESL help: a gently read spelling is shown right, in plain words, and kept to practise.
    const gentle = this.gentle && this.gentle.answer === answer ? this.gentle : null;
    if (gentle) input = gentle.input;
    const slip = say && eslOn() ? (gentle ?? (!sameWords(input, answer) && this.full && matchAnswer(this.full, input).kind === 'accept' && keyDiffers(input, answer) ? { input, answer } : null)) : null;
    const spell = slip ? spellNote(eslSpellLine(answer, `${this.view.prompt?.id ?? ''}|${slip.input}`), eslSpellNote()) : null;
    if (say && eslOn() && this.view.prompt) noteWord({ en: answer, promptId: this.view.prompt.id, question: this.view.prompt.text, why: gentle ? 'spelling' : 'said', ...(gentle ? { typed: gentle.input } : {}) });
    const style = this.view.you?.table ? tableStyle(this.view.you.table) : '--sitter: var(--color-glow)';
    // A borderline answer the deep let through: this diver is told so, on their own screen and no other.
    const stretch = lenient ? lenientRemark(this.env.theme.lenient.lines, lenient, this.view.prompt?.id ?? '') : null;
    if (!this.blitz) {
      const panel = h(
        'div',
        { class: `sc-sealed${stretch ? ' has-lenient' : ''}${spell ? ' has-spell' : ''}`, role: 'status', style },
        h('span', { class: 'sc-sealed-hand', html: handSvg() }),
        h('p', { class: 'sc-sealed-line' }, h('span', langAttr(), w?.sealed ?? 'Sealed: '), h('q', {}, answer), w ? (sameWords(input, answer) ? '' : w.from(input)) : '.'),
        stretch ? lenientNode('p', 'sc-sealed-lenient', stretch) : null,
        spell,
        h('p', { class: 'sc-sealed-sub', ...langAttr() }, this.clock.isOut ? (w?.outSurfacing ?? 'The candle is out. The answers are surfacing.') : (w?.staysSealed ?? 'It stays sealed until the candle is out.')),
      );
      this.parts.input.blur();
      this.slot.replaceChildren(panel);
      this.parts.feedback.textContent = '';
      if (say) this.env.announce(w ? `${w.sealed}${answer}。${w.staysSealed}` : `Sealed: ${answer}. ${stretch ? `${stretch.text} ` : ''}It stays sealed until the candle is out.`);
    } else {
      this.mine.prepend(h('li', { class: 'cv-mine-a' }, answer));
      this.tally.hidden = false;
      this.tally.textContent = w?.countSealed(this.sealed.length) ?? `${plural(this.sealed.length, 'answer')} sealed`;
      const fb = this.parts.feedback;
      fb.textContent = '';
      fb.append(h('span', { class: 'cv-took' }, h('span', langAttr(), w?.sealed ?? 'Sealed: '), h('q', {}, answer), sameWords(input, answer) ? (w ? '' : '.') : (w?.from(input) ?? `, from “${input}”.`)));
      if (stretch) fb.append(' ', lenientNode('span', 'cv-lenient', stretch));
      if (spell) fb.append(spell);
      this.parts.input.value = '';
      if (say) {
        this.env.announce(w ? `${w.sealed}${answer}。${w.countSealed(this.sealed.length)}` : `Sealed: ${answer}. ${stretch ? `${stretch.text} ` : ''}${plural(this.sealed.length, 'answer')} so far.`);
        if (!this.locked) this.parts.input.focus();
      }
    }
    if (say) {
      this.env.sound?.click?.();
      this.env.buzz?.(20);
    }
  }

  /** The class as it answers, and anything of this diver's sealed on another of their screens. */
  update(view: ClassView) {
    this.view = view;
    const w = this.w;
    this.count.textContent = this.blitz ? (w?.classSaid(view.said) ?? `${plural(view.said, 'answer')} from the class`) : (w?.answered(view.answered, Math.max(view.here, view.answered)) ?? `${view.answered} of ${Math.max(view.here, view.answered)} have answered`);
    if (w) this.count.setAttribute('lang', htmlLang());
    for (const s of view.you?.sealed ?? []) this.seal(s.input, s.answer, false);
    for (const t of view.you?.tries ?? []) addTry(this.parts.tries, t);
  }

  private second(secs: number) {
    if (secs <= 5 && secs > 0) this.env.sound?.tick?.(secs <= 3);
    if ((secs === 10 || secs === 5) && !this.warned.has(secs) && (this.blitz || !this.sealed.length)) {
      this.warned.add(secs);
      this.env.announce(secs === 10 ? (this.w?.tenSec ?? 'Ten seconds of candle left.') : (this.w?.fiveSec ?? 'Five seconds left.'));
    }
  }

  private burntOut() {
    this.locked = true;
    this.release();
    this.parts.input.disabled = true;
    this.parts.button.disabled = true;
    const w = this.w;
    if (this.blitz) {
      const n = this.sealed.length;
      this.slot.replaceChildren(h('div', { class: 'sc-sealed is-out', role: 'status', ...langAttr() }, h('p', { class: 'sc-sealed-line' }, w?.wentOut ?? 'The candle is out.'), h('p', { class: 'sc-sealed-sub' }, n ? (w?.sealedN(n) ?? `You sealed ${plural(n, 'answer')}. They are surfacing.`) : (w?.nothingSealed ?? 'Nothing was sealed this time.'))));
      this.parts.feedback.textContent = '';
      this.env.announce(w ? `${w.wentOut}${w.sealedN(n)}` : `The candle is out. You sealed ${plural(n, 'answer')}.`);
      this.env.buzz?.([60, 40, 60]);
    } else if (!this.sealed.length) {
      this.slot.replaceChildren(h('div', { class: 'sc-sealed is-out', role: 'status', ...langAttr() }, h('p', { class: 'sc-sealed-line' }, w?.wentOut ?? 'The candle went out.'), h('p', { class: 'sc-sealed-sub' }, w?.surfacing ?? 'The answers are surfacing.')));
      this.env.announce(w?.wentOut ?? 'The candle went out.');
      this.env.buzz?.([60, 40, 60]);
    } else {
      const sub = this.slot.querySelector('.sc-sealed-sub');
      if (sub) sub.textContent = w?.outSurfacing ?? 'The candle is out. The answers are surfacing.';
    }
  }

  /** Keep the candle, the answer line and any refusal in sight above a phone's keyboard. */
  private keepInView() {
    const input = this.parts.input;
    if (this.gone || document.activeElement !== input) return;
    const screen = this.ctx.screen;
    const view = screen.getBoundingClientRect();
    const below = (el: Element) => el.getBoundingClientRect().bottom + 8 - view.bottom;
    const wickTop = this.clock.el.getBoundingClientRect().top - 6;
    const room = Math.max(0, wickTop - view.top);
    const down = Math.max(below(this.parts.form), this.parts.feedback.textContent ? Math.min(below(this.parts.feedback), room) : 0);
    if (down > 0) screen.scrollTop += down;
    else if (wickTop < view.top) screen.scrollTop -= Math.min(view.top - wickTop, Math.max(0, -below(this.parts.form)));
  }

  private bindKeyboard() {
    const onView = () => {
      const f = requestAnimationFrame(() => this.keepInView());
      this.frames.push(f);
    };
    const vv = window.visualViewport;
    vv?.addEventListener('resize', onView);
    vv?.addEventListener('scroll', onView);
    window.addEventListener('resize', onView);
    this.parts.input.addEventListener('focus', () => this.later(() => this.keepInView(), 320));
    this.stops.push(() => {
      vv?.removeEventListener('resize', onView);
      vv?.removeEventListener('scroll', onView);
      window.removeEventListener('resize', onView);
    });
  }
}

// ------------------------------------------------------------------ the answers surface

/** One of this diver's own answers, once revealed: what they said, how rare, how many said it, how deep. */
function myAnswer(theme: Ctx['env']['theme'], a: { input: string; answer: string; tier: number; voices: number; depth: number }, bout = false): HTMLElement {
  const w = words();
  return h(
    'li',
    { class: `cv-answer${a.voices === 1 && !bout ? ' is-lone' : ''}`, 'data-tier': String(a.tier), style: `--tier-color: var(--color-tier-${a.tier})` },
    sealEl(a.tier, 'seal cv-answer-seal'),
    h('span', { class: 'cv-answer-a' }, a.answer, a.input && !sameWords(a.input, a.answer) ? h('span', { class: 'cv-answer-from' }, w ? ` ${w.from(a.input)}` : ` from “${a.input}”`) : null),
    h('span', { class: 'cv-answer-t', ...langAttr() }, w?.tiers[a.tier - 1] ?? tierName(theme, a.tier)),
    // In a bout every answer is named once, so there is no chorus to count.
    h('span', { class: 'cv-answer-who', ...langAttr() }, bout ? '' : a.voices === 1 ? (w?.lone ?? 'a lone voice') : (w?.voices(a.voices) ?? `${a.voices} voices`)),
    h('span', { class: 'cv-answer-d' }, `+${fmtMetres(a.depth)}`, h('span', { class: 'u' }, ' m')),
  );
}

/** Where this diver stands in the class, as a sentence. */
function placeLine(view: ClassView): string {
  const you = view.you;
  if (!you) return '';
  const w = words();
  return w ? w.place(you.rank, view.seats, fmtMetres(you.total)) : `You are ${placeOf(you.rank, view.seats)}, at ${fmtMetres(you.total)} m.`;
}

/** The deepest few, with this diver's own row added below when they are not among them. */
function deepestBoard(view: ClassView, gains: boolean, marks?: (id: string) => HTMLElement | null): HTMLElement {
  const rows = [...(view.standings ?? [])];
  const you = view.you;
  if (you && !rows.some((r) => r.id === you.id)) rows.push({ id: you.id, name: you.name, table: you.table, total: you.total, gain: you.outcome?.gain ?? 0, rank: you.rank });
  return classStandings(rows, { you: you?.id, gains, tables: !!view.config.tables, ...(marks ? { marks } : {}) });
}

/** Whether two spellings are more than a case or spacing apart (a slip the deep forgave). */
function keyDiffers(a: string, b: string): boolean {
  return a.toLowerCase().replace(/[^a-z0-9]/g, '') !== b.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * ESL help: the words the class gave that this diver did not, to read and hear.
 * When the diver gave nothing, the commonest go on their word list to practise.
 */
function classWords(rows: ClassAnswerRow[], mine: string[], prompt?: { id: string; text: string }): HTMLElement | null {
  const said = new Set(mine);
  const others = [...rows]
    .filter((r) => !said.has(r.answer))
    .sort((a, b) => b.voices - a.voices || a.tier - b.tier)
    .slice(0, 6)
    .map((r) => r.answer);
  if (prompt && !mine.length) for (const en of others.slice(0, 3)) noteWord({ en, promptId: prompt.id, question: prompt.text, why: 'missed' });
  const l = eslLabel('others');
  const block = othersBlock(others, bilingual('others'));
  if (block) {
    block.setAttribute('aria-label', l.en);
    // The translations may still be on their way.
    void loadGlossary().then(() => {
      const fresh = block.isConnected ? othersBlock(others, bilingual('others')) : null;
      if (fresh) block.replaceWith(fresh);
    });
  }
  return block;
}

export class DiverRevealScene extends Scene {
  readonly key: string;

  constructor(ctx: Ctx, key: string, view: ClassView) {
    super(ctx);
    this.key = key;
    const theme = this.env.theme;
    const result = view.result;
    const out = view.you?.outcome;
    const titleId = uniq('cv-reveal');
    // A bout of last diver standing: who stood last, and whether that was this diver's side.
    const bout = result?.last;
    const tables = !!view.config.tables;
    const side = bout ? mySide(view, bout.sides) : -1;
    const stood = !!bout && bout.winner >= 0 && bout.winner === side;
    const won = bout ? (stood ? (tables ? 'Your table is the last standing' : 'You are the last diver standing') : boutLine(bout, tables)) : '';
    const mine = h('section', { class: 'plate cv-yours', 'aria-label': bout ? 'What you named' : 'Your answer' });
    const gave = out?.answers ?? [];
    const gained = h('span', { class: 'sc-count cv-gain' }, `+${fmtMetres(out?.gain ?? 0)} m`);
    const w = bout ? null : words();
    if (!gave.length) {
      mine.append(h('p', { class: 'cv-yours-none', ...(w ? { lang: htmlLang() } : {}) }, bout ? (stood && !tables ? 'You named nothing, and still stood last.' : 'You named nothing in this bout.') : (w?.none ?? 'The candle went out before you sealed an answer.')));
      if (bout && out?.gain) mine.prepend(h('h3', { class: 'sc-h' }, 'For standing last', gained));
    } else {
      const best = [...gave].sort((a, b) => b.depth - a.depth);
      mine.append(
        h('h3', { class: 'sc-h', ...(w ? { lang: htmlLang() } : {}) }, bout ? (gave.length === 1 ? 'You named' : `You named ${gave.length}`) : gave.length === 1 ? (w?.yourAnswer ?? 'Your answer') : (w?.yourN(gave.length) ?? `Your ${gave.length} answers`), gained),
        h('ul', { class: 'cv-answers is-mine' }, ...best.slice(0, 12).map((a) => myAnswer(theme, a, !!bout))),
      );
      if (best.length > 12) mine.append(h('p', { class: 'cv-answer-more' }, w?.more(best.length - 12) ?? `and ${plural(best.length - 12, 'more')}`));
      if (bout && stood && !tables) mine.append(h('p', { class: 'cv-answer-more' }, `and ${fmtMetres(bout.bonus)} m for standing last`));
    }
    const place = h('p', { class: 'cv-place', ...langAttr() }, placeLine(view));
    const qid = result?.prompt.id ?? view.prompt?.id ?? '';
    const qText = (qid && translatedNow(qid)?.text) || (result?.prompt.text ?? view.prompt?.text ?? '');
    const tline = tableLine(view);
    const rows: ClassAnswerRow[] = result?.answers ?? [];
    const lit = (pick: (s: NonNullable<typeof bout>['sides'][number]) => boolean) => {
      const at = bout?.sides.find(pick);
      return bout && at ? lanternsEl(at.lanterns, bout.lanterns, 'cv-board-lanterns') : null;
    };
    const parts: Array<HTMLElement | null> = [
      h(
        'header',
        { class: 'sc-reveal-head' },
        h('p', { class: 'kicker', ...(w ? { lang: htmlLang() } : {}) }, w ? w.surfaceKicker(questionLine(view)) : `${questionOf(view)} · ${bout ? 'the bout is over' : 'the answers surface'}`),
        this.heading('h2', qText, 'sc-reveal-q cv-reveal-q', titleId),
        bout ? h('p', { class: `cv-hr-won${stood ? ' is-yours' : ''}` }, `${won}.`, stood && tables ? h('span', { class: 'cv-hr-bonus' }, ` +${fmtMetres(bout.bonus)} m for the table`) : null) : null,
      ),
      mine,
      h('div', { class: 'cv-place-block' }, place, tline ? h('p', { class: 'cv-place-table' }, tline) : null),
      rows.length
        ? h(
            'section',
            { class: 'plate cv-said', 'aria-label': bout ? 'What was named' : 'What the class said' },
            h('h3', { class: 'sc-h', ...(w ? { lang: htmlLang() } : {}) }, bout ? 'What was named' : (w?.whatClassSaid ?? 'What the class said'), h('span', { class: 'sc-count' }, bout ? plural(result?.given ?? rows.length, 'answer') : (w?.differentN(result?.given ?? rows.length) ?? plural(result?.given ?? rows.length, 'different answer')))),
            answerList(theme, rows, { given: result?.given, bout: !!bout }),
          )
        : null,
      !bout && eslOn() ? classWords(rows, gave.map((a) => a.answer), result?.prompt) : null,
      result?.unsaid.length ? h('section', { class: 'sc-unsaid', ...(w ? { lang: htmlLang() } : {}) }, h('h3', { class: 'sc-h sc-unsaid-k' }, w?.deepKnew ?? 'What the deep knew'), h('p', { class: 'sc-unsaid-sub' }, bout ? 'The rarest answers nobody named.' : (w?.nobodyGave ?? 'The rarest answers nobody gave.')), unsaidList(theme, result.unsaid)) : null,
      tables ? h('section', { class: 'plate cv-board', 'aria-label': 'The tables' }, h('h3', { class: 'sc-h', ...langAttr() }, words()?.tables ?? 'The tables'), tableBoard(tableRows(view, result?.tables), { you: view.you?.table, gains: true, ...(bout ? { marks: (t: number) => lit((s) => s.table === t) } : {}) })) : null,
      h('section', { class: 'plate cv-board', 'aria-label': 'The deepest divers' }, h('h3', { class: 'sc-h', ...langAttr() }, words()?.deepest ?? 'The deepest'), deepestBoard(view, true, bout && !tables ? (id: string) => lit((s) => s.id === id) : undefined)),
      h('div', { class: 'sc-wait' }, h('p', { class: 'sc-wait-line', ...langAttr() }, words()?.watchNext ?? 'Watch the big screen. The host asks the next question.')),
    ];
    this.el = h('div', { class: `sc-scene cv-reveal${bout ? ' is-bout' : ''}`, 'aria-labelledby': titleId }, ...parts);
    const gain = out?.gain ?? 0;
    this.env.announce(`${bout ? `The bout is over. ${won}. ` : ''}${gave.length || gain ? `You sank ${fmtMetres(gain)} metres.` : bout ? 'You named nothing.' : 'You sealed nothing.'} ${placeLine(view)}`);
    if (gain > 0) this.later(() => this.env.sound?.accept?.(Math.max(1, ...gave.map((a) => a.tier))), 300);
    this.ctx.sink(view.you?.total ?? 0);
  }
}

// ------------------------------------------------------------------ the end

export interface DiverEndActions {
  leave(): void;
}

export class DiverEndScene extends Scene {
  readonly key = 'cv-end';

  constructor(ctx: Ctx, view: ClassView, actions: DiverEndActions) {
    super(ctx);
    const titleId = uniq('cv-end');
    const you = view.you;
    const first = (view.standings ?? []).filter((s) => s.rank === 1 && s.total > 0);
    const won = !!you && first.some((s) => s.id === you.id);
    const w = words();
    const leave = h('button', { class: 'btn ghost', type: 'button', ...langAttr() }, w?.leave ?? 'Leave the class');
    leave.addEventListener('click', () => {
      this.click();
      actions.leave();
    });
    const tline = tableLine(view);
    this.el = h(
      'div',
      { class: 'sc-scene cv-end', 'aria-labelledby': titleId },
      h(
        'header',
        { class: 'sc-reveal-head cv-end-head' },
        h('p', { class: 'kicker', ...langAttr() }, w?.surfaced ?? 'The class has surfaced'),
        this.heading('h2', won ? (w?.herald ?? 'You are the Herald of the Deep') : you ? (w?.finished(you.rank) ?? `You finished ${placeOf(you.rank, view.seats)}`) : (w?.over ?? 'The class is over'), 'cv-end-title', titleId),
        you ? h('p', { class: 'cv-end-depth' }, fmtMetres(you.total), h('span', { class: 'u' }, ' m')) : null,
        tline ? h('p', { class: 'cv-place-table' }, tline) : null,
      ),
      view.config.tables ? h('section', { class: 'plate cv-board', 'aria-label': 'The tables' }, h('h3', { class: 'sc-h', ...langAttr() }, w?.tables ?? 'The tables'), tableBoard(tableRows(view), { you: you?.table })) : null,
      h('section', { class: 'plate cv-board', 'aria-label': 'The deepest divers' }, h('h3', { class: 'sc-h', ...langAttr() }, w?.deepest ?? 'The deepest'), deepestBoard(view, false)),
      h('div', { class: 'sc-actions' }, h('p', { class: 'sc-hint', ...langAttr() }, w?.stay ?? 'Stay seated if the host holds another round.'), leave),
    );
    this.env.announce(you ? `The class has surfaced. You finished ${placeOf(you.rank, view.seats)}, at ${fmtMetres(you.total)} metres.` : 'The class has surfaced.');
    this.ctx.sink(you?.total ?? 0);
  }
}
