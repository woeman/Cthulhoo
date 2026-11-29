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

// The phone app: styles may tell it apart, and Android's back button closes the sheet on top.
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
      if (!document.querySelector('.sheet, [role="dialog"]')) return false;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return true;
    }),
  );
}
