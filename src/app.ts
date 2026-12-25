import { loadBank, type Bank } from './game/bank';
import { PROMPTS_PER_DAY, dateKeyForDay, dayNumberFor, easyPromptsForDay, localDateKey, msUntilNextDay, practiceQueue, practiceRank, promptsForDay, repairDive } from './game/daily';
import { matchAnswer } from './game/matcher';
import { omenById, omenForDay } from './game/omens';
import { SANITY, clampSanity, depthFor, isBellQuestion, sanityAfterAnswer, timeLimitMs, totalDepth } from './game/scoring';
import { shareDive, shareText } from './game/share';
import { computeStats } from './game/stats';
import { careerDay, computeCareer, type Career } from './game/career';
import { resultsNews, titleNews, type News } from './game/news';
import { personaFor } from './game/persona';
import { computeSigils } from './game/sigils';
import { isEphemeral, loadTopics, saveTopics, keepCensus, loadCensusKept, loadDays, loadDisputes, loadFlag, loadNumber, loadRiddles, loadSettings, loadSightings, loadStory, keepStory, playerId, saveDay, saveFlag, saveNumber, saveSettings, saveSighting } from './game/storage';
import { lenientFor, lenientRemark, type Leniency } from './game/lenient';
import { slipRemark } from './game/slips';
import { easyHint } from './game/hint';
import { ESL_LANGS, drillCheck, drillWord, eslHtmlLang, eslLabel, eslOn, eslSettings, eslSpellLine, eslSpellNote, forgetWord, gentleMatch, loadGlossary, noteWord, othersSaid, revisionIds, setEsl, translateWord, wordList, type EslLang } from './game/esl';
import { bilingual, hearButton, micButton, othersBlock, spellNote, wordBankBlock, wordChip } from './ui/esl';
import { speak } from './ui/speech';
import { cultRankFor, landmarkFor, pickLine, tierDef, zoneFor } from './game/theme';
import { TopicBook, filedUnder, packFetcher } from './game/packs';
import { dealByTopic, dropCopies, packOfTopic } from './game/topics';
import { topicPicker } from './ui/topics';
import type { AnswerDef, AnswerRecord, DayRecord, PromptDef, Settings, ThemeCopy, Tier } from './game/types';
import { Sound, guardSound } from './audio/engine';
import { Music } from './audio/music';
import { Abyss } from './render/abyss';
import { fmtMetres, focusables, h, risingWords, sleep } from './ui/dom';
import { ICONS } from './ui/icons';
import { MadText, calmAll, icon, madden, madnessForDepth, sealSvg, wordmarkMarkup } from './ui/art';
import { careerGainPlate, careerStrip, countUp, telegramEl } from './ui/career';
import { disputeBlock } from './ui/disputes';
import { lenientNode } from './ui/lenient';
import { disputesTravel, sendDisputes } from './party/dispute-send';
import { bestiaryBody, sightingCard } from './ui/bestiary';
import { loadPlate } from './ui/plates';
import { SIGHTING_TIER, sightingAlong, type Sighting } from './game/bestiary';
import { disputesText } from './game/disputes';
import { ascentLedger } from './ui/ascent-ledger';
import { logbookScreen, type Keepsake } from './screens/logbook';
import { STORY, storyBody, storyFacts, storyNote, storyNotice, storyProgress } from './screens/story';
import { breathsLeft, codexPages, loadRiddleDeck, todaysRiddle, type RiddleDeck, type RiddleResult } from './game/riddles';
import { codexBody, riddleScreen } from './screens/riddle';
import { classScreen } from './screens/classroom';
import { installVisions } from './ui/visions';
import { revisionScreen } from './screens/revision';
import { cultBody, loadPass, postDiveToCult, seanceScreen, type SeanceEnv } from './screens/seance';
import { loadCult } from './screens/cult';
import { loadClassPlace } from './party/class-link';
import { censusRead, censusReport, disputesRead, hasRelay, loadSeat } from './party/online';
import { deskText, type DisputeRow } from './party/disputes';
import { CENSUS_MIN, airLine, censusLine, censusRows, censusWait, diversSaid, outOfAir, shareTag, type CensusCount } from './party/census';
import { relayId } from './screens/seance/model';
import { collectRelics, reliquaryBody, reliquaryNote } from './screens/reliquary';
import { approachReef, ascentEntry, ascentUnlocked, openAscent } from './screens/ascent';
import { freeDiveLogBody, freeDiveScreen } from './screens/freedive';
import { oracleLine } from './game/freedive';
import { archiveBody, archiveLit } from './screens/archive';
import { playPrologue, prologueDue } from './screens/prologue';
import { loadFreeDive } from './game/storage';
import { ARTIFACT } from './env';
import { applyDepth } from '../art/js/depth.js';

// The camera always sits a little below the score depth, so the first question
// is asked underwater rather than on the waterline.
const CAM_OFFSET = 40;
const TITLE_DEPTH = -32;
/** The riddle is read in the Gloaming, where the light begins to fail. */
const RIDDLE_DEPTH = 640;
const cam = (score: number) => score + CAM_OFFSET;
// Browser chrome colour per zone (matches --color-ground in the art tokens).
const CHROME: Record<string, string> = {
  surface: '#e7ddc6',
  twilight: '#0f2530',
  midnight: '#061420',
  abyss: '#050b12',
  hadal: '#07040d',
  floor: '#07040d',
  city: '#07040d',
};
/** How long a new zone's name is left to be read before the next words rise over it. */
const BANNER_READ_MS = 2300;
/** Camera depth where the floor's own Eye is a third open (the renderer opens it from 6,650 m). */
const EYE_NEAR = 6760;
/** Below this visible height (the phone keyboard is up, or the phone is on its side) the question packs tighter. */
const SHORT_VIEW = 560;
/** A dive's questions still on their way after the plunge and this long: the diver is told the deep is slow. */
const FETCH_SAY_MS = 700;
/** The Reliquary fetches the questions of this many of its newest relics, for their lore, and waits this long for them. */
const RELIC_FETCH = 40;
const RELIC_WAIT_MS = 1500;
/** Reading today's log after a reload waits this long for its questions (the lore, the rarest answers). */
const LOG_WAIT_MS = 1500;
/** On mousedown: tapping a button beside the answer keeps the keyboard up instead of stealing focus. */
const keepFocus = (e: Event) => e.preventDefault();
const sentence = (s: string) => (s ? `${s[0].toUpperCase()}${s.slice(1)}${/[.?]$/.test(s) ? '' : '.'}` : '');
/** A tier's seal (the closed eye for no answer), coloured for its tier. */
const seal = (tier: number, cls = 'seal') => h('span', { class: cls, 'aria-hidden': 'true', style: `--tier-color: ${tier ? `var(--color-tier-${tier})` : 'var(--color-refused)'}`, html: sealSvg(tier || 'refused') });
/** The kit's large rarity medallion: a breathing disc with the seal in it. */
const medallion = (tier: number, size: number) =>
  h('figure', { class: 'cth-seal medallion', 'data-tier': tier ? String(tier) : 'refused', 'aria-hidden': 'true', style: `--size: ${size}px${tier ? '' : '; --tier-color: var(--color-refused)'}` }, h('div', { class: 'cth-seal__disc', html: sealSvg(tier || 'refused') }));

/** Signs already followed this visit: taken off whichever page of history the game lands on (see the Back guard). */
const droppedParams = new Set<string>();

/** Take a followed link's sign (?seance=, ?cult=) off the address, so a reload does not follow it again. */
function dropParams(...names: string[]) {
  for (const n of names) droppedParams.add(n);
  try {
    const url = new URL(location.href);
    if (!names.some((n) => url.searchParams.has(n))) return;
    for (const n of names) url.searchParams.delete(n);
    history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    /* a sandboxed page may not rewrite its own address */
  }
}

/** A title way down (the riddle, the séance): its glyph, its name, and how it stands. */
const modeButton = (iconName: Parameters<typeof icon>[0], name: string, note: string, state: string, onclick: () => void, disabled = false) =>
  h(
    'button',
    { class: 'mode-btn', type: 'button', 'data-state': state, disabled, onclick },
    h('span', { class: 'mode-btn__icon', 'aria-hidden': 'true', html: icon(iconName) }),
    h(
      'span',
      { class: 'mode-btn__text' },
      h('span', { class: 'mode-btn__name' }, name),
      h('span', { class: 'mode-btn__note' }, ...note.split(' · ').flatMap((part, i) => [i ? ' · ' : null, h('span', {}, part)])),
    ),
  );

type Sheet = { el: HTMLElement; close: (quiet?: boolean, restoreFocus?: boolean) => void };
type SheetOpts = { onClose?: () => void; actions?: HTMLElement[]; focus?: HTMLElement | null };

/** One answer's row in the log of a dive, kept so the census can fill it in when it arrives. */
interface LogRow {
  a: AnswerRecord;
  p: PromptDef | undefined;
  /** The tier's name under the answer, where its share goes. */
  t: HTMLElement;
  slot: HTMLElement;
  /** The bank's own guess at what everyone said, which the census replaces. */
  common: HTMLElement | null;
}

/** A daily answer told to the census: what came back, once it has. */
interface Heard {
  done: boolean;
  count: CensusCount | null;
  wait: Promise<CensusCount | null>;
}

export class App {
  private bank: Bank = loadBank();
  private riddles: RiddleDeck = loadRiddleDeck();
  private theme: ThemeCopy = this.bank.theme;
  /** The daily categories and the class packs: what a dive or a party can be asked about. */
  private topics = new TopicBook(this.bank, this.theme, packFetcher(document.baseURI));
  /** The topics of the practice dive in hand, for another like it. */
  private diveTopics: string[] | null = null;
  /** The day whose morrow's questions have been fetched ahead. */
  private aheadFor = 0;
  private settings: Settings = loadSettings();
  private sound = guardSound(new Sound());
  /** The recorded beds under the engine's own sound: by depth in a dive, their own in the séance. */
  private music = new Music(() => this.sound.musicBus(), document.baseURI);
  private abyss: Abyss;
  private reduced: boolean;
  private today = dayNumberFor(new Date());
  private rec: DayRecord | null = null;
  private token = 0; // bumps on every screen change so stale async flows stop
  private shown = TITLE_DEPTH; // last score depth pushed to the UI
  private zoneKey = '';
  private chromeZone = '';
  private loops: Array<() => void> = [];
  private sheets: Sheet[] = [];
  private sheetSeq = 0;
  private bannerEl: HTMLElement | null = null;
  private bannerAt = 0;
  private titleVisits = 0;
  private eyeIsOpen = false;
  /** The HUD's zone name, which the deep gets into as you sink. */
  private zoneText!: MadText;
  /** Set by the screen that cares when the visible area changes (keyboard up or down, rotation). */
  private onViewport: (() => void) | null = null;
  /** Each daily answer told to the census this visit, by day and question. */
  private heard = new Map<string, Heard>();
  /** What the phone's Back button does on the screen in view; null on the title, where Back leaves the game. */
  private backAction: (() => void) | null = null;
  /** Whether a page of the browser's history stands between this screen and leaving the game. */
  private guarded = false;
  /** Steps back through history made by the game itself, which are not the player's Back. */
  private skipPop = 0;

  private hud!: { el: HTMLElement; title: HTMLElement; num: HTMLElement; zone: HTMLElement; sound: HTMLButtonElement };
  private appEl!: HTMLElement;
  private stage!: HTMLElement;
  private sounding!: { el: HTMLElement; bob: HTMLElement };
  private toastEl!: HTMLElement;
  private live!: HTMLElement;
  private alert!: HTMLElement;

  constructor(private root: HTMLElement) {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = this.settings.reducedMotion === 'on' || (this.settings.reducedMotion === 'auto' && mq.matches);
    document.documentElement.classList.toggle('reduced-motion', this.reduced);
    const pin = Number(new URLSearchParams(location.search).get('scale')) || 0; // ?scale=2 for crisp screenshots
    this.abyss = new Abyss(document.body, { reducedMotion: this.reduced, pinScale: pin });
    if (!this.abyss.ok) document.documentElement.classList.add('no-webgl');
    this.abyss.jumpTo(TITLE_DEPTH);
    this.abyss.onDepth = (d) => this.onCamera(d);
    // Follow the device setting while the player has not chosen one.
    mq.addEventListener('change', () => {
      if (this.settings.reducedMotion === 'auto') this.setReduced(mq.matches);
    });
    this.buildShell();
    this.sound.setMuted(this.settings.muted);
    this.sound.setVolume(this.settings.volume);
    this.music.setEnabled(this.settings.music);
    this.syncMusic();
    // Music may only begin inside a tap or a key press. These run after the tapped button's own
    // handler, which is what starts the sound engine the music plays through.
    for (const type of ['click', 'keydown', 'touchend']) window.addEventListener(type, () => this.music.unlock(), { passive: true });
    this.bindGlobal();
    this.abyss.start();
    this.paintDepth(0, true);
  }

  // ================================================================= shell

  private buildShell() {
    const soundBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sound', 'data-sound-toggle': '', onclick: () => this.toggleSound() }) as HTMLButtonElement;
    // Settings in a sheet: opening it never leaves the dive, and the clock keeps running.
    const menu = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Settings', title: 'Settings', onclick: () => this.openSettings(), html: icon('settings') });
    const title = h('div', { class: 'hud-title' });
    const num = h('span', { class: 'num' }, '0');
    const zone = h('span', { class: 'zone' });
    const depth = h('div', { class: 'hud-depth' }, h('span', { class: 'visually-hidden' }, 'Depth '), num, h('span', { class: 'unit' }, ' m'), zone);
    const hud = h('header', { class: 'hud', hidden: true }, menu, title, depth, soundBtn);
    this.hud = { el: hud, title, num, zone, sound: soundBtn };
    this.zoneText = new MadText(zone, () => this.reduced);
    this.stage = h('main', { class: 'stage' });
    this.appEl = h('div', { class: 'app' }, hud, this.stage);
    // Live regions sit outside the app, so they still speak while a sheet makes the app inert.
    this.live = h('div', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
    this.alert = h('div', { class: 'visually-hidden', 'aria-live': 'assertive', 'aria-atomic': 'true' });
    const bob = h('div', { class: 'bob' });
    const sounding = h('aside', { class: 'sounding', 'aria-hidden': 'true', hidden: true });
    for (let m = 500; m < 7000; m += 500) sounding.append(h('div', { class: 'tick', style: `top:${(m / 7000) * 100}%` }));
    for (const z of this.theme.zones) if (z.from > 0 && z.from <= 7000) sounding.append(h('div', { class: 'tick zone', style: `top:${(z.from / 7000) * 100}%` }));
    sounding.append(bob);
    this.sounding = { el: sounding, bob };
    this.toastEl = h('div', { class: 'toast', role: 'status', hidden: true });
    this.root.append(this.appEl, sounding, this.toastEl, this.live, this.alert);
    this.renderSoundIcon();
  }

  private bindGlobal() {
    const unlock = () => {
      if (!this.settings.muted) void this.sound.start();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.sound.suspend();
      else {
        if (this.ascentOpen) this.abyss.stop();
        this.sound.resume();
      }
      this.syncMusic();
    });
    this.bindViewport();
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.bindBack();
  }

  // ===================================================== the phone's Back button
  //
  // The game is one page, so by itself the Back button (or the back swipe) would
  // leave it: mid-dive with the clock running, or out of a class. Away from the
  // title the game keeps one page of history in hand, and Back spends it: an open
  // sheet closes, a screen goes back the way its own Back button would, and a dive
  // or a class asks before it is left. On the title Back leaves, as it should.

  private bindBack() {
    if (ARTIFACT) return; // a sandboxed preview has no history of its own
    try {
      this.guarded = !!(history.state as { cthGuard?: boolean } | null)?.cthGuard;
    } catch {
      return;
    }
    window.addEventListener('popstate', () => {
      // The page of history landed on may still carry a sign that was followed and dropped: off it comes.
      if (droppedParams.size) dropParams(...droppedParams);
      if (this.skipPop > 0) {
        // The game's own step back has landed: whatever came up meanwhile is settled now.
        this.skipPop--;
        this.syncGuard();
        return;
      }
      this.guarded = false;
      const top = this.sheets[this.sheets.length - 1];
      if (top) top.close();
      else this.backAction?.();
      this.syncGuard();
    });
  }

