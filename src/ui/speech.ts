// The browser's own voices, for the ESL help: hearing an English word said, and
// saying an answer aloud instead of typing it. Both are offered only where the
// browser has them (listening works in Chrome, Edge and Safari; Firefox has no
// listening). Nothing here is kept. Listening in Chrome sends the sound to the
// browser maker's speech service, as any site's voice typing does.

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canListen = (): boolean => !!recognitionCtor();
export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

/** English as the player's browser speaks it, or Australian English. */
function englishTag(): string {
  const tag = typeof navigator !== 'undefined' ? navigator.language : '';
  return /^en-/i.test(tag) ? tag : 'en-AU';
}

function englishVoice(): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis.getVoices();
    const want = englishTag().toLowerCase();
    return voices.find((v) => v.lang.toLowerCase() === want) ?? voices.find((v) => /^en[-_]/i.test(v.lang)) ?? null;
  } catch {
    return null;
  }
}

/** Say an English word or phrase, a little slowly. */
export function speak(text: string): void {
  if (!canSpeak() || !text.trim()) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = englishTag();
    const voice = englishVoice();
    if (voice) u.voice = voice;
    u.rate = 0.85;
    synth.speak(u);
  } catch {
    /* no voice today */
  }
}

export interface Listening {
  /** What was heard, best guess first. Empty when nothing was. */
  heard: Promise<string[]>;
  stop(): void;
}

/** Listen for one answer in English. */
export function listen(): Listening | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  let rec: Recognition;
  try {
    rec = new Ctor();
  } catch {
    return null;
  }
  rec.lang = englishTag();
  rec.interimResults = false;
  rec.maxAlternatives = 5;
  rec.continuous = false;
  let done: (v: string[]) => void = () => {};
  const heard = new Promise<string[]>((res) => (done = res));
  let got: string[] = [];
  rec.onresult = (e) => {
    const first = e.results[0];
    const out: string[] = [];
    for (let i = 0; first && i < first.length; i++) {
      const t = first[i]?.transcript?.trim();
      if (t && !out.includes(t)) out.push(t);
    }
    got = out;
  };
  rec.onerror = () => done(got);
  rec.onend = () => done(got);
  try {
    rec.start();
  } catch {
    done([]);
  }
  // Nobody speaks for ever: give up after eight seconds.
  const t = window.setTimeout(() => {
    try {
      rec.stop();
    } catch {
      /* already stopped */
    }
  }, 8000);
  void heard.then(() => clearTimeout(t));
  return {
    heard,
    stop: () => {
      try {
        rec.stop();
      } catch {
        done(got);
      }
    },
  };
}
