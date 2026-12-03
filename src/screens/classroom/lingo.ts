// A diver's own language in a class: English, Simplified Chinese or Japanese.
// Only the diver's phone changes. The big screen, the relay and the answers the
// deep credits stay in English. The class packs' questions are translated ahead
// of time and published beside them (packs/i18n/<lang>/<pack>.json), so nothing
// is sent to a translation service and a question reads the same for everyone.

import { localNamesFor } from '../../game/local-names';
import { packOfTopic } from '../../game/topics';
import { readStore, writeStore } from '../seance/parts';

export type Lang = 'en' | 'zh' | 'ja';
export const LANGS: Array<{ id: Lang; name: string; html: string }> = [
  { id: 'en', name: 'English', html: 'en' },
  { id: 'zh', name: '简体中文', html: 'zh-Hans' },
  { id: 'ja', name: '日本語', html: 'ja' },
];

const LANG_KEY = 'cthulhoo.v1.classLang';
const isLang = (v: unknown): v is Lang => v === 'en' || v === 'zh' || v === 'ja';
let current: Lang = (() => {
  const kept = readStore(LANG_KEY);
  return isLang(kept) ? kept : 'en';
})();

export const classLang = (): Lang => current;
export function setClassLang(lang: Lang): void {
  current = lang;
  writeStore(LANG_KEY, lang);
}
/** The lang attribute for text in the diver's language. */
export const htmlLang = (lang: Lang = current): string => LANGS.find((l) => l.id === lang)?.html ?? 'en';

// ------------------------------------------------------------------ the questions

export interface Translated {
  text: string;
  rules?: string;
}

type Book = Record<string, Translated>;
const books = new Map<string, Promise<Book>>();
const ready = new Map<string, Book>();

/** The class pack a question belongs to, by its id ("finance-ratios" is finance's). */
export const packOfPrompt = (id: string): string | null => {
  const m = /^([a-z]+)-[a-z0-9]/.exec(id);
  return m ? m[1] : null;
};

