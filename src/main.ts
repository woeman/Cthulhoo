import '../art/tokens/tokens.css';
import '../art/css/fonts.css';
import '../art/css/components.css';
import './styles/app.css';
import { App } from './app';
import { installArt } from './ui/art';
import { setEphemeral } from './game/storage';
import { ARTIFACT } from './env';
import { NATIVE, PLATFORM, bridge } from './native';

// ?fresh plays without reading or writing saved progress (previews, demos).
const params = new URLSearchParams(location.search);
if (params.has('fresh')) setEphemeral(true);

const root = document.getElementById('app');
installArt();
if (root) new App(root).start();

// Offline play once installed. Only on https, so local dev never caches stale builds.
// Inside the phone app the files are already on the device.
if (!ARTIFACT && !NATIVE && 'serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:' && !params.has('fresh')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline play is a bonus; the game works without it */
    });
  });
}

// The phone app: styles may tell it apart, and Android's back button steps back inside the game.
if (NATIVE) {
  document.documentElement.dataset.native = PLATFORM;
  // A line for the checks that open the app on a simulator and can only read its console.
  const up = window.setInterval(() => {
    if (!root?.querySelector('button')) return;
    window.clearInterval(up);
    console.info(`cthulhoo app: title up (${PLATFORM})`);
  }, 500);
  void bridge().then((b) =>
    b.onBack(() => {
      // Away from the title the game keeps a page of history for Back (src/app.ts, bindBack):
      // spending it does what the browser's Back does there, sheet first, then the screen,
      // and a dive or a class asks before it is left.
      let guarded = false;
      try {
        guarded = !!(history.state as { cthGuard?: boolean } | null)?.cthGuard;
      } catch {
        /* no history to read */
      }
      if (guarded) {
        history.back();
        return true;
      }
      if (!document.querySelector('.sheet, [role="dialog"]')) return false;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return true;
    }),
  );
}
