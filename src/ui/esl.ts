// The ESL help's pieces of screen, shared by the solo dive and a class phone:
// the word bank, the speak button, and the list of words others gave. See
// src/game/esl.ts for what the help does and when.

import { eslHtmlLang, eslLabel, loadGlossary, translateWord, wordBank, type BankWord } from '../game/esl';
import type { PromptDef } from '../game/types';
import '../styles/esl.css';
import { h } from './dom';
import { canListen, canSpeak, listen, speak, type Listening } from './speech';

const SPEAKER = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const MIC = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

/** A label in English with the player's language after it. */
export function bilingual(name: Parameters<typeof eslLabel>[0], cls = ''): HTMLElement {
  const l = eslLabel(name);
  return h('span', { class: `esl-label ${cls}`.trim() }, h('span', { lang: 'en' }, l.en), l.tr ? h('span', { class: 'esl-tr', lang: eslHtmlLang() }, ` · ${l.tr}`) : null);
}

/** A button that says an English word aloud; nothing where the browser has no voice. */
export function hearButton(en: string, onTap?: () => void): HTMLElement | null {
  if (!canSpeak()) return null;
  return h('button', {
    class: 'esl-hear',
    type: 'button',
    'aria-label': `${eslLabel('hear').en}: ${en}`,
    onmousedown: (e: Event) => e.preventDefault(),
    onclick: () => {
      onTap?.();
      speak(en);
    },
    html: SPEAKER,
  });
}

/** One English word, its translation beside it, and a way to hear it. */
export function wordChip(en: string, tr: string | null = translateWord(en), tag: 'li' | 'span' = 'li'): HTMLElement {
  return h(tag, { class: 'esl-word' }, h('span', { class: 'esl-en', lang: 'en' }, en), tr ? h('span', { class: 'esl-tr', lang: eslHtmlLang() }, tr) : null, hearButton(en));
}

/**
 * The word bank: a button that opens a few English answers with their
 * translations. `onOpen` hears when it is opened (the dive keeps that).
 */
export function wordBankBlock(prompt: PromptDef, seed: string, opts: { open?: boolean; onOpen?: () => void; focusBack?: () => void } = {}): HTMLElement | null {
  if (prompt.exact || !prompt.answers.some((a) => a.tier <= 2)) return null;
  const wrap = h('div', { class: 'esl-bank' });
  const list = () => {
    const ws: BankWord[] = wordBank(prompt, 5, seed);
    return h('div', { class: 'esl-bank-open' }, h('p', { class: 'esl-bank-k' }, bilingual('bank')), h('ul', { class: 'esl-words', 'aria-label': eslLabel('bank').en }, ...ws.map((w) => wordChip(w.en, w.tr))));
  };
  if (opts.open) {
    wrap.append(list());
    // The translations may still be on their way: show them once they are here.
    void loadGlossary().then(() => wrap.isConnected && wrap.replaceChildren(list()));
  } else {
    const btn = h('button', {
      class: 'btn ghost esl-bank-btn',
      type: 'button',
      onmousedown: (e: Event) => e.preventDefault(),
      onclick: () => {
        btn.disabled = true;
        void loadGlossary().then(() => {
          if (!btn.isConnected) return;
          btn.replaceWith(list());
          opts.onOpen?.();
          opts.focusBack?.();
        });
      },
    }) as HTMLButtonElement;
    btn.append(bilingual('bankShow'));
    wrap.append(btn);
  }
  return wrap;
}

/**
 * The speak button beside the answer line. It listens for an answer in English
 * and hands over what was heard, best guess first; `onHeard` returns true when
 * one of them was taken, else the best guess is left in the line to fix.
 */
export function micButton(input: HTMLInputElement, onHeard: (heard: string[]) => boolean, note: (msg: string) => void): HTMLElement | null {
  if (!canListen()) return null;
  let on: Listening | null = null;
  const btn = h('button', { class: 'btn ghost esl-mic', type: 'button', 'aria-pressed': 'false', onmousedown: (e: Event) => e.preventDefault(), html: MIC });
  btn.append(bilingual('mic'));
  const reset = () => {
    on = null;
    btn.classList.remove('is-on');
    btn.setAttribute('aria-pressed', 'false');
  };
  btn.addEventListener('click', () => {
    if (on) {
      on.stop();
      return;
    }
    if (input.disabled) return;
    on = listen();
    if (!on) return;
    btn.classList.add('is-on');
    btn.setAttribute('aria-pressed', 'true');
    const l = eslLabel('listening');
    note(l.tr ? `${l.en} · ${l.tr}` : l.en);
    void on.heard.then((heard) => {
      reset();
      if (!btn.isConnected || input.disabled) return;
      if (!heard.length) {
        const n = eslLabel('noMic');
        note(n.tr ? `${n.en} · ${n.tr}` : n.en);
        return;
      }
      if (!onHeard(heard)) {
        input.value = heard[0];
        input.focus();
      }
    });
  });
  return btn;
}

/** The words others gave, with their translations, to learn from after a question. */
export function othersBlock(words: string[], heading: HTMLElement = bilingual('others')): HTMLElement | null {
  if (!words.length) return null;
  return h('section', { class: 'esl-others', 'aria-label': eslLabel('others').en }, h('h3', { class: 'esl-others-k' }, heading), h('ul', { class: 'esl-words' }, ...words.map((w) => wordChip(w))));
}

/** The corrected spelling, in plain English, with the player's language beside it. */
export function spellNote(line: { before: string; answer: string; after: string }, note: string | null): HTMLElement {
  return h('p', { class: 'slip esl-spell', lang: 'en' }, line.before, h('span', { class: 'spelt' }, line.answer), line.after, hearButton(line.answer), note ? h('span', { class: 'esl-tr', lang: eslHtmlLang() }, ` ${note}`) : null);
}
