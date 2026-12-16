import { h } from '../ui/dom';
import { ascentStore, loadFlag, saveFlag } from '../game/storage';
import type { Settings } from '../game/types';

export const ascentUnlocked = () => loadFlag('ascent');

export function ascentEntry(open: () => void): HTMLButtonElement | null {
  if (!ascentUnlocked()) return null;
  return h(
    'button',
    { type: 'button', class: 'btn primary ascent-entry', onclick: open },
    'Dare the ascent',
  );
}

let reef: Promise<string> | undefined;
function fetchReef(): Promise<string> {
  return (reef ??= fetch('undertow/reef.html').then(async (res) => {
    if (!res.ok) throw new Error('No reef');
    const text = await res.text();
    if (!text.includes('id="abyssCanvas"')) throw new Error('Missing reef');
    return text;
  }).catch((err: unknown) => {
    reef = undefined;
    throw err;
  }));
}

// Wait until within reach of the reef. A normal title visit or daily quiz
// should not download a 3D scene, its soundtrack or the guardian paintings.
export function approachReef() {
  if (ascentUnlocked() || reef) return;
  void fetchReef().catch(() => {});
  for (const name of ['three-r128.min.js', 'kelp.js', 'bellow.js', 'reef.js', 'grip.webp', 'tendrils.webp', 'silt.webp']) {
    void fetch('undertow/' + name).catch(() => {});
  }
}

interface AscentOptions {
  settings: Settings;
  reduced: boolean;
  fromDive: boolean;
  exit: (toTitle: boolean, firstWin: boolean) => void;
}

// The two renderers use different Three.js revisions. Isolate their globals
// and CSS. Neither frame navigates the app, so Back can resume a paused dive.
export function openAscent({ settings, reduced, fromDive, exit }: AscentOptions): () => void {
  let closed = false;
  let firstWin = false;
  let timer = 0;
  type ReefFrame = HTMLIFrameElement & { ascentHost?: { reefMix?: { close(): void } } };
  let frame: ReefFrame | undefined;
  function disposeFrame() {
    const previous = frame;
    frame = undefined;
    previous?.ascentHost?.reefMix?.close();
    previous?.remove();
  }
  const status = h('p', { role: 'status' }, 'Something stirs below.');
  const back = h('button', { class: 'btn', type: 'button', onclick: () => leave() }, fromDive ? 'Keep diving' : 'To the surface');
  const retry = h('button', { class: 'btn', type: 'button', hidden: true, onclick: () => mount() }, 'Try again');
  const wait = h('div', { class: 'ascent-wait' }, status, retry, back);
  const veil = h('section', { class: 'ascent-veil', 'aria-label': 'The ascent' }, wait);
  const leave = (toTitle = false) => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    disposeFrame();
    veil.remove();
    exit(toTitle || !fromDive || firstWin, firstWin);
  };
  function mount() {
    clearTimeout(timer);
    disposeFrame();
    retry.hidden = true;
    status.textContent = 'Something stirs below.';
    wait.hidden = false;
    const next = h('iframe', { title: 'Thalassopolis · The ascent', allow: 'autoplay', class: 'ascent-frame' });
    frame = next;
    const live = () => !closed && frame === next;
    const fail = () => {
      if (!live()) return;
      clearTimeout(timer);
      disposeFrame();
      status.textContent = 'The reef is out of reach. Check your connection and WebGL.';
      wait.hidden = retry.hidden = false;
      retry.focus({ preventScroll: true });
    };
    // Installed on this frame alone before either script can start. A discarded
    // attempt cannot report a win or replace the screen of its successor.
    Object.assign(next, {
      ascentHost: {
        reduced, fromDive, muted: settings.muted, volume: settings.volume, haptics: settings.haptics,
        store: ascentStore,
        fail,
        ready() {
          if (!live()) return;
          clearTimeout(timer);
          wait.hidden = true;
          next.classList.add('ready');
          next.focus({ preventScroll: true });
        },
        solved() {
          if (!live() || ascentUnlocked()) return;
          saveFlag('ascent');
          firstWin = true;
        },
        surface() { if (live()) leave(true); },
        leave() { if (live()) leave(); },
      },
    });
    timer = window.setTimeout(fail, 35000);
    void fetchReef().then((page) => {
      if (!live()) return;
      next.srcdoc = page;
      veil.prepend(next);
    }).catch(fail);
  }

  document.body.append(veil);
  mount();
  return () => leave();
}