function cleanBook(raw: unknown): Book {
  const out: Book = {};
  const prompts = raw && typeof raw === 'object' ? (raw as { prompts?: unknown }).prompts : null;
  if (!prompts || typeof prompts !== 'object') return out;
  for (const [id, v] of Object.entries(prompts as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const { text, rules } = v as { text?: unknown; rules?: unknown };
    if (typeof text !== 'string' || !text.trim() || text.length > 300) continue;
    out[id] = typeof rules === 'string' && rules.trim() && rules.length <= 400 ? { text, rules } : { text };
  }
  return out;
}

/** Fetch one pack's translations into a language, once. Never rejects: a pack not translated is an empty book. */
export function loadBook(lang: Lang, pack: string, base = document.baseURI): Promise<Book> {
  const key = `${lang}/${pack}`;
  let p = books.get(key);
  if (!p) {
    p = fetch(new URL(`packs/i18n/${lang}/${pack}.json`, base), { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then(cleanBook, () => ({}))
      .then((b) => {
        ready.set(key, b);
        return b;
      });
    // A lost line may come back: let a later call try again.
    p.then((b) => {
      if (!Object.keys(b).length) books.delete(key);
    });
    books.set(key, p);
  }
  return p;
}

/** A question in the diver's language, if its translation is already here. */
export function translatedNow(id: string, lang: Lang = current): Translated | null {
  if (lang === 'en') return null;
  const pack = packOfPrompt(id);
  return (pack && ready.get(`${lang}/${pack}`)?.[id]) || null;
}

/** A question in the diver's language, fetching its pack's translations if need be. */
export async function translated(id: string, lang: Lang = current): Promise<Translated | null> {
  if (lang === 'en') return null;
  const pack = packOfPrompt(id);
  if (!pack) return null;
  return (await loadBook(lang, pack))[id] ?? null;
}

/** Fetch ahead the translations of the packs a class has ticked. */
export function prefetchTopics(topics: string[] | undefined, lang: Lang = current): void {
  if (lang === 'en') return;
  for (const t of topics ?? []) {
    const pack = packOfTopic(t);
    if (pack && /^[a-z]+$/.test(pack)) void loadBook(lang, pack);
  }
}

/** Whether a question also takes answers in Chinese or Japanese (countries, cities, elements…). */
export const takesLocalNames = (id: string): boolean => localNamesFor(id).size > 0;

// ------------------------------------------------------------------ the words around them

export interface Words {
  language: string;
  yourName: string;
  namePlaceholder: string;
  sign: string;
  signNote: string;
  sit: string;
  back: string;
  joinTitle: string;
  youAreIn: string;
  first: string;
  seated(n: number): string;
  watchFirst: string;
  watchNext: string;
  question(n: number, of: number): string;
  blitz: string;
  placeholder: string;
  another: string;
  seal: string;
  answered(a: number, of: number): string;
  classSaid(n: number): string;
  sealed: string;
  from(input: string): string;
  /** A refused answer, quoted the way the language quotes. */
  said(name: string, text: string): string;
  staysSealed: string;
  outSurfacing: string;
  wentOut: string;
  surfacing: string;
  sealedN(n: number): string;
  nothingSealed: string;
  countSealed(n: number): string;
  refused: string;
  unknown: string;
  ambiguous: string;
  decoy: string;
  already: string;
  lineLost: string;
  tenSec: string;
  fiveSec: string;
  english: string;
  noTranslation: string;
  localOk: string;
  englishOnly: string;
  surfaceKicker(q: string): string;
  yourAnswer: string;
  yourN(n: number): string;
  none: string;
  whatClassSaid: string;
  differentN(n: number): string;
  deepKnew: string;
  nobodyGave: string;
  deepest: string;
  tables: string;
  lone: string;
  voices(n: number): string;
  place(rank: number, seats: number, metres: string): string;
  more(n: number): string;
  surfaced: string;
  herald: string;
  finished(rank: number): string;
  over: string;
  stay: string;
  leave: string;
  tiers: string[];
}

const ZH: Words = {
  language: '语言',
  yourName: '你的名字',
  namePlaceholder: '同学们怎么称呼你',
  sign: '课堂暗号',
  signNote: '暗号在大屏幕上：一个英文单词加三个数字，比如 DAGON-247。',
  sit: '入座',
  back: '返回',
  joinTitle: '加入课堂',
  youAreIn: '你已入座',
  first: '你是第一个入座的。',
  seated: (n) => `已有 ${n} 人入座。`,
  watchFirst: '请看大屏幕，老师马上出第一道题。',
  watchNext: '请看大屏幕，老师会出下一道题。',
  question: (n, of) => `第 ${n} 题，共 ${of} 题`,
  blitz: '快问快答',
  placeholder: '写下一个答案…',
  another: '再写一个…',
  seal: '封存',
  answered: (a, of) => `${a}/${of} 人已作答`,
  classSaid: (n) => `全班已给出 ${n} 个答案`,
  sealed: '已封存：',
  from: (input) => `（你写的是“${input}”）`,
  said: (name, text) => `${name}：“${text}”。`,
  staysSealed: '烛火熄灭之前，答案一直封存。',
  outSurfacing: '烛火已灭，答案正在浮现。',
  wentOut: '烛火熄灭了。',
  surfacing: '答案正在浮现。',
  sealedN: (n) => `你封存了 ${n} 个答案，它们正在浮现。`,
  nothingSealed: '这次什么也没有封存。',
  countSealed: (n) => `已封存 ${n} 个答案`,
  refused: '深渊不收',
  unknown: '深渊不认识这个答案。换个写法，用英文再试一次。',
  ambiguous: '这个写法能指好几个答案，请写得更具体些。',
  decoy: '很接近了，但深渊不收这个答案。',
  already: '这个答案你已经给过了。',
  lineLost: '与地面的连接断了。恢复后再发一次。',
  tenSec: '烛火还剩十秒。',
  fiveSec: '还剩五秒。',
  english: '英文原题',
  noTranslation: '这道题还没有中文翻译，下面是英文原题。',
  localOk: '可以用英文作答，也可以直接写中文名称。',
  englishOnly: '请用英文作答。',
  surfaceKicker: (q) => `${q} · 答案浮现`,
  yourAnswer: '你的答案',
  yourN: (n) => `你的 ${n} 个答案`,
  none: '烛火熄灭前，你没有封存答案。',
  whatClassSaid: '全班的答案',
  differentN: (n) => `${n} 个不同的答案`,
  deepKnew: '深渊知道的',
  nobodyGave: '没有人给出的最罕见的答案。',
  deepest: '潜得最深的人',
  tables: '各桌',
  lone: '只有你一人',
  voices: (n) => `${n} 人`,
  place: (rank, seats, m) => `你排第 ${rank} 名（共 ${seats} 人），深度 ${m} 米。`,
  more: (n) => `还有 ${n} 个`,
  surfaced: '课堂已浮出水面',
  herald: '你是深渊使者',
  finished: (rank) => `你得了第 ${rank} 名`,
  over: '课堂结束了',
  stay: '老师如果再开一轮，请留在座位上。',
  leave: '离开课堂',
  tiers: ['寻常', '奇异', '隐晦', '秘奥', '禁忌', '不可名状'],
};

const JA: Words = {
  language: '言語',
  yourName: '名前',
  namePlaceholder: 'クラスでの呼び名',
  sign: 'クラスの合言葉',
  signNote: '合言葉は大きな画面に出ています。DAGON-247 のような英単語と3桁の数字です。',
  sit: '席に着く',
  back: '戻る',
  joinTitle: 'クラスに参加',
  youAreIn: '参加しました',
  first: 'あなたが最初の参加者です。',
  seated: (n) => `${n}人が着席しています。`,
  watchFirst: '大きな画面を見てください。先生が最初の問題を出します。',
  watchNext: '大きな画面を見てください。先生が次の問題を出します。',
  question: (n, of) => `第${n}問（全${of}問）`,
  blitz: 'ブリッツ',
  placeholder: '答えを入力…',
  another: 'もう一つ…',
  seal: '封印',
  answered: (a, of) => `${of}人中${a}人が回答`,
  classSaid: (n) => `クラス全体で${n}個の答え`,
  sealed: '封印：',
  from: (input) => `（入力：「${input}」）`,
  said: (name, text) => `${name}：「${text}」。`,
  staysSealed: 'ろうそくが消えるまで、答えは封印されたままです。',
  outSurfacing: 'ろうそくが消えました。答えが浮かび上がります。',
  wentOut: 'ろうそくが消えました。',
  surfacing: '答えが浮かび上がります。',
  sealedN: (n) => `${n}個の答えを封印しました。浮かび上がります。`,
  nothingSealed: '今回は何も封印しませんでした。',
  countSealed: (n) => `${n}個を封印済み`,
  refused: '却下',
  unknown: '深淵はこの答えを知りません。英語でもう一度試してください。',
  ambiguous: 'いくつかの答えに当てはまります。もう少し詳しく書いてください。',
  decoy: '惜しいですが、深淵はこの答えを受け取りません。',
  already: 'その答えはもう出しています。',
  lineLost: '接続が切れました。戻ったらもう一度送ってください。',
  tenSec: 'ろうそくは残り10秒です。',
  fiveSec: '残り5秒です。',
  english: '英語の原文',
  noTranslation: 'この問題にはまだ日本語訳がありません。英語の原文を表示しています。',
  localOk: '英語で答えても、日本語の名前で答えても大丈夫です。',
  englishOnly: '英語で答えてください。',
  surfaceKicker: (q) => `${q}・答えが浮かび上がる`,
  yourAnswer: 'あなたの答え',
  yourN: (n) => `あなたの答え（${n}個）`,
  none: 'ろうそくが消える前に答えを封印できませんでした。',
  whatClassSaid: 'クラスの答え',
  differentN: (n) => `${n}種類の答え`,
  deepKnew: '深淵が知っていた答え',
  nobodyGave: '誰も出さなかった、いちばん珍しい答え。',
  deepest: 'いちばん深く潜った人',
  tables: 'テーブル',
  lone: 'あなただけ',
  voices: (n) => `${n}人`,
  place: (rank, seats, m) => `${seats}人中${rank}位、深さ${m}m。`,
  more: (n) => `ほか${n}個`,
  surfaced: 'クラスが浮上しました',
  herald: 'あなたが深淵の使者です',
  finished: (rank) => `${rank}位でした`,
  over: 'クラスは終わりました',
  stay: '先生がもう一回やるときは、そのまま席にいてください。',
  leave: 'クラスを出る',
  tiers: ['凡庸', '奇妙', '難解', '秘儀', '禁忌', '名状しがたき'],
};

/** The diver's words, or null in English (the screens keep their own English). */
export const words = (lang: Lang = current): Words | null => (lang === 'zh' ? ZH : lang === 'ja' ? JA : null);
export const WORDS = { zh: ZH, ja: JA };