  /** Keeps a page of history in hand exactly while Back has something to do here. */
  private syncGuard() {
    // While the game's own step back is on its way, history is left alone: it is settled when the step lands.
    if (ARTIFACT || this.skipPop > 0) return;
    const need = this.sheets.length > 0 || !!this.backAction;
    try {
      if (need && !this.guarded) {
        history.pushState({ ...((history.state as object | null) ?? {}), cthGuard: true }, '');
        this.guarded = true;
      } else if (!need && this.guarded) {
        this.guarded = false;
        this.skipPop++;
        history.back();
      }
    } catch {
      /* a sandboxed page may not write history: Back then leaves, as before */
    }
  }

  /** Back in the middle of a dive: asked first, since the air keeps running. */
  private askLeaveDive() {
    const rec = this.rec;
    if (!rec || rec.finished) return this.showTitle();
    const asking = !!rec.active;
    const stay = h('button', { class: 'btn primary', type: 'button' }, 'Keep diving') as HTMLButtonElement;
    const go = h('button', { class: 'btn ghost', type: 'button' }, 'Return to the surface') as HTMLButtonElement;
    const words = rec.practice
      ? 'A practice dive is not kept: leave now and it is gone.'
      : asking
        ? 'Your dive is kept, but the air of this question keeps running while you are away.'
        : 'Your dive is kept as it stands. Come back today and it carries on from the next question.';
    const sheet = this.sheet('Leave the dive?', [h('p', {}, words)], { actions: [stay, go], focus: stay });
    stay.addEventListener('click', () => sheet.close());
    go.addEventListener('click', () => {
      sheet.close(true, false);
      this.sound.click();
      this.showTitle();
    });
  }

  /**
   * The visible area. Android (interactive-widget=resizes-content) shrinks the
   * layout for the keyboard by itself; iOS lays the keyboard over the page, so
   * the app is fitted to the visual viewport instead. Pinch zoom is left alone.
   */
  private bindViewport() {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const update = () => {
      let visible = window.innerHeight;
      if (vv && Math.abs(vv.scale - 1) < 0.01) {
        visible = vv.height;
        root.style.setProperty('--kb', `${Math.round(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))}px`);
        root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
        root.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
      } else {
        root.style.setProperty('--kb', '0px');
        root.style.setProperty('--vvh', `${window.innerHeight}px`);
        root.style.setProperty('--vv-top', '0px');
      }
      root.classList.toggle('short', visible < SHORT_VIEW);
      this.onViewport?.();
    };
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    update();
  }

