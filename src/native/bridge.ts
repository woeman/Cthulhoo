// What the phone app can do that a web page cannot: the phone's own share
// sheet for links, cards and files, its vibration, and Android's back button.
import { App as NativeApp } from '@capacitor/app';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Haptics } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { REMINDER_DAYS, REMINDER_LINES, reminderTimes } from './reminder';

export interface NativeShare {
  title?: string;
  text?: string;
  url?: string;
  file?: { name: string; blob: Blob };
}

const base64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error ?? new Error('could not read the file'));
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.readAsDataURL(blob);
  });

/** Opens the phone's share sheet. A file is first written where the sheet can reach it. */
export async function share(what: NativeShare): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    let files: string[] | undefined;
    if (what.file) {
      const path = `share/${what.file.name.replace(/[^\w.\-]+/g, '-')}`;
      const out = await Filesystem.writeFile({ path, data: await base64(what.file.blob), directory: Directory.Cache, recursive: true });
      files = [out.uri];
    }
    await Share.share({ title: what.title, dialogTitle: what.title, text: what.text, url: what.url, files });
    return 'shared';
  } catch (e) {
    return /cancel/i.test(String((e as Error)?.message ?? e)) ? 'cancelled' : 'failed';
  }
}

/** A buzz, or a pattern of them: on, off, on, in milliseconds, as the web's navigator.vibrate takes it. */
export function buzz(pattern: number | number[]): void {
  const steps = typeof pattern === 'number' ? [pattern] : pattern;
  let at = 0;
  steps.forEach((ms, i) => {
    if (i % 2 === 0 && ms > 0) {
      const go = () => void Haptics.vibrate({ duration: ms }).catch(() => {});
      if (at === 0) go();
      else window.setTimeout(go, at);
    }
    at += ms;
  });
}

/**
 * Android's back button: `back` closes what is open and says whether it did.
 * With nothing to close the app steps aside, as the home button would, so a
 * dive under way is still there on return.
 */
export function onBack(back: () => boolean): void {
  void NativeApp.addListener('backButton', () => {
    if (!back()) void NativeApp.minimizeApp().catch(() => {});
  });
}

// ------------------------------------------------------------ the daily reminder

const REMINDER_IDS = Array.from({ length: REMINDER_DAYS }, (_, i) => ({ id: 7000 + i }));

/** Asks the phone's leave to show notifications. True when it is given (or already was). */
export async function askReminder(): Promise<boolean> {
  try {
    const now = await LocalNotifications.checkPermissions();
    if (now.display === 'granted') return true;
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}

/**
 * Lays the next week's reminders afresh, or with `hour` null clears them. Called whenever
 * the game is opened and when a dive ends, so a day already dived never rings.
 */
export async function planReminder(hour: number | null, doneToday: boolean): Promise<void> {
  try {
    await LocalNotifications.cancel({ notifications: REMINDER_IDS });
    if (hour === null) return;
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    const times = reminderTimes(new Date(), hour, doneToday);
    await LocalNotifications.schedule({
      notifications: times.map((at, i) => ({
        id: REMINDER_IDS[i].id,
        title: 'Cthulhoo',
        body: REMINDER_LINES[at.getDay() % REMINDER_LINES.length],
        schedule: { at, allowWhileIdle: true },
        smallIcon: 'ic_stat_cthulhoo',
        iconColor: '#58d3ea',
      })),
    });
  } catch {
    /* a reminder is a kindness, never a reason to stop the game */
  }
}