  /** Sheets: Escape closes the top one, and Tab stays inside it. */
  private onKey(e: KeyboardEvent) {
    const top = this.sheets[this.sheets.length - 1];
    if (!top) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      top.close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables(top.el);
    if (!items.length) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    const inside = !!active && items.includes(active);
    if (e.shiftKey && (active === first || !inside)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !inside)) {
      e.preventDefault();
      first.focus();
    }
  }

  private setReduced(on: boolean) {
    this.reduced = on;
    document.documentElement.classList.toggle('reduced-motion', on);
    this.abyss.setReducedMotion(on);
  }

  private renderSoundIcon() {
    const on = !this.settings.muted;
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-sound-toggle]')) {
      if (b.classList.contains('icon-btn')) {
        b.innerHTML = icon(on ? 'sound-on' : 'sound-off');
        b.setAttribute('aria-pressed', String(on));
        b.title = on ? 'Sound on' : 'Sound off';
      } else {
        b.title = on ? 'Sound on · best with headphones' : 'Sound off';
        b.setAttribute('aria-label', 'Sound');
        b.setAttribute('aria-pressed', String(on));
        b.innerHTML = icon(on ? 'sound-on' : 'sound-off');
      }
    }
  }

  private toggleSound() {
    this.settings.muted = !this.settings.muted;
    saveSettings(this.settings);
    if (!this.settings.muted) void this.sound.start();
    this.sound.setMuted(this.settings.muted);
    this.syncMusic();
    this.renderSoundIcon();
    this.sound.click();
  }

  /** Music plays only while sound is on and the tab is in sight. */
  private syncMusic() {
    this.music.setOn(!this.ascentOpen && !this.settings.muted && !document.hidden);
  }

  private toast(msg: string, ms = 2600) {
    this.toastEl.textContent = msg;
    this.toastEl.hidden = false;
    const t = this.toastEl;
    clearTimeout(Number(t.dataset.timer));
    t.dataset.timer = String(window.setTimeout(() => (t.hidden = true), ms));
  }

  /** Polite: read when the reader has finished what it is saying. */
  private announce(msg: string) {
    this.say(this.live, msg);
  }

  /** Assertive: read straight away (refusals). */
  private shout(msg: string) {
    this.say(this.alert, msg);
  }

  private say(region: HTMLElement, msg: string) {
    // Emptied first, so the same words said twice are still read out.
    region.textContent = '';
    window.setTimeout(() => (region.textContent = msg), 60);
  }

  private stopLoops() {
    for (const stop of this.loops) stop();
    this.loops = [];
  }

  /**
   * One orchestrated change of screen: the old words drift away (up as you
   * sink, down as you rise) while the new ones surface, instead of a hard swap.
   */
  private show(screen: HTMLElement, dir: 'down' | 'up' = 'down', opts: { bare?: boolean; back?: () => void } = {}) {
    this.token++;
    this.backAction = opts.back ?? null;
    this.syncGuard();
    // A screen with its own bar (the Logbook, the Séance) takes the HUD's row too.
    this.appEl.classList.toggle('bare', !!opts.bare);
    this.stopLoops();
    calmAll();
    this.onViewport = null;
    this.abyss.tension = 0;
    this.sound.setTension(0);
    this.dismissBanner();
    // A refusal spoken on the last screen is not left standing for a screen reader to find on this one.
    this.alert.textContent = '';
    for (const old of [...this.stage.children] as HTMLElement[]) this.retire(old, dir);
    if (!this.reduced && !screen.classList.contains('stagger')) screen.classList.add('screen-in');
    this.stage.append(screen);
    screen.scrollTop = 0;
    return this.token;
  }

  private retire(old: HTMLElement, dir: 'down' | 'up') {
    if (this.reduced || !old.childElementCount || old.classList.contains('sink-away') || old.classList.contains('fade-away')) {
      old.remove();
      return;
    }
    old.inert = true;
    old.classList.remove('screen-in');
    old.classList.add('screen-out', dir === 'up' ? 'out-down' : 'out-up');
    const done = () => old.remove();
    old.addEventListener('animationend', (e) => e.target === old && done());
    window.setTimeout(done, 700);
  }

  // ======================================================= depth plumbing

  private onCamera(camDepth: number) {
    // Whole metres: a camera that comes to rest at 239.6 paints 200 m, the Gloaming, not 199.6 m on the surface.
    const score = Math.max(0, Math.round(camDepth - CAM_OFFSET));
    this.sound.setDepth(camDepth, this.freeDiving ? 'free' : 'daily');
    this.music.setDepth(camDepth);
    if (score !== this.shown) this.paintDepth(score);
  }

  private paintDepth(score: number, force = false) {
    this.shown = score;
    this.hud.num.textContent = fmtMetres(score);
    const top = (Math.min(score, 7000) / 7000) * 100;
    this.sounding.bob.style.top = `${top}%`;
    // The zone of the depth on show, so "4,000 m" never sits beside the zone above it.
    const z = zoneFor(this.theme, Math.round(score));
    if (force || z.key !== this.zoneKey) {
      this.zoneKey = z.key;
      this.zoneText.setText(z.name);
    }
    this.zoneText.setLevel(this.madLevel(score));
    applyDepth(document.documentElement, score);
    const zoneAttr = document.documentElement.dataset.zone ?? '';
    if (zoneAttr !== this.chromeZone) {
      this.chromeZone = zoneAttr;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', CHROME[zoneAttr] ?? '#050b12');
    }
  }

  /** How far the deep has got into the lettering: by depth, and sooner when sanity fails. */
  private madLevel(depth: number): number {
    const sanity = this.rec && !this.hud.el.hidden ? this.rec.sanity : 100;
    return Math.max(madnessForDepth(depth), sanity < 35 ? 0.4 : sanity < 60 ? 0.2 : 0);
  }

  private setMadness(sanity: number) {
    const m = Math.pow(Math.max(0, Math.min(1, (100 - sanity) / 75)), 1.3);
    this.abyss.madness = m * 0.9;
    this.sound.setMadness(m);
    const html = document.documentElement;
    html.classList.toggle('mad-1', sanity < 60);
    html.classList.toggle('mad-2', sanity < 35);
  }

  // ================================================================ title

  start() {
    // Disputes that could not be sent last time go up to the surveyors now.
    void sendDisputes();
    if (eslOn()) void loadGlossary();
    const q = new URLSearchParams(location.search);
    const sign = q.get('seance');
    const cls = q.get('class');
    // A link to a class (the code on the big screen) goes straight to its door.
    if (cls) {
      this.openClass({ sign: cls }, false);
      return;
    }
    this.startVisions();
    // A link to a séance, or a reload in the middle of one, goes straight back to the circle.
    if (sign || (hasRelay() && loadSeat())) {
      this.openSeance({ sign: sign ?? undefined, table: q.has('table') }, false);
      return;
    }
    // A reload in the middle of a class goes back to it: the host to the big screen, a diver to their seat.
    if (hasRelay() && loadClassPlace()) {
      this.openClass({}, false);
      return;
    }
    // A link to a revision dive (a teacher's "revise finance before Friday") opens that class pack.
    const revise = q.get('revise');
    if (revise !== null) {
      this.openRevision(revise.trim().toLowerCase() || undefined, false);
      return;
    }
    this.showTitle();
    // the first time anyone opens the game, the comic's first page flickers up out of the dark
    if (prologueDue()) void playPrologue({ reduced: this.reduced, sound: this.sound });
    const cult = q.get('cult');
    if (cult) this.openCult(cult);
    // The surveyors' own way in (?surveyors): every answer divers have disputed.
    else if (q.has('surveyors')) void this.openDesk();
  }

  /** Now and then a tap brings a glimpse of the comic: never in a class, never over the opening pages. */
  private visionsOn = false;
  private startVisions() {
    if (this.visionsOn) return;
    this.visionsOn = true;
    installVisions({
      enabled: () => this.settings.visions,
      reduced: () => this.reduced,
      quiet: () => !!document.querySelector('.class-screen, .prologue'),
      sound: this.sound,
    });
  }

  // ================================================================ career

  /** The lifetime career, worked out afresh from the saved dives. */
  private careerNow(): { days: ReturnType<typeof loadDays>; marks: ThemeCopy['career']['milestones']; career: Career } {
    const days = loadDays();
    const marks = [...this.theme.career.milestones].sort((a, b) => a.depth - b.depth);
    return { days, marks, career: computeCareer(days, this.today, marks, loadRiddles()) };
  }

  /** Who the deep thinks you are: the Logbook's title, on the title screen too. */
  private personaTitle(career: Career, days: ReturnType<typeof loadDays>): string {
    const sigils = computeSigils(days, (id) => this.bank.about(id), this.theme);
    return personaFor(career, sigils, days, this.theme, playerId(), this.today).title;
  }

  /** After a dispute: a word from the surface. */
  private disputed(input: string, kept: boolean) {
    this.sound.click();
    if (kept) this.toast(disputesTravel() ? 'Disputed, and sent to the surveyors.' : 'Disputed. It is kept in Settings to send to the surveyors.');
    else this.toast(`The deep knows “${input}” now.`);
  }

  /** A telegram lowered from the surface. It goes back up on a tap, or by itself. */
  private telegram(news: News, delay = 0) {
    for (const old of document.querySelectorAll('.telegram-toast')) old.remove();
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const el = telegramEl(news, ['Surface telegraph', time]);
    let gone = false;
    const lift = () => {
      if (gone) return;
      gone = true;
      el.classList.add('lifted');
      window.setTimeout(() => el.remove(), this.reduced ? 0 : 650);
    };
    el.addEventListener('click', lift);
    const show = window.setTimeout(() => {
      this.root.append(el);
      this.announce(news.plain);
    }, delay);
    const hide = window.setTimeout(lift, delay + 9000);
    this.loops.push(() => {
      clearTimeout(show);
      clearTimeout(hide);
      if (el.isConnected) lift();
    });
  }

  /**
   * Fetches the day's questions while the title is read, so the plunge never
   * waits for them, and a little later tomorrow's, so a diver with no line to
   * the surface at midnight can still go down. Fetched once, kept by the browser.
   */
  private fetchAhead(rec: DayRecord) {
    void this.bank.whole(rec.promptIds);
    if (this.aheadFor === rec.day) return;
    this.aheadFor = rec.day;
    const next = rec.day + 1;
    window.setTimeout(() => void this.bank.whole(this.planFor(next, dateKeyForDay(next), loadFlag('easy'))), 5000);
  }

  /** A day's seven, Classic or Easy. Easy's are kept clear of that day's Classic seven. */
  private planFor(day: number, dateKey: string, easy: boolean): string[] {
    const classic = promptsForDay(this.bank.prompts, day, this.bank.days, dateKey);
    if (!easy) return classic;
    const ids = easyPromptsForDay(this.bank.easy, day, classic);
    return ids.length >= PROMPTS_PER_DAY ? ids : classic;
  }

  /** Whether Easy mode can be offered: there are easy questions enough for a day. */
  private get hasEasy(): boolean {
    return this.bank.easy.length >= PROMPTS_PER_DAY * 2;
  }

  private dailyRecord(): DayRecord {
    const now = new Date();
    this.today = dayNumberFor(now);
    const existing = loadDays()[this.today];
    // A dive begun keeps the mode it began in; a fresh one takes the switch on the title.
    const easy = existing ? !!existing.easy : this.hasEasy && loadFlag('easy');
    const ids = this.planFor(this.today, localDateKey(now), easy);
    // If the bank changed since the dive began, keep what was played and swap only
    // the questions that no longer exist (the one in progress restarts fresh).
    if (existing) {
      // The switch can still be thrown before the first question rises.
      const unbegun = !existing.answers.length && !existing.active && !existing.finished;
      const want = this.hasEasy && loadFlag('easy');
      if (unbegun && want !== easy) return { ...existing, promptIds: this.planFor(this.today, localDateKey(now), want), ...(want ? { easy: true } : { easy: undefined }) };
      return repairDive(existing, (id) => this.bank.has(id), ids);
    }
    return {
      day: this.today,
      date: localDateKey(now),
      omen: omenForDay(this.today).id,
      promptIds: ids,
      answers: [],
      sanity: SANITY.start,
      finished: false,
      active: null,
      ...(easy ? { easy: true } : {}),
    };
  }

  /** The Easy / Classic switch on the title: thrown only before the day's dive has begun. */
  private modeSwitch(rec: DayRecord): HTMLElement | null {
    if (!this.hasEasy) return null;
    const begun = rec.answers.length > 0 || !!rec.active || rec.finished;
    if (begun) return rec.easy ? h('p', { class: 'mode-note' }, 'Today’s dive is an Easy dive.') : null;
    const easy = !!rec.easy;
    const pick = (on: boolean) => {
      if (on === easy) return;
      this.sound.click();
      saveFlag('easy', on);
      // A dive started and saved but not yet begun takes the new mode at once.
      const fresh = this.dailyRecord();
      if (loadDays()[fresh.day]) saveDay(fresh);
      this.showTitle();
    };
    const seconds = (easy: boolean) => timeLimitMs(omenById(rec.omen), easy) / 1000;
    const opt = (on: boolean, name: string, line: string, note: string) =>
      h('button', { class: `mode-opt${on === easy ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on === easy), 'aria-description': note, onclick: () => pick(on) }, h('span', { class: 'mode-name' }, name), h('span', { class: 'mode-line' }, line));
    return h(
      'div',
      { class: 'mode-switch', role: 'group', 'aria-label': 'How hard the dive is' },
      opt(false, 'Classic', `${seconds(false)}s · all questions`, 'Every kind of question'),
      opt(true, 'Easy', `${seconds(true)}s · free hint`, 'Easier questions and a free hint'),
    );
  }

  private showTitle(focusAscent = false) {
    const rec = this.dailyRecord();
    this.fetchAhead(rec);
    const omen = omenById(rec.omen);
    const dateText = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const progress = rec.answers.length;
    const returning = this.titleVisits++ > 0;
    this.hud.el.hidden = true;
    this.sounding.el.hidden = true;
    this.setMadness(100);
    // The career, and any telegram about it (once a day). Back after days away, the
    // sea gives the diver back: the view rises to the surface as the number climbs.
    const { days, marks, career } = this.careerNow();
    const news = titleNews(career, this.theme.career, playerId(), this.today);
    const fresh = !!news && loadNumber('news') !== this.today;
    if (fresh) saveNumber('news', this.today);
    const drift = fresh && news?.kind === 'drift' ? career.away?.drift ?? 0 : 0;
    const riseFrom = drift > 0 && !this.reduced ? Math.min(900, 160 + drift * 0.35) : 0;
    if (riseFrom) {
      this.abyss.jumpTo(riseFrom);
      void this.abyss.descendTo(TITLE_DEPTH, 4600);
    } else if (Math.abs(this.abyss.depth - TITLE_DEPTH) > 1) void this.abyss.descendTo(TITLE_DEPTH, this.reduced ? 0 : 3800);
    this.closeEye();
    const strip = career.daysPlayed || career.fromRiddles ? careerStrip(career, marks, news) : null;

    let primary: HTMLElement;
    const actions = h('div', { class: 'title-actions' });
    if (rec.finished) {
      const total = totalDepth(rec);
      primary = h(
        'button',
        { class: 'btn daily-log', type: 'button', onclick: () => void this.readLog(rec) },
        'Read your log',
        h('span', { class: 'daily-depth' }, `${fmtMetres(total)} m ${rec.easy ? '· Easy' : 'today'}`),
      );
    } else {
      // A dive already begun (even one reloaded in the middle of its first question) is resumed, not begun.
      const label = progress || rec.active ? `Resume your dive · question ${progress + 1} of ${rec.promptIds.length}` : rec.easy ? 'Begin the Easy descent' : 'Begin the descent';
      primary = h('button', { class: 'btn primary', type: 'button', onclick: () => this.beginDaily() }, label);
      const sw = this.modeSwitch(rec);
      if (sw) actions.append(sw);
    }
    // Two independent tap targets share the completed day's frame.
    const daily = rec.finished
      ? h('div', { class: 'title-daily is-complete', role: 'group', 'aria-label': "Today's descent" }, primary, this.chartEntry())
      : h('div', { class: 'title-daily' }, primary);
    const routes = h(
      'div',
      { class: 'title-main' },
      daily,
      ascentEntry(() => this.enterAscent()),
      this.freeDiveEntry(),
    );
    actions.append(
      routes,
      h('p', { class: 'title-more__label' }, 'Other ways down'),
      h('div', { class: 'title-modes title-more' }, this.riddleEntry(), this.seanceEntry(), this.classEntry()),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => this.openHowTo() }, 'How to play'),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => this.openLogbook() }, 'Logbook'),
        eslOn() ? h('button', { class: 'btn ghost esl-words-btn', type: 'button', onclick: () => this.openWords() }, 'My words') : null,
        h(
          'button',
          { class: 'btn ghost archive-btn', type: 'button', onclick: () => this.openArchive() },
          h('span', { class: `archive-sigil${archiveLit() ? ' lit' : ''}`, 'aria-hidden': 'true', html: ICONS.archive }),
          ' Archive',
        ),
        h('button', { class: 'btn ghost sound-toggle', type: 'button', 'data-sound-toggle': '', onclick: () => this.toggleSound() }),
      ),
    );

    const screen = h(
      'section',
      { class: `screen title-screen stagger${strip ? ' has-career' : ''}`, 'aria-labelledby': 'wordmark' },
      h(
        'div',
        { class: 'crest' },
        h('p', { class: 'kicker' }, `Dive No. ${rec.day} · ${dateText}`),
        h('h1', { class: 'wordmark', id: 'wordmark' }, h('span', { class: 'visually-hidden' }, 'Cthulhoo'), h('span', { class: 'wordmark-art', 'aria-hidden': 'true', html: wordmarkMarkup() })),
        career.daysPlayed ? h('p', { class: 'persona-line' }, this.personaTitle(career, days)) : h('p', { class: 'tagline' }, 'How deep does your knowledge go?'),
      ),
      h(
        'div',
        { class: `title-plates${strip ? ' two' : ''}` },
        strip?.el ?? null,
        h(
          'div',
          { class: 'plate omen-plate' },
          h('p', { class: 'kicker' }, h('span', { class: 'glyph', 'aria-hidden': 'true' }, omen.glyph), "Today's omen"),
          h('h2', {}, omen.name),
          h('p', { class: 'effect' }, omen.effect, rec.easy && omen.timeMs ? h('span', { class: 'easy-air' }, ' An Easy dive keeps its 40 seconds.') : null),
          h('p', { class: 'flavor' }, omen.flavor),
        ),
      ),
      actions,
    );
    this.show(screen, 'up', { bare: true });
    // show() disposes the previous screen's timers. Start this one afterwards
    // so a title left open at midnight returns to the new daily descent.
    if (rec.finished) routes.after(this.countdownEl(rec.day));
    this.renderSoundIcon();
    if (strip && riseFrom) {
      strip.el.classList.add('rising');
      this.loops.push(countUp(strip.num, career.depth + drift, career.depth, 4200, false));
      const settle = window.setTimeout(() => strip.el.classList.remove('rising'), 4400);
      this.loops.push(() => clearTimeout(settle));
    }
    if (news && fresh) this.telegram(news, this.reduced ? 0 : 1400);
    if (returning) {
      const target = focusAscent ? screen.querySelector<HTMLElement>('.ascent-entry') ?? primary : primary;
      window.setTimeout(() => target.isConnected && !this.sheets.length && target.focus({ preventScroll: true }), this.reduced ? 0 : 500);
    }
  }

  /** Time until the next descent. When the day it belongs to is over, the title comes back for the new one. */
  private countdownEl(day: number): HTMLElement {
    const span = h('span', { class: 'countdown' });
    const el = h('p', { class: 'next-dive' }, 'The tide turns in ', span);
    const tick = () => {
      const now = new Date();
      if (this.ascentOpen) return;
      if (dayNumberFor(now) !== day) {
        this.showTitle();
        return;
      }
      const s = Math.floor(msUntilNextDay(now) / 1000);
      span.textContent = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    };
    tick();
    const id = window.setInterval(tick, 1000);
    this.loops.push(() => clearInterval(id));
    return el;
  }

  // ================================================================ dives

  private async beginDaily() {
    void this.sound.start().then(() => this.sound.setMuted(this.settings.muted));
    this.sound.click();
    if (!loadFlag('seenHowTo')) {
      saveFlag('seenHowTo');
      this.openHowTo(() => this.beginDaily());
      return;
    }
    this.rec = this.dailyRecord();
    if (!this.rec.answers.length && !this.rec.active) {
      this.rec.playedAt ??= Date.now();
      saveDay(this.rec);
    }
    await this.plunge();
  }

  /**
   * A practice dive, never recorded. With topics, the questions come from those
   * alone, dealt evenly between them. False when a chosen class pack could not
   * be fetched, and nothing has begun.
   */
  private async beginPractice(topics: string[] | null = null): Promise<boolean> {
    void this.sound.start();
    this.sound.click();
    const today = this.dailyRecord();
    let among = this.bank.prompts;
    if (topics?.length) {
      try {
        among = await this.topics.pool(topics);
      } catch {
        return false;
      }
      // A dive still to be made today is not given away by a practice on its topic, nor by a class pack's copy of its questions.
      if (!today.finished) among = among.filter((p) => !today.promptIds.includes(this.topics.sameAs(p.id)));
    }
    const same = (id: string) => this.topics.sameAs(id);
    const base = practiceRank(this.bank.prompts, today.promptIds, this.today, this.bank.days);
    const rank = (id: string) => base(same(id));
    const queue = practiceQueue(this.bank.prompts, today.promptIds, Date.now() & 0xffff, this.today, this.bank.days, among, same);
    const byId = new Map(among.map((p) => [p.id, p]));
    const ids = topics?.length ? dropCopies(dealByTopic(queue, rank, (id) => this.topics.topicOf(byId.get(id) ?? { id, category: '' })), same) : queue;
    if (!ids.length) return false;
    this.diveTopics = topics?.length ? topics : null;
    this.rec = {
      day: this.today,
      date: localDateKey(new Date()),
      omen: 'still',
      promptIds: ids.slice(0, PROMPTS_PER_DAY),
      answers: [],
      sanity: SANITY.start,
      finished: false,
      active: null,
      practice: true,
    };
    await this.plunge();
    return true;
  }

  /** The title's way into the Free Dive: no clock, no score, as deep as you like. */
  private freeDiveEntry(): HTMLElement {
    const kept = loadFreeDive();
    const note = kept.best ? `Deepest swim ${fmtMetres(kept.best)} m` : 'Endless, no clock or score';
    return h(
      'button',
      { class: 'btn fd-entry fd-long', type: 'button', 'aria-description': note, onclick: () => this.openFreeDive() },
      h('img', { class: 'fd-long__art', src: 'freedive/towers-linocut.webp', alt: '', decoding: 'async' }),
      h('img', { class: 'fd-long__art fd-long__diver', src: 'freedive/towers-linocut.webp', alt: '', decoding: 'async' }),
      'The Free Dive',
    );
  }

  /** The Free Dive: scroll, swipe or wheel down through the art, and come up in a rush. */
  private openFreeDive() {
    void this.sound.start().then(() => this.sound.setMuted(this.settings.muted));
    this.sound.click();
    const soundBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sound', 'data-sound-toggle': '', onclick: () => this.toggleSound() });
    const fd = freeDiveScreen({
      reduced: this.reduced,
      sound: this.sound,
      backdrop: (d) => {
        // the camera sits just under the waterline at 0 m, like a dive's first question
        this.abyss.depth = d + 14;
        // without WebGL the abyss never runs its own frames, so the page colours, the
        // phone's top bar and the sound would stay on the surface: tell them here
        if (!this.abyss.ok) this.abyss.onDepth?.(d + 14);
      },
      pulse: (x) => this.abyss.pulse(x),
      tension: (x) => {
        this.abyss.tension = x;
        this.sound.setTension(x);
      },
      deep: (x) => {
        this.abyss.madness = x * 0.9;
        this.sound.setMadness(x * 0.85);
      },
      tint: (filter) => {
        this.abyss.canvas.style.filter = filter;
      },
      buzz: (p) => this.settings.haptics && Sound.buzz(p),
      announce: (text, urgent) => (urgent ? this.shout(text) : this.announce(text)),
      onExit: () => this.showTitle(),
      onLog: () => this.openFreeDiveLog(),
      onNearReef: approachReef,
      onUndertow: ascentUnlocked() ? undefined : (resume) => this.enterAscent(resume),
      barEnd: soundBtn,
      oracle: () => this.freeDiveOracle(),
    });
    this.hud.el.hidden = true;
    this.sounding.el.hidden = true;
    this.setMadness(100);
    this.closeEye();
    this.abyss.jumpTo(14);
    this.show(fd.el, 'down', { bare: true, back: () => fd.back() });
    this.freeDiving = true;
    this.loops.push(() => {
      this.freeDiving = false;
      fd.stop();
    });
    this.renderSoundIcon();
  }

  private freeDiving = false;

  /**
   * For the Free Dive's oracle creatures: one line about another day's dive, a
   * rare answer from the last fortnight or the first letter of one from the week
   * ahead. Today's questions, Classic and Easy, are never touched.
   */
  private async freeDiveOracle(): Promise<string | null> {
    const now = new Date();
    const today = dayNumberFor(now);
    const todays = new Set([...this.planFor(today, localDateKey(now), false), ...this.planFor(today, localDateKey(now), true), ...(loadDays()[today]?.promptIds ?? [])]);
    for (let tries = 0; tries < 4; tries++) {
      const back = Math.random() < 0.6;
      const offset = back ? -(1 + Math.floor(Math.random() * 14)) : 1 + Math.floor(Math.random() * 7);
      const day = today + offset;
      if (day < 1) continue;
      const ids = promptsForDay(this.bank.prompts, day, this.bank.days, dateKeyForDay(day)).filter((id) => !todays.has(id));
      if (!ids.length) continue;
      const id = ids[Math.floor(Math.random() * ids.length)];
      const [q] = await this.bank.whole([id]);
      if (!q || q.exact) continue;
      const rare = q.answers.filter((a) => a.tier >= 5 && !a.lenient && /^[\p{L}\p{N}]/u.test(a.answer));
      if (!rare.length) continue;
      const a = rare[Math.floor(Math.random() * rare.length)];
      return oracleLine(q.text, a.answer, offset);
    }
    return null;
  }
  private ascentOpen = false;

  private enterAscent(resume?: () => void) {
    if (this.ascentOpen) return;
    if (resume && ascentUnlocked()) return resume();
    const previousBack = this.backAction;
    const origin = document.activeElement;
    this.ascentOpen = true;
    this.appEl.inert = true;
    this.appEl.classList.add('in-ascent');
    this.abyss.stop();
    this.sound.setMuted(true);
    this.syncMusic();
    this.backAction = openAscent({
      fromDive: !!resume, reduced: this.reduced, settings: this.settings,
      exit: (toTitle, firstWin) => {
        this.ascentOpen = false;
        this.appEl.inert = false;
        this.appEl.classList.remove('in-ascent');
        this.abyss.start();
        this.sound.setMuted(this.settings.muted);
        this.syncMusic();
        this.backAction = previousBack;
        if (toTitle) {
          this.showTitle(firstWin);
          if (firstWin) {
            this.toast('Dare the ascent is now on the title screen.', 3800);
            this.stage.querySelector<HTMLElement>('.ascent-entry')?.scrollIntoView({ block: 'center' });
          }
        } else {
          resume?.();
          if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
        }
        this.syncGuard();
      },
    });
    this.syncGuard();
  }


  private openFreeDiveLog() {
    this.sound.click();
    const s = this.sheet('The Free Dive log', freeDiveLogBody(() => {
      s.close(true, false);
      this.openArchive();
    }));
  }

  /** The Drowned Archive: the one book that can still be opened, its chapters sealed until pages surface. */
  private openArchive() {
    this.sound.click();
    this.sheet('The Drowned Archive', archiveBody());
  }

  private chartEntry(): HTMLElement {
    // The practice dive: Charted Waters, where you pick the topics (or keep them all) and nothing is kept.
    return h(
      'button',
      { class: 'btn practice-way', type: 'button', 'aria-description': 'Choose topics for a practice dive in Charted Waters.', onclick: () => {
        if (dayNumberFor(new Date()) !== this.today) return this.showTitle();
        this.openChart();
      } },
      'Descend further',
      h('span', { class: 'practice-note' }, 'Unscored'),
    );
  }

  /** Charted Waters: tick what the deep asks about, then dive. Practice, so nothing is kept. */
  private openChart() {
    void this.sound.start().then(() => this.sound.setMuted(this.settings.muted));
    this.sound.click();
    const picker = topicPicker({ topics: this.topics.daily(), choice: loadTopics(), legend: 'Dive into', onChange: saveTopics, onTick: () => this.sound.key() });
    const offline = h('p', { class: 'chart-lede chart-offline', role: 'status', hidden: true }, 'The class packs need a connection, and could not be fetched just now. The daily topics above are all here.');
    void this.topics.all().then((all) => {
      picker.setTopics(all);
      offline.hidden = all.some((t) => packOfTopic(t.id));
    });
    const fail = h('p', { class: 'chart-fail', role: 'alert', hidden: true });
    const go = h('button', { class: 'btn primary', type: 'button' }, 'Begin the dive') as HTMLButtonElement;
    const revise = h('button', { class: 'btn', type: 'button' }, 'Revise a class pack') as HTMLButtonElement;
    const sheet = this.sheet(
      'Charted Waters',
      [
        h('p', { class: 'chart-lede' }, 'Choose what the deep asks about. Up to seven questions, one answer each, as in the daily dive; a question waiting in today’s dive is held back. Nothing is recorded: no depth is kept and no streak is at stake.'),
        picker.el,
        offline,
        fail,
        h('p', { class: 'chart-lede chart-revise' }, 'Revising for an exam? A revision dive takes one class pack, a question at a time: name every answer you can, then see what you missed.'),
      ],
      { actions: [go, revise] },
    );
    revise.addEventListener('click', () => {
      // With one class pack ticked, the revision opens on it; otherwise on the shelf of packs.
      const packs = picker.choice().flatMap((id) => packOfTopic(id) ?? []);
      sheet.close(true, false);
      this.openRevision(packs.length === 1 ? packs[0] : undefined);
    });
    go.addEventListener('click', () => {
      if (go.disabled) return;
      go.disabled = true;
      go.setAttribute('aria-busy', 'true');
      fail.hidden = true;
      const choice = picker.choice();
      const token = this.token;
      void this.topics
        .pool(choice)
        .then(
          () => true,
          () => false,
        )
        .then((ok) => {
          if (token !== this.token || !sheet.el.isConnected) return;
          if (!ok) {
            go.disabled = false;
            go.removeAttribute('aria-busy');
            fail.textContent = 'That class pack could not be fetched. Check the connection and try again.';
            fail.hidden = false;
            return;
          }
          sheet.close(true, false);
          void this.beginPractice(choice);
        });
    });
  }

  /** From the moonlit surface down to wherever this dive has got to. */
  private async plunge() {
    const rec = this.rec!;
    const screen = h('section', { class: 'screen' });
    const token = this.show(screen, 'down', { back: () => this.askLeaveDive() });
    this.hud.el.hidden = false;
    this.sounding.el.hidden = false;
    this.hud.title.textContent = rec.practice ? 'Practice' : `No. ${rec.day}`;
    const target = totalDepth(rec);
    this.setMadness(rec.sanity);
    this.sound.bubbles(16, 0.08);
    this.abyss.pulse(0.25);
    // The questions still to be asked are fetched while the water closes overhead.
    const fetched = this.summon(rec.promptIds.slice(rec.answers.length));
    // Back from a reload mid-question: the clock is already running, so no long plunge.
    const dur = this.reduced || rec.active ? 0 : 2000 + Math.min(target, 7000) * 0.35;
    if (!rec.answers.length) this.banner('surface');
    await this.abyss.descendTo(cam(target), dur);
    await this.bannerRead();
    if (token !== this.token) return;
    if (!(await this.questionsHere(rec, fetched, screen, token))) return;
    this.nextPrompt();
  }

  /**
   * Has these questions here whole: the daily bank's are fetched, and so is
   * whichever class pack holds the others. False when one the bank asks could
   * not be had. An id nobody knows is not waited for: the dive passes over it.
   */
  private async summon(ids: string[]): Promise<boolean> {
    await this.topics.ensure(ids);
    return ids.every((id) => this.bank.byId.has(id) || !this.bank.has(id));
  }

  /**
   * Waits for a dive's questions, which are nearly always here before the water
   * has closed. When they are slow the diver is told so; when they cannot be had
   * the dive waits where it is, with another try or the way back, and nothing is
   * lost by either. True once the dive may go on, false when it was left.
   */
  private async questionsHere(rec: DayRecord, fetched: Promise<boolean>, screen: HTMLElement, token: number): Promise<boolean> {
    const what = rec.practice ? 'The questions of this dive' : 'Today’s questions';
    screen.classList.add('fetch-screen');
    for (;;) {
      let ok = await Promise.race([fetched, sleep(FETCH_SAY_MS).then(() => null)]);
      if (token !== this.token) return false;
      if (ok === null) {
        const slow = `${what} are still rising from the deep.`;
        screen.replaceChildren(h('div', { class: 'plate fetch-plate', role: 'status' }, h('p', { class: 'fetch-line' }, slow), h('p', { class: 'fetch-sub' }, 'One moment.')));
        this.announce(slow);
        ok = await fetched;
        if (token !== this.token) return false;
      }
      screen.replaceChildren();
      if (ok) return true;
      const again = h('button', { class: 'btn primary', type: 'button' }, 'Try again') as HTMLButtonElement;
      const back = h('button', { class: 'btn ghost', type: 'button' }, 'Back to the surface') as HTMLButtonElement;
      const lost = `${what} could not be fetched.`;
      screen.replaceChildren(
        h(
          'div',
          { class: 'plate fetch-plate', role: 'alert' },
          h('p', { class: 'kicker' }, 'The line to the deep is down'),
          h('p', { class: 'fetch-line' }, lost),
          // A question in hand when the page was reloaded keeps its clock: saying otherwise would be a lie.
          h('p', { class: 'fetch-sub' }, rec.active ? 'Check the connection and try again. The air of the question you were on is still running.' : 'Check the connection and try again. Nothing is lost by waiting: the next question has not been asked.'),
          h('div', { class: 'fetch-actions' }, again, back),
        ),
      );
      this.shout(`${lost} Check the connection and try again.`);
      const retry = await new Promise<boolean>((resolve) => {
        again.addEventListener('click', () => resolve(true), { once: true });
        back.addEventListener('click', () => resolve(false), { once: true });
        // Left by some other way (the address bar, a link): nothing more to wait for.
        this.loops.push(() => resolve(false));
      });
      if (token !== this.token) return false;
      this.sound.click();
      if (!retry) {
        this.showTitle();
        return false;
      }
      screen.replaceChildren();
      fetched = this.summon(rec.promptIds.slice(rec.answers.length));
    }
  }

  /** Today's log from the title: after a reload its questions are fetched first, for the lore and the rarest answers. */
  private async readLog(rec: DayRecord) {
    const token = this.token;
    await Promise.race([this.summon(rec.promptIds), sleep(LOG_WAIT_MS)]);
    if (token !== this.token) return;
    this.openResults(rec);
  }

  private nextPrompt() {
    const rec = this.rec!;
    if (rec.answers.length >= rec.promptIds.length) {
      this.finishDive();
      return;
    }
    this.showPrompt();
  }

  private showPrompt() {
    const rec = this.rec!;
    const index = rec.answers.length;
    const prompt = this.bank.byId.get(rec.promptIds[index]);
    if (!prompt) {
      // A question the bank asks but which is not here: fetch it, and the dive waits (see plunge).
      if (this.bank.has(rec.promptIds[index])) {
        void this.plunge();
        return;
      }
      // Unknown prompt id (bank changed): skip it without penalty.
      rec.promptIds.splice(index, 1);
      this.nextPrompt();
      return;
    }
    const omen = omenById(rec.omen);
    const limit = timeLimitMs(omen, !!rec.easy);
    const words = prompt.text.split(/\s+/).length;
    // The words start to rise once the last screen has drifted off, and the clock waits for them.
    const lead = this.reduced ? 0 : 180;
    const revealMs = this.reduced ? 150 : lead + 700 + Math.min(words, 14) * 70;
    let active = rec.active && rec.active.index === index ? rec.active : null;
    if (!active) {
      active = { index, startedAt: Date.now() + revealMs, rejects: [] };
      rec.active = active;
      saveDay(rec);
    }
    const act = active;
    const count = rec.promptIds.length;
    this.hud.title.textContent = `${rec.practice ? 'Practice' : `No. ${rec.day}${rec.easy ? ' · Easy' : ''}`} · ${index + 1}/${count}`;
    const filed = filedUnder(this.theme, prompt);
    const bell = isBellQuestion(rec, index);

    const fill = h('div', { class: 'air-fill' });
    const label = h('span', { class: 'air-label' }, String(Math.round(limit / 1000)));
    const air = h('div', { class: 'air', role: 'timer', 'aria-label': 'Air remaining' }, h('div', { class: 'air-track' }, fill), label);
    const feedback = h('p', { class: 'feedback' });
    const tries = h('ul', { class: 'tries', 'aria-label': 'Refused answers' });
    for (const t of act.rejects) tries.append(h('li', {}, t));
    const input = h('input', {
      class: 'answer',
      type: 'text',
      name: 'answer',
      autocomplete: 'off',
      autocapitalize: 'words',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'send',
      maxlength: 60,
      placeholder: 'Speak a name…',
      'aria-label': 'Your answer',
      'aria-describedby': prompt.rules ? 'question rules' : 'question',
    }) as HTMLInputElement;
    const form = h('form', { class: 'answer-form', autocomplete: 'off' }, input, h('button', { class: 'btn primary', type: 'submit', onmousedown: keepFocus }, 'Speak'));
    const questionEl = h('h2', { class: 'question', id: 'question', style: `--rise-lead:${lead}ms` }, risingWords(prompt.text));
    // One plate holds the question and the answer, so the engraving never runs through what you type.
    const plate = h(
      'div',
      { class: 'plate question-plate' },
      h('p', { class: 'kicker' }, `Question ${index + 1} of ${count}`),
      filed ? h('p', { class: 'category', 'data-mad': '' }, filed) : null,
      questionEl,
      prompt.rules ? h('p', { class: 'rules', id: 'rules' }, prompt.rules) : null,
      prompt.flavor ? h('p', { class: 'flavor' }, prompt.flavor) : null,
      bell ? h('p', { class: 'bell-mark' }, '♁ This question tolls · double depth') : null,
      air,
      form,
      feedback,
      tries,
    );
    if (omen.whisper && !rec.whisperUsed) {
      const btn = h('button', {
        class: 'btn ghost whisper-btn',
        type: 'button',
        onmousedown: keepFocus,
        onclick: () => {
          rec.whisperUsed = true;
          saveDay(rec);
          const w = this.whisperFor(prompt);
          btn.replaceWith(h('p', { class: 'whisper-text' }, h('span', { 'aria-hidden': 'true' }, w.shown), h('span', { class: 'visually-hidden' }, `A whisper: ${w.spoken}`)));
          this.announce(`A whisper: ${w.spoken}`);
          this.sound.whisper(0.55);
          input.focus();
        },
        html: `${icon('hint')}<span>Listen for a whisper</span>`,
      });
      plate.append(btn);
    }
    // Easy mode: one free hint a question, the first letter of a common answer.
    const hint = rec.easy ? easyHint(prompt) : null;
    if (hint) {
      const shown = () => h('p', { class: 'whisper-text easy-hint' }, h('span', { 'aria-hidden': 'true' }, hint.shown), h('span', { class: 'visually-hidden' }, hint.spoken));
      if (act.hinted) plate.append(shown());
      else {
        const btn = h('button', {
          class: 'btn ghost whisper-btn easy-hint-btn',
          type: 'button',
          onmousedown: keepFocus,
          onclick: () => {
            act.hinted = true;
            saveDay(rec);
            btn.replaceWith(shown());
            this.announce(hint.spoken);
            this.sound.whisper(0.4);
            input.focus();
          },
          html: `${icon('hint')}<span>A free hint: the first letter</span>`,
        });
        plate.append(btn);
      }
    }
    // ESL help (opt-in): a word bank with translations, and an answer said aloud.
    if (eslOn()) {
      const tools = h('div', { class: 'esl-tools' });
      const mic = micButton(
        input,
        (heard) => {
          const pick = heard.find((t) => matchAnswer(prompt, t).kind === 'accept') ?? heard.find((t) => gentleMatch(prompt, t));
          if (!pick) return false;
          input.value = pick;
          form.requestSubmit();
          return true;
        },
        (msg) => {
          feedback.textContent = msg;
          this.announce(msg);
        },
      );
      if (mic) tools.append(mic);
      const bank = wordBankBlock(prompt, rec.date, { open: !!act.banked, onOpen: () => ((act.banked = true), saveDay(rec)), focusBack: () => input.focus() });
      if (bank) tools.append(bank);
      if (tools.childElementCount) plate.insertBefore(tools, feedback);
    }
    const screen = h('section', { class: 'screen prompt-screen', 'aria-labelledby': 'question' }, plate);
    const token = this.show(screen, 'down', { back: () => this.askLeaveDive() });
    if (bell) this.sound.toll();

    // Keep the gauge, the answer line and any refusal in sight above the keyboard.
    const keepInView = () => {
      if (token !== this.token || document.activeElement !== input) return;
      const view = screen.getBoundingClientRect();
      const below = (el: Element) => el.getBoundingClientRect().bottom + 8 - view.bottom;
      const airTop = air.getBoundingClientRect().top - 6;
      const room = Math.max(0, airTop - view.top); // how far down before the gauge leaves the top
      // The answer line always; a refusal too, as long as the gauge stays in sight.
      const down = Math.max(below(form), feedback.textContent ? Math.min(below(feedback), room) : 0);
      if (down > 0) screen.scrollTop += down;
      else if (airTop < view.top) screen.scrollTop -= Math.min(view.top - airTop, Math.max(0, -below(form)));
    };
    this.onViewport = () => requestAnimationFrame(keepInView);
    input.addEventListener('focus', () => window.setTimeout(keepInView, 320));

    let locked = false;
    let lastSecond = -1;
    const warned = new Set<number>();
    const tickTimer = () => {
      if (token !== this.token || locked) return;
      const now = Date.now();
      const remaining = Math.min(limit, limit - (now - act.startedAt));
      const frac = Math.max(0, remaining / limit);
      fill.style.transform = `scaleX(${frac})`;
      const secs = Math.max(0, Math.ceil(remaining / 1000));
      if (secs !== lastSecond) {
        lastSecond = secs;
        label.textContent = String(secs);
        if (secs <= 5 && secs > 0 && remaining < limit) this.sound.tick(secs <= 3);
        // Spoken twice at most, never every second.
        if ((secs === 10 || secs === 5) && remaining < limit && !warned.has(secs)) {
          warned.add(secs);
          this.announce(secs === 10 ? 'Ten seconds of air left.' : 'Five seconds of air.');
        }
      }
      const low = remaining < 6000;
      air.classList.toggle('low', low);
      const tension = low ? 1 - Math.max(0, remaining) / 6000 : 0;
      this.abyss.tension = tension;
      this.sound.setTension(tension);
      if (remaining <= 0) {
        locked = true;
        input.disabled = true;
        void this.timeout(prompt);
        return;
      }
      raf = requestAnimationFrame(tickTimer);
    };
    let raf = requestAnimationFrame(tickTimer);
    this.loops.push(() => cancelAnimationFrame(raf));

    // The deep gets into the short labels (never the question itself): by depth,
    // and sooner as sanity fails.
    const depthNow = totalDepth(rec);
    const catMad = plate.querySelector<HTMLElement>('[data-mad]');
    const madCat = catMad ? madden(catMad, depthNow, this.reduced, this.madLevel(depthNow)) : null;

    input.addEventListener('input', (e) => {
      const ie = e as InputEvent;
      this.sound.key(ie.inputType?.startsWith('delete') ? 'back' : ie.data === ' ' ? 'space' : undefined);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (locked) return;
      const text = input.value.trim();
      if (!text) {
        input.focus();
        return;
      }
      if (Date.now() < act.startedAt) act.startedAt = Date.now(); // answered during the reveal: start the clock
      const res = matchAnswer(prompt, text);
      if (res.kind === 'empty') return;
      if (res.kind === 'accept') {
        locked = true;
        input.blur();
        input.disabled = true;
        void this.accept(prompt, res.answer, text, plate, res.fuzzy, lenientFor(res.answer, res.via));
        return;
      }
      // ESL help: a spelling close enough to one answer, and to nothing wrong, counts in full.
      const gentle = res.kind === 'reject' && eslOn() ? gentleMatch(prompt, text) : null;
      if (gentle) {
        locked = true;
        input.blur();
        input.disabled = true;
        void this.accept(prompt, gentle, text, plate, true, null);
        return;
      }
      let line = '';
      if (res.kind === 'trap') line = res.trap.reason;
      else if (res.kind === 'decoy') line = pickLine(this.theme.refused.lines.decoy, prompt.id, text);
      else if (res.kind === 'ambiguous') line = pickLine(this.theme.refused.lines.ambiguous, prompt.id, text);
      else line = pickLine(this.theme.refused.lines.unknown, prompt.id, text);
      feedback.textContent = '';
      feedback.append(h('span', { class: 'said' }, `${this.theme.refused.name}: “${text}”.`), ' ', line);
      this.shout(`${this.theme.refused.name}: ${text}. ${line}`);
      const repeat = act.rejects.some((r) => r.toLowerCase() === text.toLowerCase());
      if (!repeat) {
        act.rejects.push(text);
        tries.append(h('li', {}, text));
        rec.sanity = clampSanity(rec.sanity - SANITY.reject);
        this.setMadness(rec.sanity);
        saveDay(rec);
      }
      this.sound.refuse();
      // A refusal is an episode: the lettering lurches, if the deep is already in it.
      madCat?.pulse();
      this.zoneText.pulse();
      if (this.settings.haptics) Sound.buzz(45);
      form.classList.remove('shake');
      void form.offsetWidth;
      if (!this.reduced) form.classList.add('shake');
      input.value = '';
      input.focus();
      requestAnimationFrame(keepInView);
    });
    // Focus once the question has risen (keeps the keyboard from covering the reveal).
    setTimeout(() => {
      if (token === this.token && !locked) input.focus({ preventScroll: true });
    }, this.reduced ? 0 : Math.min(revealMs, 900));
  }

  private whisperFor(prompt: PromptDef): { shown: string; spoken: string } {
    const rare = prompt.answers.filter((a) => a.tier >= 5);
    const pool = rare.length ? rare : prompt.answers.filter((a) => a.tier >= 3);
    const pick = pool[Math.abs([...prompt.id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7)) % Math.max(1, pool.length)] ?? prompt.answers[0];
    const name = pick.answer;
    const shown = name
      .split('')
      .map((ch, i) => (i === 0 ? ch.toUpperCase() : /[a-z0-9]/i.test(ch) ? '·' : ch))
      .join('');
    const letters = name.replace(/[^a-z0-9]/gi, '').length;
    const parts = name.trim().split(/\s+/).length;
    return { shown: `“${shown}”`, spoken: `it begins with ${name[0].toUpperCase()}. ${parts > 1 ? `${parts} words, ` : ''}${letters} letters.` };
  }

  /** `slip`: the deep forgave a spelling slip, so the reveal says so and shows the right spelling. */
  private async accept(prompt: PromptDef, answer: AnswerDef, input: string, plate: HTMLElement, slip = false, lenient: Leniency | null = null) {
    const rec = this.rec!;
    const index = rec.answers.length;
    const omen = omenById(rec.omen);
    const gain = depthFor(this.theme, answer.tier, omen, index, rec.day, rec.promptIds.length);
    const before = totalDepth(rec);
    const record: AnswerRecord = {
      promptId: prompt.id,
      input,
      answer: answer.answer,
      tier: answer.tier as Tier,
      openSecret: !!answer.openSecret,
      depth: gain,
      rejects: rec.active?.rejects ?? [],
      timeMs: Math.max(0, Date.now() - (rec.active?.startedAt ?? Date.now())),
      category: prompt.category,
    };
    rec.answers.push(record);
    rec.active = null;
    rec.sanity = sanityAfterAnswer(rec.sanity, gain, answer.tier);
    if (eslOn()) noteWord({ en: answer.answer, promptId: prompt.id, question: prompt.text, why: slip ? 'spelling' : 'said', ...(slip ? { typed: input } : {}) });
    if (rec.answers.length >= rec.promptIds.length) rec.finished = true;
    saveDay(rec);
    // The census hears it while the line pays out, so its share is ready for the reveal.
    this.tellCensus(rec, prompt.id, answer.answer);
    // A rare answer pays out enough cable for something to pass the porthole.
    let sighting: Sighting | null = null;
    if (!rec.practice && answer.tier >= SIGHTING_TIER) {
      const seen = loadSightings();
      const s = sightingAlong(this.theme, this.theme.bestiary, new Set(Object.keys(seen)), before, before + gain, `${playerId()}|${rec.day}|${prompt.id}`);
      if (s) {
        sighting = { id: s.creature.id, day: rec.day, depth: s.depth, at: Date.now(), promptId: prompt.id };
        saveSighting(sighting);
        void loadPlate(s.creature.id); // its plate arrives while the line pays out
      }
    }
    this.abyss.tension = 0;
    this.sound.setTension(0);
    const screen = plate.closest('.screen');
    if (screen) screen.classList.add(this.reduced ? 'fade-away' : 'sink-away');
    await this.descend(before, before + gain, record);
    this.showReveal(record, prompt, answer, sighting, slip, lenient);
  }

  private async timeout(prompt: PromptDef) {
    const rec = this.rec!;
    const record: AnswerRecord = {
      promptId: prompt.id,
      input: null,
      answer: null,
      tier: 0,
      depth: 0,
      rejects: rec.active?.rejects ?? [],
      timeMs: timeLimitMs(omenById(rec.omen), !!rec.easy),
      category: prompt.category,
    };
    rec.answers.push(record);
    rec.active = null;
    rec.sanity = clampSanity(rec.sanity - SANITY.timeout);
    if (rec.answers.length >= rec.promptIds.length) rec.finished = true;
    saveDay(rec);
    if (eslOn()) for (const en of othersSaid(prompt, [], [], 3)) noteWord({ en, promptId: prompt.id, question: prompt.text, why: 'missed' });
    this.tellCensus(rec, prompt.id, null);
    this.setMadness(rec.sanity);
    this.sound.timeout();
    if (this.settings.haptics) Sound.buzz([60, 40, 60]);
    this.abyss.pulse(0.08);
    await sleep(this.reduced ? 0 : 500);
    this.showReveal(record, prompt, null);
  }

  /** The sink after an accepted answer: counter, particles, banners, the eye. */
  private async descend(from: number, to: number, record: AnswerRecord) {
    const gain = to - from;
    const tier = record.tier;
    const dur = this.reduced ? 400 : 1500 + Math.min(gain, 1600) * 1.5;
    this.sound.accept(tier);
    this.sound.descend(dur, gain);
    // Buzz only for the rare finds, so a buzz means something.
    if (this.settings.haptics && tier >= 4) Sound.buzz(tier === 6 ? [30, 70, 120] : tier === 5 ? [20, 60, 80] : 20);
    this.abyss.pulse(0.12 + tier * 0.07);
    if (tier >= 4) this.abyss.summon(0.55 + (tier - 4) * 0.2);
    if (tier === 6) this.openEye();
    this.setMadness(this.rec!.sanity);

    const num = h('span', { class: 'n' }, fmtMetres(from));
    const readout = h('div', { class: 'descent-readout', 'aria-hidden': 'true' }, num, h('small', {}, gain ? `+${fmtMetres(gain)} m` : ''));
    document.body.append(readout);
    let zoneBefore = zoneFor(this.theme, from).key;
    const crossed = (score: number) => {
      const z = zoneFor(this.theme, score).key;
      if (z === zoneBefore) return;
      zoneBefore = z;
      this.banner(z, cam(to));
      this.sound.zone();
    };
    const prev = this.abyss.onDepth;
    this.abyss.onDepth = (d) => {
      // The first frame of a sink can sit a hair above where it began. Kept in
      // range, a dive that starts on a zone's edge never seems to rise into the last zone.
      const c = Math.min(cam(to), Math.max(cam(from), d));
      prev?.(c);
      const score = c - CAM_OFFSET;
      num.textContent = fmtMetres(score);
      crossed(score);
    };
    await this.abyss.descendTo(cam(to), dur);
    this.abyss.onDepth = prev;
    num.textContent = fmtMetres(to);
    this.paintDepth(to);
    // Landing exactly on a zone's edge still counts as arriving in it.
    crossed(to);
    await sleep(this.reduced ? 0 : 380);
    // A zone crossed late in the sink still gets its moment before the reveal rises.
    await this.bannerRead();
    if (this.reduced) readout.remove();
    else {
      readout.classList.add('leaving');
      window.setTimeout(() => readout.remove(), 500);
    }
  }

  /** A zone's name written across the water. `dest` is where the camera is headed. */
  private banner(zoneKey: string, dest = this.abyss.depth) {
    const z = this.theme.zones.find((x) => x.key === zoneKey);
    if (!z) return;
    this.dismissBanner(true);
    // Below the Eye when it is open, or will be by the end of this sink.
    const below = this.eyeIsOpen || Math.max(this.abyss.depth, dest) >= EYE_NEAR;
    const nameEl = h('span', { class: 'name' }, z.name);
    const b = h('div', { class: `zone-banner${below ? ' below-eye' : ''}`, 'aria-hidden': 'true' }, nameEl, h('span', { class: 'sub' }, z.subtitle));
    document.body.append(b);
    madden(nameEl, Math.max(z.from, dest - CAM_OFFSET), this.reduced);
    this.bannerEl = b;
    this.bannerAt = performance.now();
    if (zoneKey !== 'surface') this.announce(`${z.name}. ${sentence(z.subtitle)}`);
    window.setTimeout(
      () => {
        if (this.bannerEl === b) this.bannerEl = null;
        b.remove();
      },
      this.reduced ? BANNER_READ_MS + 400 : 4300,
    );
  }

  /** Wait until the current zone banner has been on screen long enough to read. */
  private async bannerRead() {
    if (!this.bannerEl) return;
    const wait = this.bannerAt + (this.reduced ? 1500 : BANNER_READ_MS) - performance.now();
    if (wait > 0) await sleep(wait);
  }

  /** Fade the zone banner out from wherever its own animation has got to. */
  private dismissBanner(now = false) {
    const b = this.bannerEl;
    if (!b) return;
    this.bannerEl = null;
    if (now || this.reduced) {
      b.remove();
      return;
    }
    const opacity = getComputedStyle(b).opacity;
    b.style.animation = 'none';
    b.style.opacity = opacity;
    void b.offsetWidth;
    b.classList.add('leaving');
    window.setTimeout(() => b.remove(), 700);
  }

  private showReveal(record: AnswerRecord, prompt: PromptDef, answer: AnswerDef | null, sighting: Sighting | null = null, slip = false, lenient: Leniency | null = null) {
    const rec = this.rec!;
    const n = rec.answers.length;
    const count = rec.promptIds.length;
    const last = n >= count;
    const total = totalDepth(rec);
    const tier = record.tier ? tierDef(this.theme, record.tier) : null;
    const kids: Array<HTMLElement | null> = [h('p', { class: 'kicker' }, `Question ${n} of ${count}`)];
    const said: string[] = [];
    const census = this.censusEl(rec, prompt.id, !!(tier && answer));
    if (tier && answer) {
      const bell = isBellQuestion(rec, n - 1);
      const line = answer.openSecret ? pickLine(this.theme.openSecret.lines, prompt.id, answer.answer) : pickLine(tier.lines, prompt.id, answer.answer);
      // A borderline answer the deep let through is told how lenient the deep is being. It shows the
      // spelling that was taken, so it stands in for the wry word a forgiven spelling slip gets.
      const stretch = lenient ? lenientRemark(this.theme.lenient.lines, lenient, prompt.id) : null;
      const esl = eslOn();
      const plain = slip && !stretch && esl ? eslSpellLine(answer.answer, `${prompt.id}|${record.input ?? ''}`) : null;
      const remark = slip && !stretch && !plain ? slipRemark(this.theme.slips.lines, answer.answer, prompt.id, record.input ?? '') : null;
      const tr = esl ? translateWord(answer.answer) : null;
      kids.push(
        medallion(tier.tier, 88),
        h('h2', { class: `tier-name${tier.tier === 6 ? ' iridescent' : ''}`, id: 'reveal-title', style: `--tier-color: var(--color-tier-${tier.tier})` }, tier.name),
        h('div', { class: 'answer-row' }, h('p', { class: 'echo' }, `“${answer.answer}”`, esl ? hearButton(answer.answer) : null), h('p', { class: 'gain' }, `+${fmtMetres(record.depth)} m`)),
        tr ? h('p', { class: 'esl-echo-tr', lang: eslHtmlLang() }, tr) : null,
        stretch ? lenientNode('p', 'slip lenient', stretch) : null,
        plain ? spellNote(plain, eslSpellNote()) : null,
        remark ? h('p', { class: 'slip' }, remark.before, h('span', { class: 'spelt' }, remark.answer), remark.after) : null,
        census?.el ?? null,
        bell ? h('p', { class: 'bell-mark' }, '♁ The bell tolled: twice as deep') : null,
        answer.openSecret ? h('p', { class: 'secret' }, `${this.theme.openSecret.emoji} ${this.theme.openSecret.name}`) : null,
        h('p', { class: 'line' }, line),
        answer.lore ? h('p', { class: 'lore' }, answer.lore) : null,
      );
      said.push(`${tier.name}. ${answer.answer}.`, stretch?.text ?? plain?.text ?? remark?.text ?? '', `${fmtMetres(record.depth)} metres deeper, ${fmtMetres(total)} in all.`, census?.said ?? '');
      if (bell) said.push('The bell tolled: twice as deep.');
      if (answer.openSecret) said.push(`${this.theme.openSecret.name}.`);
      // Some lines open with the tier's own name; say it once.
      said.push(line.startsWith(`${tier.name}.`) ? line.slice(tier.name.length + 1).trim() : line, answer.lore ?? '');
      const creature = sighting && this.theme.bestiary.find((c) => c.id === sighting.id);
      if (sighting && creature) {
        const seen = Object.keys(loadSightings()).filter((id) => this.theme.bestiary.some((c) => c.id === id)).length;
        kids.push(sightingCard(creature, sighting, seen, this.theme.bestiary.length));
        said.push(`A sighting at ${fmtMetres(sighting.depth)} metres: ${creature.name}. ${creature.line}`);
      }
    } else {
      const line = pickLine(this.theme.refused.lines.timeout, prompt.id, rec.day);
      const rare = prompt.answers.filter((a) => a.tier >= 5).slice(0, 3);
      const might = rare.length ? `The deep would have taken ${rare.map((a) => `“${a.answer}”`).join(', ')}.` : '';
      kids.push(
        medallion(0, 88),
        h('h2', { class: 'tier-name', id: 'reveal-title', style: '--tier-color: var(--color-refused)' }, 'Out of air'),
        h('div', { class: 'answer-row' }, h('p', { class: 'gain' }, '+0 m')),
        census?.el ?? null,
        h('p', { class: 'line' }, line),
        might ? h('p', { class: 'lore' }, might) : null,
      );
      said.push('Out of air. No depth gained.', census?.said ?? '', line, might);
    }
    // ESL help: the words others gave, to read, hear and learn.
    if (eslOn()) {
      const top = this.heard.get(`${rec.day}|${prompt.id}`)?.count?.top.map(([a]) => a).filter(Boolean) ?? [];
      const others = othersSaid(prompt, answer ? [answer.answer] : [], top, 5);
      const block = othersBlock(others);
      if (block) {
        kids.push(block);
        void loadGlossary().then(() => {
          if (!block.isConnected) return;
          const fresh = othersBlock(others);
          if (fresh) block.replaceWith(fresh);
        });
      }
    }
    let leaving = false;
    const next = h(
      'button',
      {
        class: 'btn primary',
        type: 'button',
        onclick: () => {
          if (leaving) return;
          leaving = true;
          this.sound.click();
          this.closeEye();
          if (last) this.finishDive();
          else this.nextPrompt();
        },
      },
      last ? 'Read the log of your descent' : 'Descend further',
    );
    kids.push(h('div', { class: 'actions' }, next));
    kids.push(disputeBlock(prompt, record.rejects, rec.day, { onDispute: (input, kept) => this.disputed(input, kept) }));
    const eyeOpen = record.tier === 6 || (last && total >= 7000);
    if (eyeOpen) this.openEye();
    // Near the floor the sea opens the Eye itself, whatever the answer was.
    const beneath = eyeOpen || cam(total) >= EYE_NEAR;
    const screen = h('section', { class: `screen reveal-screen stagger${beneath ? ' beneath-eye' : ''}`, 'aria-labelledby': 'reveal-title' }, ...kids);
    this.show(screen, 'down', { back: () => this.askLeaveDive() });
    // The tier's name goes strange in the deep, except the pearl of the Unspeakable.
    const title = screen.querySelector<HTMLElement>('#reveal-title:not(.iridescent)');
    if (title) madden(title, total, this.reduced, this.madLevel(total));
    // Once the words have risen, the open Eye looks down at what was said.
    if (beneath) {
      const look = window.setTimeout(() => this.gazeAt(screen.querySelector('.echo') ?? screen.querySelector('#reveal-title')), this.reduced ? 0 : 900);
      this.loops.push(() => clearTimeout(look));
    }
    this.announce(said.filter(Boolean).join(' '));
    setTimeout(() => next.isConnected && !this.sheets.length && next.focus({ preventScroll: true }), this.reduced ? 0 : 700);
    // On a short screen the way on can rise below the fold: once it has risen, bring it just into view.
    setTimeout(() => !leaving && next.isConnected && next.scrollIntoView({ block: 'nearest', behavior: this.reduced ? 'auto' : 'smooth' }), this.reduced ? 0 : 1600);
  }

  // ============================================================== the census

  /** Whether this dive joins the census: a daily dive, kept, with a relay to tell. */
  private counts(rec: DayRecord): boolean {
    return !rec.practice && hasRelay() && !isEphemeral();
  }

  /** Tell the census of a daily answer (null: out of air). It never holds the dive up, and a failure is only silence. */
  private tellCensus(rec: DayRecord, promptId: string, answer: string | null) {
    if (!this.counts(rec)) return;
    const key = `${rec.day}|${promptId}`;
    if (this.heard.has(key)) return;
    const heard: Heard = { done: false, count: null, wait: Promise.resolve(null) };
    heard.wait = censusReport(rec.day, relayId(playerId()), promptId, answer)
      .catch(() => null)
      .then((c) => {
        heard.done = true;
        heard.count = c;
        if (c) keepCensus(rec.day, promptId, { total: c.total, mine: c.mine });
        return c;
      });
    this.heard.set(key, heard);
  }

  /**
   * The reveal's census line: "4% of today’s 212 divers said it." Written at once
   * when the relay has answered during the descent, or as soon as it does (and
   * read out then); left out when there is no relay or it cannot be reached.
   */
  private censusEl(rec: DayRecord, promptId: string, answered: boolean): { el: HTMLElement; said: string } | null {
    const heard = this.heard.get(`${rec.day}|${promptId}`);
    if (rec.practice || !heard || (heard.done && !heard.count)) return null;
    const el = h('p', { class: 'census' });
    if (heard.count) {
      el.textContent = censusLine(heard.count, CENSUS_MIN, answered);
      return { el, said: el.textContent };
    }
    el.classList.add('waiting');
    el.setAttribute('aria-live', 'polite');
    void heard.wait.then((c) => {
      if (!el.isConnected) return;
      if (!c) el.remove();
      else {
        el.textContent = censusLine(c, CENSUS_MIN, answered);
        el.classList.remove('waiting');
      }
    });
    return { el, said: '' };
  }

  /**
   * The log's census: each answer's share beside its tier, and under it the
   * answers today's divers gave most. Anything the relay has not heard from this
   * device yet is counted on the way (it never counts twice).
   */
  private censusForLog(rec: DayRecord, rows: LogRow[], token: number) {
    const items = rec.answers.map((a) => ({ id: a.promptId, answer: a.answer }));
    void censusRead(rec.day, relayId(playerId()), items)
      .then((counts) => {
        for (const c of counts) {
          keepCensus(rec.day, c.prompt, { total: c.total, mine: c.mine });
          const row = rows.find((r) => r.a.promptId === c.prompt);
          if (row && token === this.token) this.fillCensusRow(row, c);
        }
      })
      .catch(() => {
        /* the log simply has no census today */
      });
  }

  private fillCensusRow(row: LogRow, c: CensusCount) {
    const { a, p } = row;
    const answered = !!a.answer;
    const tag = shareTag(c, CENSUS_MIN, answered);
    row.t.querySelector('.share')?.remove();
    if (tag) row.t.append(h('span', { class: 'share' }, row.t.textContent ? ` · ${tag}` : tag));
    row.slot.replaceChildren();
    if (c.total < CENSUS_MIN) {
      row.slot.append(h('p', { class: 'census-note' }, censusWait(c.total, CENSUS_MIN)));
      return;
    }
    const tierOf = new Map(p?.answers.map((x) => [x.answer, x.tier]) ?? []);
    const list = p ? censusRows(c, new Set(tierOf.keys()), a.answer) : [];
    const air = outOfAir(c);
    if (!list.length && !air) return;
    row.common?.remove(); // the census says it better than the bank's guess
    const parts: Array<HTMLElement | null> = [
      h('p', { class: 'census-head' }, h('b', {}, diversSaid(c))),
      list.length
        ? h(
            'ol',
            { class: 'census-rows' },
            ...list.map((r) => {
              const tier = tierOf.get(r.answer) ?? 0;
              return h(
                'li',
                { class: r.yours ? 'yours' : '', style: `--part: ${r.part.toFixed(3)}; --tier-color: ${tier ? `var(--color-tier-${tier})` : 'var(--color-ink-muted)'}` },
                seal(tier),
                h('span', { class: 'ans' }, r.answer, r.yours ? h('span', { class: 'you' }, ' · yours') : null),
                h('span', { class: 'pct' }, r.share),
              );
            }),
          )
        : null,
      air ? h('p', { class: 'census-foot' }, airLine(air, c.total, !answered)) : null,
    ];
    row.slot.append(...parts.filter((x): x is HTMLElement => !!x));
  }

  // ============================================================== results

  private finishDive() {
    const rec = this.rec!;
    rec.finished = true;
    rec.active = null;
    saveDay(rec);
    // The cult's board hears of it (if this browser belongs to one); it never holds the log up.
    if (!rec.practice) void postDiveToCult({ playerId: playerId() }, rec.day, totalDepth(rec));
    this.openResults(rec);
  }

  private openResults(rec: DayRecord) {
    this.rec = rec;
    const total = totalDepth(rec);
    this.hud.el.hidden = false;
    this.sounding.el.hidden = false;
    this.hud.title.textContent = rec.practice ? 'Practice' : `No. ${rec.day} · log`;
    if (Math.abs(this.abyss.depth - cam(total)) > 1) void this.abyss.descendTo(cam(total), this.reduced ? 0 : 3200);
    this.setMadness(rec.sanity);
    const zone = zoneFor(this.theme, total);
    const landmark = landmarkFor(this.theme, total);
    const place = landmark?.name ?? zone.name;
    const { days, marks, career } = this.careerNow();
    const rank = cultRankFor(this.theme, career.streak);
    const shareCareer = rec.practice || !career.daysPlayed ? null : { title: this.personaTitle(career, days), depth: career.depth, lantern: career.streak };
    // What today's dive did to the career: the metres it added, milestones carved, a ward.
    const day = rec.practice ? null : careerDay(career, rec.day);
    const gain = day?.dive ? careerGainPlate(career, day, marks, resultsNews(career, this.theme.career, playerId(), rec.day)) : null;
    const deepestTier = Math.max(0, ...rec.answers.map((a) => a.tier));
    // What the dive brought to hand of the story: told once, here, and kept in the Logbook.
    const storyEl = rec.practice ? null : this.storyNews(career, days);

    const sightings = loadSightings();
    const log = h('ol', { class: 'plate dive-log', 'aria-label': 'Your answers' });
    const rows: LogRow[] = [];
    rec.answers.forEach((a, i) => {
      // After a reload a question's answers may still be on their way: its words are known all the same.
      const p = this.bank.byId.get(a.promptId);
      const words = (p ?? this.bank.about(a.promptId))?.text ?? '';
      const tier = a.tier ? tierDef(this.theme, a.tier) : null;
      const more = h('div', { class: 'more' });
      // The census of the day's divers goes here, after the lore, once the relay answers.
      const slot = h('div', { class: 'census-slot' });
      let common: HTMLElement | null = null;
      if (p) {
        const def = p.answers.find((x) => x.answer === a.answer);
        if (def?.lore) more.append(h('p', {}, def.lore));
        more.append(slot);
        const rarest = p.answers.filter((x) => x.tier === 6).slice(0, 6);
        const commonest = p.answers.filter((x) => x.tier === 1).slice(0, 5);
        if (rarest.length) more.append(h('p', {}, h('b', {}, 'Unspeakable answers: '), rarest.map((x) => x.answer).join(', ')));
        if (commonest.length) more.append((common = h('p', {}, h('b', {}, 'What everyone said: '), commonest.map((x) => x.answer).join(', '))));
      } else more.append(slot);
      // "Refused" is for an answer the deep refused. A question that ran out of air says only that.
      const t = h('span', { class: 't', style: tier ? `color: var(--color-tier-${tier.tier})` : '' }, a.openSecret ? this.theme.openSecret.name : tier?.name ?? (a.answer ? this.theme.refused.name : ''));
      rows.push({ a, p, t, slot, common });
      for (const s of Object.values(sightings)) {
        const c = s.day === rec.day && s.promptId === a.promptId && !rec.practice ? this.theme.bestiary.find((x) => x.id === s.id) : null;
        if (c) more.append(h('p', {}, h('b', {}, 'Sighted: '), `${c.name}, at ${fmtMetres(s.depth)} m.`));
      }
      const refused = disputeBlock(p, a.rejects, rec.day, { note: false, onDispute: (input, kept) => this.disputed(input, kept) });
      if (refused) more.append(refused);
      log.append(
        h(
          'li',
          {},
          h(
            'details',
            {},
            h(
              'summary',
              {},
              seal(a.tier, 'g seal'),
              h(
                'span',
                {},
                h('span', { class: 'q' }, `${i + 1}. ${words}`),
                h('span', { class: `a${a.answer ? '' : ' miss'}` }, a.answer ?? 'Out of air'),
                t,
              ),
              h('span', { class: 'm' }, `${fmtMetres(a.depth)} m`),
              h('span', { class: 'chev', 'aria-hidden': 'true' }),
            ),
            more,
          ),
        ),
      );
    });

    const shareBtn = h('button', { class: 'btn primary', type: 'button', html: `${icon('share')}<span>Share</span>` }) as HTMLButtonElement;
    const cardBtn = h('button', { class: 'btn', type: 'button', html: `${ICONS.image}<span>Save card</span>` }) as HTMLButtonElement;
    const doShare = async (btn: HTMLButtonElement, img: boolean) => {
      if (btn.classList.contains('busy')) return; // drawing the card takes a moment; one tap is enough
      this.sound.click();
      btn.classList.add('busy');
      btn.setAttribute('aria-busy', 'true');
      try {
        const out = await shareDive(this.theme, rec, img, shareCareer);
        if (out === 'copied') this.toast('Copied your descent. Paste it anywhere.');
        else if (out === 'failed') this.openShareText(shareText(this.theme, rec, shareCareer));
        else if (typeof out === 'object') this.openCard(out.card, rec);
      } finally {
        btn.classList.remove('busy');
        btn.removeAttribute('aria-busy');
      }
    };
    shareBtn.addEventListener('click', () => void doShare(shareBtn, false));
    cardBtn.addEventListener('click', () => void doShare(cardBtn, true));

    const shareRow = h('div', { class: 'share-row' }, shareBtn, cardBtn);
    const todayLog = !rec.practice && rec.day === dayNumberFor(new Date());
    const totalEl = h('h2', { class: 'total', id: 'total', tabindex: '-1' }, fmtMetres(total), h('small', {}, 'm'));
    const screen = h(
      'section',
      { class: 'screen results-screen stagger', 'aria-labelledby': 'total' },
      h(
        'div',
        { class: 'result-head' },
        h('p', { class: 'kicker' }, rec.practice ? 'Practice dive · not recorded' : `Dive No. ${rec.day} · the log of your descent`),
        rec.answers.length ? medallion(deepestTier, 76) : null,
        totalEl,
        h('p', { class: 'landmark', 'data-mad': '' }, place),
        place !== zone.name ? h('p', { class: 'zone-name' }, zone.name) : null,
        h('p', { class: 'line' }, pickLine(landmark?.lines ?? [], rec.day, total)),
        h('p', { class: 'glyph-row', 'aria-hidden': 'true' }, ...rec.answers.map((a) => seal(a.tier))),
      ),
      h(
        'div',
        { class: 'plate stat-strip' },
        h('div', {}, h('span', { class: 'v' }, `${rec.sanity}%`), h('span', { class: 'k' }, 'sanity')),
        h('div', {}, h('span', { class: 'v' }, String(career.streak)), h('span', { class: 'k' }, career.streak === 1 ? 'day lantern' : 'days lantern')),
        h('div', {}, h('span', { class: 'v rank' }, rank.name), h('span', { class: 'k' }, 'rank')),
      ),
      gain?.el ?? null,
      todayLog ? ascentLedger(true) : null,
      storyEl,
      shareRow,
      rec.answers.length ? h('p', { class: 'log-hint' }, 'Tap a question to open it: what other divers said, its rarest answers, and anything the deep refused.') : null,
      log,
      h(
        'div',
        { class: 'title-actions' },
        todayLog ? this.chartEntry() : rec.practice
          ? h('button', { class: 'btn', type: 'button', onclick: () => void this.beginPractice(this.diveTopics) }, 'Another practice dive')
          : null,
        h('button', { class: 'btn ghost', type: 'button', onclick: () => this.showTitle() }, 'Return to the surface'),
      ),
    );
    this.closeEye();
    const token = this.show(screen, 'down', { back: () => this.showTitle() });
    if (todayLog) shareRow.after(this.countdownEl(rec.day));
    if (this.counts(rec)) this.censusForLog(rec, rows, token);
    const landmarkEl = screen.querySelector<HTMLElement>('.landmark[data-mad]');
    if (landmarkEl) madden(landmarkEl, total, this.reduced);
    if (gain && day) {
      // The career counts up to its new depth once the log has surfaced.
      if (!this.reduced) gain.num.textContent = fmtMetres(day.before);
      const start = window.setTimeout(() => this.loops.push(countUp(gain.num, day.before, day.after, 1800, this.reduced)), this.reduced ? 0 : 900);
      this.loops.push(() => clearTimeout(start));
    }
    const carved = day ? day.milestones.map((i) => marks[i]?.name).filter(Boolean) : [];
    this.announce(
      `${rec.practice ? 'Practice dive over' : 'Dive complete'}. ${fmtMetres(total)} metres, ${place}.` +
        (day?.dive ? ` Career depth ${fmtMetres(day.after)} metres.` : '') +
        (carved.length ? ` Milestone carved: ${carved.join(', ')}.` : ''),
    );
    window.setTimeout(() => totalEl.isConnected && !this.sheets.length && totalEl.focus({ preventScroll: true }), this.reduced ? 0 : 450);
  }

  private openEye() {
    if (this.eyeIsOpen) return;
    this.eyeIsOpen = true;
    this.abyss.setEye(1);
    this.sound.eye();
    document.documentElement.classList.add('eye-open');
  }

  private closeEye() {
    this.abyss.lookAt(0, 0.4);
    if (!this.eyeIsOpen) return;
    this.eyeIsOpen = false;
    this.abyss.setEye(0);
    document.documentElement.classList.remove('eye-open');
  }

  /** Turn the Eye's gaze onto something on the page: the answer it has just heard. */
  private gazeAt(el: Element | null) {
    if (!el?.isConnected) return;
    const r = el.getBoundingClientRect();
    const h = Math.max(1, window.innerHeight);
    const x = (r.left + r.width / 2 - window.innerWidth / 2) / (h * 0.3);
    const y = (r.top + r.height / 2 - h * 0.36) / (h * 0.3);
    const k = Math.min(1, 1 / Math.max(1e-3, Math.hypot(x, y)));
    this.abyss.lookAt(x * k, y * k);
  }

  // =============================================================== sheets

  private openCard(blob: Blob, rec: DayRecord) {
    const url = URL.createObjectURL(blob);
    const total = totalDepth(rec);
    const place = landmarkFor(this.theme, total)?.name ?? zoneFor(this.theme, total).name;
    const body = [
      h('img', { class: 'card-preview', src: url, alt: `Sounding chart of the dive: ${fmtMetres(total)} metres, ${place}` }),
      h('p', { class: 'flavor' }, 'Press and hold the card to save or share it. On a computer, ', h('span', { class: 'nowrap' }, 'right-click'), ' it.'),
    ];
    const actions = ARTIFACT
      ? undefined
      : [h('a', { class: 'btn primary', href: url, download: `cthulhoo-${rec.practice ? 'practice' : rec.day}.png`, html: `${ICONS.image}<span>Download the card</span>` })];
    this.sheet('Your sounding chart', body, { actions, onClose: () => window.setTimeout(() => URL.revokeObjectURL(url), 400) });
  }

  private openShareText(text: string) {
    const area = h('textarea', { class: 'share-text', id: 'share-text', readonly: true, rows: 7, 'aria-label': 'Your descent, ready to copy' }) as HTMLTextAreaElement;
    area.value = text;
    this.sheet('Copy your descent', [h('p', {}, 'This browser would not copy it for you. The text is selected. Copy it and paste it anywhere.'), area], { focus: area });
    area.select();
  }

  /**
   * A modal sheet: the page behind goes inert, Tab stays inside, Escape or a tap
   * on the water closes it, and focus goes back to whatever opened it.
   */
  private sheet(title: string, body: Array<HTMLElement | null>, opts: SheetOpts = {}): Sheet {
    const active = document.activeElement;
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    const id = `sheet-title-${++this.sheetSeq}`;
    const closeBtn = h('button', { class: 'icon-btn close', type: 'button', 'aria-label': 'Close', html: icon('close') });
    const panel = h(
      'div',
      { class: 'sheet-panel', tabindex: '-1' },
      h('div', { class: 'sheet-head' }, h('h2', { id }, title), closeBtn),
      h('div', { class: 'sheet-body' }, ...body),
      opts.actions?.length ? h('div', { class: 'sheet-actions' }, ...opts.actions) : null,
    );
    const el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id }, panel);
    let closed = false;
    const close = (quiet = false, restoreFocus = true) => {
      if (closed) return;
      closed = true;
      this.sheets = this.sheets.filter((s) => s !== entry);
      this.syncInert();
      this.syncGuard();
      if (!quiet) this.sound.click();
      opts.onClose?.();
      if (this.reduced) el.remove();
      else {
        el.classList.add('closing');
        window.setTimeout(() => el.remove(), 260);
      }
      if (restoreFocus && opener?.isConnected && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
    };
    const entry: Sheet = { el, close };
    closeBtn.addEventListener('click', () => close());
    el.addEventListener('click', (e) => {
      if (e.target === el) close();
    });
    document.body.append(el);
    this.sheets.push(entry);
    this.syncInert();
    this.syncGuard();
    (opts.focus ?? panel).focus({ preventScroll: true });
    return entry;
  }

  private syncInert() {
    const top = this.sheets[this.sheets.length - 1]?.el ?? null;
    this.appEl.inert = !!top;
    for (const s of this.sheets) s.el.inert = s.el !== top;
  }

  private openHowTo(then?: () => void) {
    this.sound.click();
    const steps = this.theme.howToPlay.length
      ? this.theme.howToPlay
      : [
          'Seven questions rise from the deep each day. Each has many true answers.',
          'Common answers keep you in the shallows. The rarer your true answer, the deeper you sink.',
          'You have 25 seconds per question. A wrong answer costs nothing but time.',
        ];
    const ladder = h('ul', { class: 'tier-ladder' });
    for (const t of this.theme.tiers) {
      ladder.append(h('li', { style: `--tier-color: var(--color-tier-${t.tier})` }, seal(t.tier), h('span', { class: 'n' }, t.name), h('span', { class: 'd' }, `${fmtMetres(t.depth)} m`)));
    }
    const body = [
      h('ol', { class: 'howto-steps' }, ...steps.map((s) => h('li', {}, h('span', {}, s)))),
      h('h3', {}, 'How deep each answer sinks you'),
      ladder,
      h('h3', {}, 'Omens and sanity'),
      h('p', {}, 'Each day brings an omen that bends the rules a little. Every diver shares it.'),
      h('p', {}, 'Knowledge has a price. Each metre, each refusal and each unspeakable answer costs a little sanity, and the deep begins to look back. Sanity never changes your depth.'),
      h('h3', {}, 'Your career'),
      h('p', {}, 'Every daily dive adds to your career depth. Dive on days in a row and your lantern burns brighter: each full week adds ×0.1 to what a dive earns, up to ×2.'),
      h('p', {}, 'Every seventh day in a row earns a ward, and you can hold two. A ward keeps the lantern lit through a missed day.'),
      h('p', {}, 'Miss a day with no ward and the sea gives you back a little, about a third of a usual dive. Milestones, once passed, are carved for good: you never drift above them.'),
    ];
    let sheet: Sheet | null = null;
    // First time through, the way down stays in reach at the foot of the sheet.
    const begin = then
      ? h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: () => {
              sheet?.close(true, false);
              then();
            },
          },
          'Begin the descent',
        )
      : null;
    sheet = this.sheet('How to descend', body, { actions: begin ? [begin] : undefined, focus: begin });
  }

  /** Every creature by zone: the ones seen, and shapes in the dark for the rest. */
  private openSightings() {
    this.sound.click();
    this.sheet('Sightings', bestiaryBody(this.theme, this.theme.bestiary, loadSightings()));
  }

  /** The answers the player has said the deep was wrong to refuse, to copy for the surveyors. */
  private disputesSection(): HTMLElement[] {
    const list = loadDisputes();
    if (!list.length) return [];
    const waiting = list.filter((d) => !d.sent).length;
    const copy = h('button', { class: 'btn', type: 'button' }, 'Copy the list') as HTMLButtonElement;
    copy.addEventListener('click', async () => {
      this.sound.click();
      const text = disputesText(list);
      try {
        await navigator.clipboard.writeText(text);
        this.toast('Copied. Send it to the surveyors.');
      } catch {
        this.openShareText(text);
      }
    });
    return [
      h('h3', {}, 'Answers you disputed'),
      h(
        'p',
        { class: 'flavor' },
        `${list.length === 1 ? 'One answer' : `${list.length} answers`} you said the deep was wrong to refuse. `,
        !disputesTravel()
          ? 'This dive has no line to the surveyors: copy the list and send it to them.'
          : waiting
            ? `${waiting === list.length ? (waiting === 1 ? 'It has' : 'They have') : `${waiting} of them have`} not reached the surveyors yet, and will be sent again when the line is up. You can also copy the list.`
            : 'The surveyors have them all. You can copy the list too.',
      ),
      copy,
    ];
  }

  /**
   * The surveyors' desk: every answer any diver has said the deep was wrong to
   * refuse, read from the relay, question by question. Those the deep has since
   * been taught are counted and left out. Reached by ?surveyors, or from Settings.
   */
  private async openDesk() {
    const status = h('p', { class: 'flavor', role: 'status' }, hasRelay() ? 'Calling the surface…' : 'The surface relay is not set up, so there is no desk to read.');
    const list = h('div', { class: 'desk' });
    const copy = h('button', { class: 'btn primary', type: 'button', disabled: true }, 'Copy the list') as HTMLButtonElement;
    const sheet = this.sheet('The surveyors’ desk', [status, list], { actions: [copy], onClose: () => dropParams('surveyors') });
    if (!hasRelay()) return;
    let rows: DisputeRow[];
    try {
      // This device's own disputes go up first, so the desk it reads has them.
      await sendDisputes();
      rows = await disputesRead();
    } catch {
      status.textContent = 'The surface relay cannot be reached. Check the connection, close this and try again.';
      return;
    }
    // The questions are fetched, to say which disputes the deep would now accept.
    const ids = [...new Set(rows.map((r) => r.prompt))];
    await Promise.race([this.summon(ids).catch(() => false), sleep(4000)]);
    if (!sheet.el.isConnected) return;
    const open = rows.filter((r) => {
      const p = this.bank.byId.get(r.prompt);
      return !p || matchAnswer(p, r.input).kind !== 'accept';
    });
    const taught = rows.length - open.length;
    const words = (id: string) => (this.bank.byId.get(id) ?? this.bank.about(id))?.text;
    status.textContent = open.length
      ? `${open.length === 1 ? 'One disputed answer' : `${open.length.toLocaleString('en-GB')} disputed answers`} from every diver, the most disputed first.${taught ? ` ${taught.toLocaleString('en-GB')} more the deep has since been taught.` : ''}`
      : rows.length
        ? 'Every answer disputed so far has since been taught to the deep.'
        : 'No diver has disputed an answer yet.';
    const by = new Map<string, DisputeRow[]>();
    for (const r of open) by.set(r.prompt, [...(by.get(r.prompt) ?? []), r]);
    for (const [id, group] of by) {
      list.append(
        h(
          'section',
          { class: 'desk-q' },
          h('h3', {}, words(id) ?? id),
          words(id) ? h('p', { class: 'desk-id' }, id) : null,
          h(
            'ul',
            {},
            ...group.map((r) => h('li', {}, h('span', { class: 'said' }, `“${r.input}”`), h('span', { class: 'desk-n' }, [r.verdict === 'unknown' ? null : r.verdict, r.voices > 1 ? `${r.voices} divers` : null].filter(Boolean).join(' · ')))),
          ),
        ),
      );
    }
    if (!open.length) return;
    copy.disabled = false;
    copy.addEventListener('click', async () => {
      this.sound.click();
      const text = deskText(open, words);
      try {
        await navigator.clipboard.writeText(text);
        this.toast('Copied the surveyors’ list.');
      } catch {
        this.openShareText(text);
      }
    });
  }

  // ================================================================ the Whispering Deep

  /** The title's way into today's riddle, saying how it stands. */
  private riddleEntry(): HTMLElement {
    const saved = loadRiddles()[this.today];
    const { riddle, attempt } = todaysRiddle(this.riddles, this.today, localDateKey(new Date()), saved);
    const status = riddle ? (attempt?.status ?? 'new') : 'gone';
    const left = attempt ? breathsLeft(attempt) : 0;
    const note =
      status === 'solved'
        ? `Answered · ${fmtMetres(attempt?.metres ?? 0)} m deeper`
        : status === 'sunk'
          ? 'Sunk beyond answering · read its page'
          : status === 'playing'
            ? `${left} ${left === 1 ? 'breath' : 'breaths'} left`
            : status === 'gone'
              ? 'Today’s riddle has sunk from the Codex'
              : 'A riddle in verse · up to 1,000 m';
    return modeButton('riddle', 'The Whispering Deep', note, status, () => this.openRiddle(), status === 'gone');
  }

  /** Today's riddle: a page of the Drowned Codex, read in the Gloaming. */
  private openRiddle() {
    void this.sound.start().then(() => this.sound.setMuted(this.settings.muted));
    this.sound.click();
    const day = this.today;
    const date = localDateKey(new Date());
    const { riddle, attempt } = todaysRiddle(this.riddles, day, date, loadRiddles()[day]);
    if (!riddle) {
      this.openCodex();
      return;
    }
    const buzz = (pattern: number | number[]) => this.settings.haptics && Sound.buzz(pattern);
    const screen = riddleScreen(
      { riddle, day, date, attempt, reducedMotion: this.reduced, slips: this.theme.slips.lines },
      {
        onBack: () => {
          this.sound.click();
          this.showTitle();
        },
        onFinished: (result) => this.riddleFinished(result),
        onCodex: () => this.openCodex(),
        announce: (text, urgent) => (urgent ? this.shout(text) : this.announce(text)),
        click: () => this.sound.click(),
        key: () => this.sound.key(),
        refuse: () => {
          this.sound.refuse();
          buzz(45);
        },
        accept: () => {
          this.sound.accept(5);
          buzz([20, 60, 80]);
        },
        whisper: () => this.sound.whisper(0.5),
        breath: () => this.sound.bubbles(5, 0.06),
        sink: () => {
          this.sound.timeout();
          buzz([60, 40, 60]);
        },
      },
    );
    this.hud.el.hidden = true;
    this.sounding.el.hidden = true;
    this.setMadness(100);
    this.closeEye();
    void this.abyss.descendTo(RIDDLE_DEPTH + CAM_OFFSET, this.reduced ? 0 : 3200);
    this.show(screen, 'down', { bare: true, back: () => this.showTitle() });
  }

  /** A riddle ended on screen. Its metres are already in the career, worked out from the saved riddles. */
  private riddleFinished(result: RiddleResult) {
    if (result.status !== 'solved' || result.metres <= 0) return;
    const { career } = this.careerNow();
    this.loops.push(
      ((t) => () => clearTimeout(t))(window.setTimeout(() => this.announce(`${fmtMetres(result.metres)} metres deeper. Your career depth is ${fmtMetres(career.depth)} metres.`), 2400)),
    );
  }

  /** Every Forbidden and Unspeakable answer given in a daily dive, newest first. */
  private async openReliquary() {
    this.sound.click();
    const days = loadDays();
    const relics = () => collectRelics(days, (id) => this.bank.about(id), this.theme, loadCensusKept());
    // A relic's line of lore lies with its question's answers: the newest relics' are fetched, and the case opens with or without them.
    const token = this.token;
    await Promise.race([this.bank.whole([...new Set(relics().map((r) => r.promptId))].slice(0, RELIC_FETCH)), sleep(RELIC_WAIT_MS)]);
    if (token !== this.token) return;
    this.sheet('The Reliquary', reliquaryBody(relics(), { theme: this.theme, min: CENSUS_MIN, today: dayNumberFor(new Date()) }));
  }

  /** Where the diver stands in the story: what is found, what is unread, what waits. */
  private storyNow(career: Career, days: ReturnType<typeof loadDays>) {
    const relics = collectRelics(days, (id) => this.bank.about(id), this.theme).length;
    const kept = loadStory(STORY.id);
    // ?story=all lays every page open, for reading the whole story in a preview.
    const all = new URLSearchParams(location.search).get('story') === 'all';
    const facts = all ? { career: Infinity, streak: Infinity, dives: Infinity, relics: Infinity } : storyFacts(career, relics);
    return storyProgress(STORY, facts, kept.read, kept.told);
  }

  /** The results' word of any page to hand that the diver has not yet looked at: it stays until the story is opened. */
  private storyNews(career: Career, days: ReturnType<typeof loadDays>): HTMLElement | null {
    const { fresh } = this.storyNow(career, days);
    if (!fresh.length) return null;
    return storyNotice(STORY, fresh, (id) => this.openStory(id));
  }

  /** The story so far, a page to a leaf, opened at the one asked for or the first unread. */
  private openStory(open?: string) {
    this.sound.click();
    const { days, career } = this.careerNow();
    const progress = this.storyNow(career, days);
    keepStory(STORY.id, { told: progress.found.map((p) => p.fragment.id) });
    this.sheet(STORY.title, storyBody(STORY, progress, { open, onRead: (id) => void keepStory(STORY.id, { read: [id] }) }), {
      // The Logbook's line counts the unread: draw it again if that is where we are.
      onClose: () => {
        const btn = [...document.querySelectorAll<HTMLElement>('.lb-keepsake')].find((b) => b.querySelector('.lb-keepsake__label')?.textContent === STORY.title);
        const note = btn?.querySelector('.lb-keepsake__note');
        if (note) note.textContent = storyNote(STORY, this.storyNow(career, days));
      },
    });
  }

  /** Every page the riddles have given up, the newest open. */
  private openCodex() {
    this.sound.click();
    this.sheet('The Drowned Codex', codexBody(this.riddles, loadRiddles()));
  }

  // ================================================================ the Séance

  /** What the Séance and the Cult need from the app. */
  private seanceEnv(): SeanceEnv {
    const now = new Date();
    const today = dayNumberFor(now);
    // Today's own questions are never asked by candlelight, so a séance cannot spoil the dive.
    const avoid = new Set([...(loadDays()[today]?.promptIds ?? []), ...promptsForDay(this.bank.prompts, today, this.bank.days, localDateKey(now))]);
    const tier = (t: number) => Math.max(1, Math.min(6, Math.round(t) || 1)) as Tier;
    return {
      prompts: this.bank.prompts,
      easy: this.bank.easy,
      level: (id) => this.bank.level(id),
      byId: this.bank.byId,
      whole: (ids) => this.bank.whole(ids),
      days: this.bank.days,
      avoid: [...avoid],
      theme: this.theme,
      today,
      reduced: this.reduced,
      playerId: playerId(),
      sound: {
        click: () => this.sound.click(),
        key: () => this.sound.key(),
        refuse: () => this.sound.refuse(),
        accept: (t) => this.sound.accept(tier(t)),
        tick: (urgent) => this.sound.tick(urgent),
        whisper: () => this.sound.whisper(0.4),
        zone: () => this.sound.zone(),
      },
      announce: (m) => this.announce(m),
      shout: (m) => this.shout(m),
      buzz: (pattern) => {
        if (this.settings.haptics) Sound.buzz(pattern);
      },
      // The water sinks with the deepest in the circle; the page takes the colour of where it is.
      onDepth: (m) => void this.abyss.descendTo(this.seanceCam(m), this.reduced ? 0 : 2600),
      topics: {
        daily: () => this.topics.daily(),
        all: () => this.topics.all(),
        pool: (choice) => this.topics.pool(choice),
        pack: (id) => this.topics.pack(id),
        topicOf: (p) => this.topics.topicOf(p),
        sameAs: (id) => this.topics.sameAs(id),
        ensure: (ids) => this.topics.ensure(ids),
        load: loadTopics,
        save: saveTopics,
      },
    };
  }

  /**
   * Where the water sits for the depth the circle has reached. From the Gloaming
   * down it is where the circle is. Shallower, it stays up where the light holds:
   * the Gloaming's dark rises from below while the page is still paper, and the
   * words set straight on the picture would sink into it.
   */
  private seanceCam(m: number): number {
    if (m <= 0) return TITLE_DEPTH;
    const dusk = Math.min(...this.theme.zones.map((z) => z.from).filter((f) => f > 0));
    return m >= dusk ? cam(m) : CAM_OFFSET + (m / dusk) * 60;
  }

  /** The title's way into the Séance, saying how it stands. */
  private seanceEntry(): HTMLElement {
    const relay = hasRelay();
    const seat = relay ? loadSeat() : null;
    const pass = loadPass();
    const lit = !!pass && pass.phase !== 'setup' && pass.phase !== 'ended';
    const note = seat
      ? `Your seat at ${seat.sign} is kept · sit back down`
      : lit
        ? 'A lantern is still lit · return to the circle'
        : relay
          ? 'A party for 2 to 12 · join with a sign like DAGON-7'
          : 'A party round one phone · 2 to 8 friends';
    return modeButton('seance', 'The Séance', note, seat || lit ? 'playing' : 'new', () => this.openSeance());
  }

  /** The Séance: friends answering the same questions by candlelight, across phones or round one. */
  private openSeance(opts: { sign?: string; table?: boolean } = {}, tapped = true) {
    if (tapped) {
      void this.sound.start().then(() => this.sound.setMuted(this.settings.muted));
      this.sound.click();
    }
    const soundBtn = h('button', { class: 'icon-btn sc-sound', type: 'button', 'aria-label': 'Sound', 'data-sound-toggle': '', onclick: () => this.toggleSound() });
    const s = seanceScreen(this.seanceEnv(), {
      ...opts,
      barEnd: soundBtn,
      onExit: () => {
        dropParams('seance', 'table');
        this.showTitle();
      },
    });
    this.hud.el.hidden = true;
    this.sounding.el.hidden = true;
    this.setMadness(100);
    this.closeEye();
    this.show(s.el, 'down', { bare: true, back: () => s.back() });
    this.renderSoundIcon();
    this.music.setScene('seance');
    // Whatever screen comes next puts the candles out and closes the line, and the dive's music returns.
    this.loops.push(() => {
      s.destroy();
      this.music.setScene('dive');
    });
  }

  /**
   * A revision dive: one class pack, a question at a time, every answer the diver
   * can name, then what they missed. Reached from Charted Waters, or by a link
   * (?revise=finance).
   */
  private openRevision(pack?: string, tapped = true) {
    if (tapped) {
      void this.sound.start().then(() => this.sound.setMuted(this.settings.muted));
      this.sound.click();
    }
    const soundBtn = h('button', { class: 'icon-btn sc-sound', type: 'button', 'aria-label': 'Sound', 'data-sound-toggle': '', onclick: () => this.toggleSound() });
    const today = this.dailyRecord();
    const r = revisionScreen(this.seanceEnv(), {
      pack,
      barEnd: soundBtn,
      // A dive still to be made today is not given away by a class pack's copy of its questions.
      heldBack: (id) => !today.finished && today.promptIds.includes(this.topics.sameAs(id)),
      onExit: () => {
        dropParams('revise');
        this.showTitle();
      },
    });
    this.hud.el.hidden = true;
    this.sounding.el.hidden = true;
    this.setMadness(100);
    this.closeEye();
    this.show(r.el, 'down', { bare: true, back: () => r.back() });
    this.renderSoundIcon();
    this.loops.push(() => r.destroy());
  }

  /** The title's way into the Convocation: a séance for a whole class, held on one big screen. */
  private classEntry(): HTMLElement {
    const relay = hasRelay();
    const place = relay ? loadClassPlace() : null;
    const note = place
      ? place.key
        ? `Your class ${place.sign} is open · return to it`
        : `Your seat at ${place.sign} is kept · sit back down`
      : relay
        ? 'A whole class on their phones · you host on the big screen'
        : 'Opens when the surface relay is set up';
    return modeButton('leaderboard', 'The Convocation', note, place ? 'playing' : 'new', () => this.openClass(), !relay);
  }

  /** The Convocation: one screen at the front of the room asks, and everyone answers on their own phone. */
  private openClass(opts: { sign?: string } = {}, tapped = true) {
    if (tapped) {
      void this.sound.start().then(() => this.sound.setMuted(this.settings.muted));
      this.sound.click();
    }
    const soundBtn = h('button', { class: 'icon-btn sc-sound', type: 'button', 'aria-label': 'Sound', 'data-sound-toggle': '', onclick: () => this.toggleSound() });
    const c = classScreen(this.seanceEnv(), {
      ...opts,
      barEnd: soundBtn,
      onExit: () => {
        dropParams('class');
        this.showTitle();
      },
    });
    this.hud.el.hidden = true;
    this.sounding.el.hidden = true;
    this.setMadness(100);
    this.closeEye();
    this.show(c.el, 'down', { bare: true, back: () => c.back() });
    this.renderSoundIcon();
    this.music.setScene('seance');
    this.loops.push(() => {
      c.destroy();
      this.music.setScene('dive');
    });
  }

  /** The Cult's line in the Logbook. */
  private cultNote(): string {
    if (!hasRelay()) return 'Opens when the surface relay is set up';
    const c = loadCult();
    return c ? `Your cult · ${c.sign}` : 'Found one, or join with a sign like BRINE-42';
  }

  /** The Cult: how deep your friends dived this week, on the surface relay's board. */
  private openCult(sign?: string) {
    this.sound.click();
    const rec = loadDays()[dayNumberFor(new Date())];
    const env = this.seanceEnv();
    this.sheet('The Cult', [cultBody(env, { sign, todayDepth: rec?.finished && !rec.practice ? totalDepth(rec) : undefined })], { onClose: () => dropParams('cult') });
  }

  private openLogbook() {
    this.sound.click();
    const { days, career } = this.careerNow();
    const sigils = computeSigils(days, (id) => this.bank.about(id), this.theme);
    const seen = Object.keys(loadSightings()).filter((id) => this.theme.bestiary.some((c) => c.id === id)).length;
    const codex = codexPages(this.riddles, loadRiddles());
    const relics = collectRelics(days, (id) => this.bank.about(id), this.theme);
    const story = this.storyNow(career, days);
    const keepsakes: Keepsake[] = [
      ...(story.total ? [{ icon: 'career' as const, label: STORY.title, note: storyNote(STORY, story), onOpen: () => this.openStory() }] : []),
      { icon: 'hint', label: 'Sightings', note: `${seen} of ${this.theme.bestiary.length} creatures`, onOpen: () => this.openSightings() },
      { icon: 'depth', iconHtml: sealSvg(6, 'icon'), label: 'The Reliquary', note: reliquaryNote(relics, this.theme), onOpen: () => void this.openReliquary() },
      {
        icon: 'riddle',
        label: 'The Drowned Codex',
        note: codex.found ? `${codex.found} of ${codex.found + codex.lost} pages found` : 'Answer a riddle to find its first page',
        onOpen: () => this.openCodex(),
      },
      { icon: 'cult', label: 'The Cult', note: this.cultNote(), onOpen: () => this.openCult() },
    ];
    const screen = logbookScreen(
      {
        theme: this.theme,
        career,
        persona: personaFor(career, sigils, days, this.theme, playerId(), this.today),
        sigils,
        stats: computeStats(days, this.today),
        today: this.today,
        reduced: this.reduced,
        keepsakes,
      },
      {
        onBack: () => {
          this.sound.click();
          this.showTitle();
        },
        onSettings: () => this.openSettings(),
      },
    );
    this.hud.el.hidden = true;
    this.sounding.el.hidden = true;
    this.closeEye();
    this.show(screen, 'down', { bare: true, back: () => this.showTitle() });
  }

  /** Sound, motion and vibration, and the answers you have disputed. */
  private openSettings() {
    this.sound.click();
    const vol = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: this.settings.volume, 'aria-label': 'Volume' }) as HTMLInputElement;
    vol.addEventListener('input', () => {
      this.settings.volume = Number(vol.value);
      this.sound.setVolume(this.settings.volume);
      saveSettings(this.settings);
    });
    const motion = h('input', { type: 'checkbox' }) as HTMLInputElement;
    motion.checked = this.reduced;
    motion.addEventListener('change', () => {
      this.settings.reducedMotion = motion.checked ? 'on' : 'off';
      this.setReduced(motion.checked);
      saveSettings(this.settings);
    });
    const haptics = h('input', { type: 'checkbox' }) as HTMLInputElement;
    haptics.checked = this.settings.haptics;
    haptics.addEventListener('change', () => {
      this.settings.haptics = haptics.checked;
      saveSettings(this.settings);
    });
    const sound = h('input', { type: 'checkbox' }) as HTMLInputElement;
    sound.checked = !this.settings.muted;
    sound.addEventListener('change', () => this.toggleSound());
    const music = h('input', { type: 'checkbox' }) as HTMLInputElement;
    music.checked = this.settings.music;
    music.addEventListener('change', () => {
      this.settings.music = music.checked;
      saveSettings(this.settings);
      this.music.setEnabled(music.checked);
    });
    const visions = h('input', { type: 'checkbox' }) as HTMLInputElement;
    visions.checked = this.settings.visions;
    visions.addEventListener('change', () => {
      this.settings.visions = visions.checked;
      saveSettings(this.settings);
    });
    // Only phones that can vibrate are offered vibration.
    const canBuzz = typeof navigator.vibrate === 'function';
    this.sheet('Settings', [
      h('label', { class: 'setting' }, h('span', {}, 'Sound'), sound),
      h('label', { class: 'setting' }, h('span', {}, 'Music'), music),
      h('label', { class: 'setting' }, h('span', {}, 'Volume'), vol),
      h('label', { class: 'setting' }, h('span', {}, 'Reduce motion'), motion),
      h('label', { class: 'setting' }, h('span', {}, 'Visions (glimpses of the comic)'), visions),
      canBuzz ? h('label', { class: 'setting' }, h('span', {}, 'Vibration'), haptics) : null,
      h('p', { class: 'flavor' }, 'No sound on an iPhone? Check the silent switch. Everything you play is kept only in this browser.'),
      ...this.eslSection(),
      ...this.disputesSection(),
    ]);
  }

  // ================================================================ ESL help (opt-in)

  /** The ESL switch in Settings: off unless turned on, for students learning English. */
  private eslSection(): HTMLElement[] {
    const on = h('input', { type: 'checkbox' }) as HTMLInputElement;
    on.checked = eslOn();
    const lang = h('select', { class: 'esl-lang-pick', 'aria-label': 'Translations in' }, ...ESL_LANGS.map((l) => h('option', { value: l.id, lang: l.html }, l.name))) as HTMLSelectElement;
    lang.value = eslSettings().lang;
    const langRow = h('label', { class: 'setting' }, h('span', {}, 'Translations in'), lang);
    const words = h('button', { class: 'btn ghost', type: 'button', onclick: () => this.openWords() }, 'My words');
    const sync = () => {
      langRow.hidden = !on.checked;
      words.hidden = !on.checked;
    };
    on.addEventListener('change', () => {
      setEsl({ on: on.checked });
      if (on.checked) void loadGlossary();
      sync();
    });
    lang.addEventListener('change', () => setEsl({ lang: lang.value as EslLang }));
    sync();
    return [
      h('h3', { class: 'setting-h' }, 'ESL help'),
      h('label', { class: 'setting' }, h('span', {}, 'Help for English learners'), on),
      h('p', { class: 'flavor' }, 'For students learning English. A word bank under each question, spelling that is close enough counts, a button to say your answer aloud, and the words others gave with translations. Your own word list keeps the words to practise.'),
      langRow,
      words,
    ];
  }

  /** The player's own word list: words to practise and words learned, each to read and hear. */
  private openWords() {
    this.sound.click();
    void loadGlossary().then(() => {
      const practise = wordList('practise');
      const learned = wordList('learned');
      const row = (w: ReturnType<typeof wordList>[number]) => {
        const li = wordChip(w.en);
        li.append(
          h('span', { class: 'esl-word-q' }, w.why === 'spelling' && w.typed ? `You wrote “${w.typed}”` : w.question),
          h('button', {
            class: 'esl-forget',
            type: 'button',
            'aria-label': `Remove ${w.en}`,
            onclick: () => {
              forgetWord(w.key);
              li.remove();
            },
            html: icon('close'),
          }),
        );
        return li;
      };
      const ids = revisionIds();
      const sheet = this.sheet(eslLabel('words').tr ? `My words · ${eslLabel('words').tr}` : 'My words', [
        h('p', { class: 'flavor' }, practise.length || learned.length ? 'Words you missed or misspelt wait here to practise. Spell a word right twice and it is learned.' : 'No words yet. Play a dive with ESL help on, and the words you miss or misspell are kept here.'),
        practise.length ? h('h3', { class: 'setting-h' }, bilingual('practise'), ` (${practise.length})`) : null,
        practise.length ? h('ul', { class: 'esl-words esl-list' }, ...practise.slice(0, 120).map(row)) : null,
        learned.length ? h('h3', { class: 'setting-h' }, bilingual('learned'), ` (${learned.length})`) : null,
        learned.length ? h('ul', { class: 'esl-words esl-list' }, ...learned.slice(0, 120).map(row)) : null,
      ], {
        actions: [
          practise.length ? h('button', { class: 'btn primary', type: 'button', onclick: () => (sheet.close(true), this.openDrill()) }, 'Spelling practice') : null,
          ids.length ? h('button', { class: 'btn ghost', type: 'button', onclick: () => (sheet.close(true), void this.beginWordDive(ids)) }, 'Revision dive') : null,
        ].filter((b): b is HTMLButtonElement => !!b),
      });
    });
  }

  /** Spelling practice: hear a word (and read it in your language), then write it in English. */
  private openDrill() {
    const list = wordList('practise').slice(0, 10);
    if (!list.length) return;
    let i = 0;
    const body = h('div', { class: 'esl-drill' });
    const sheet = this.sheet('Spelling practice', [body], { onClose: () => window.speechSynthesis?.cancel?.() });
    const show = () => {
      const w = list[i];
      if (!w) {
        body.replaceChildren(h('p', { class: 'esl-drill-done' }, 'All done! Well practised.'), h('button', { class: 'btn primary', type: 'button', onclick: () => (sheet.close(true), this.openWords()) }, 'Back to my words'));
        return;
      }
      const tr = translateWord(w.en);
      const input = h('input', { class: 'answer', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Write the word in English', placeholder: 'Write it in English…' }) as HTMLInputElement;
      const fb = h('p', { class: 'feedback', 'aria-live': 'polite' });
      const next = h('button', { class: 'btn primary', type: 'button', hidden: true, onclick: () => ((i += 1), show()) }, i + 1 < list.length ? 'Next word' : 'Finish');
      const form = h('form', { class: 'answer-form', autocomplete: 'off' }, input, h('button', { class: 'btn primary', type: 'submit' }, 'Check'));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!input.value.trim() || input.disabled) return;
        const v = drillCheck(w.en, input.value);
        drillWord(w.key, v === 'right');
        fb.replaceChildren(
          v === 'right' ? 'Correct! ' : v === 'close' ? 'Very close. The spelling is ' : 'Not quite. The word is ',
          v === 'right' ? '' : h('span', { class: 'spelt' }, w.en),
          v === 'right' ? '' : '.',
        );
        if (v !== 'right') speak(w.en);
        input.disabled = true;
        next.hidden = false;
        next.focus();
      });
      body.replaceChildren(
        ...([
        h('p', { class: 'kicker' }, `Word ${i + 1} of ${list.length}`),
        h('p', { class: 'esl-drill-q' }, w.question),
        tr ? h('p', { class: 'esl-drill-tr', lang: eslHtmlLang() }, tr) : null,
        h('div', { class: 'esl-drill-hear' }, hearButton(w.en) ?? h('span', {}, `It has ${w.en.replace(/[^a-z]/gi, '').length} letters and begins with ${w.en[0].toUpperCase()}.`)),
        form,
        fb,
        next,
        ] as Array<HTMLElement | null>).filter((x): x is HTMLElement => !!x),
      );
      input.focus();
      speak(w.en);
    };
    show();
  }

  /** A revision dive: a practice dive over the questions whose words are still being practised. */
  private async beginWordDive(ids: string[]): Promise<void> {
    void this.sound.start();
    this.sound.click();
    const today = this.dailyRecord();
    await this.topics.ensure(ids);
    // Today's own unfinished dive is never given away.
    const ask = ids.filter((id) => this.bank.byId.has(id) && (today.finished || !today.promptIds.includes(this.topics.sameAs(id))));
    if (!ask.length) {
      this.toast('Those questions are not here right now. Try again later.');
      return;
    }
    this.diveTopics = null;
    this.rec = {
      day: this.today,
      date: localDateKey(new Date()),
      omen: 'still',
      promptIds: ask.slice(0, PROMPTS_PER_DAY),
      answers: [],
      sanity: SANITY.start,
      finished: false,
      active: null,
      practice: true,
    };
    await this.plunge();
  }
}

