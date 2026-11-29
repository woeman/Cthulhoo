// Plays the Android app once on an emulator, the way someone who installed it would:
// it opens, shows the title, plays a whole daily dive, opens the phone's own share
// sheet, and the back button closes what is open. Run by .github/workflows/phone-app.yml
// against the test build (a debug build lets a test reach inside the app).
// usage: node dev/app-check.cjs <outDir>
const { _android: android } = require('playwright');
const fs = require('fs');
const path = require('path');

const PKG = 'io.github.woeman.cthulhoo';
const OUT = process.argv[2] || 'app-check';
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s`, ...a);
const lines = [];
let failed = false;
const pass = (text) => { lines.push(`- ✅ ${text}`); log('PASS', text); };
const fail = (text) => { lines.push(`- ❌ ${text}`); log('FAIL', text); failed = true; };
const info = (text) => { lines.push(`- ${text}`); log('NOTE', text); };
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const until = (promise) => promise.then(() => true, () => false);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The emulator draws with a software GPU (swiftshader), so the game's moving background can
// starve the frames Playwright counts to decide a button has stopped moving. Tap normally;
// if the button is there and enabled but never "stable", press it the way a finger's tap
// reaches the page (a click event on the button itself).
let slowTaps = 0;
const tap = async (locator, timeout = 30000) => {
  await locator.waitFor({ state: 'visible', timeout });
  try {
    await locator.click({ timeout: 15000 });
  } catch (e) {
    if (!(await locator.isEnabled().catch(() => false))) throw e;
    slowTaps++;
    await locator.evaluate((el) => el.click());
  }
};

// Every question the app could ask, by its text, with its true answers.
const root = path.join(__dirname, '..');
const byText = new Map();
for (const f of [...fs.readdirSync(path.join(root, 'data')).filter((f) => f.endsWith('.json')).map((f) => path.join(root, 'data', f)), path.join(root, 'src/content/placeholder-bank.json')]) {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const p of Array.isArray(j.prompts) ? j.prompts : []) if (!byText.has(flat(p.text))) byText.set(flat(p.text), p);
}
const answersFor = (text) => {
  const p = byText.get(flat(text));
  return p ? [...p.answers].sort((a, b) => a.tier - b.tier).map((a) => a.answer) : [];
};

(async () => {
  const [device] = await android.devices();
  if (!device) throw new Error('no Android device is connected');
  const sh = async (cmd) => (await device.shell(cmd)).toString();
  const shot = (name) => device.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {});
  const focus = async () => flat((await sh('dumpsys window')).match(/mCurrentFocus=.*/)?.[0] ?? '');
  // A freshly booted emulator sometimes puts an "Application Not Responding" box for its
  // own launcher in front, which then swallows the back key. Hide such boxes, and before
  // any key press make sure the app itself is in front.
  await sh('settings put global hide_error_dialogs 1').catch(() => {});
  const toFront = async () => {
    for (let i = 0; i < 10; i++) {
      if ((await focus()).includes(PKG)) return true;
      await sh('am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS').catch(() => {});
      await sh('input keyevent KEYCODE_ENTER').catch(() => {}); // presses "Wait" on a not-responding box
      await sh(`am start -n ${PKG}/.MainActivity`).catch(() => {});
      await sleep(1500);
    }
    return (await focus()).includes(PKG);
  };
  info(`Android ${flat(await sh('getprop ro.build.version.release'))} (${device.model()}), WebView ${flat((await sh('dumpsys webviewupdate')).match(/Current WebView package[^\n]*/)?.[0] ?? 'unknown')}`);

  await sh(`am start -n ${PKG}/.MainActivity`);
  const webview = await device.webView({ pkg: PKG }, { timeout: 120000 });
  let page = await webview.page();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // ---- it opens
  if (await until(page.getByRole('button', { name: /Begin the descent/ }).first().waitFor({ timeout: 60000 }))) pass('The app opens on the title.');
  else fail('The app did not reach the title.');
  await sleep(2500);
  await shot('01-title');
  const facts = await page.evaluate(async () => ({
    href: location.href,
    native: document.documentElement.dataset.native ?? '',
    workers: 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0,
    top: getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-top') || '(none)',
  }));
  info(`The page is ${facts.href}; safe area at the top: ${facts.top}.`);
  if (facts.native === 'android') pass('The game knows it is inside the Android app.');
  else fail(`The game does not know it is inside the app (native="${facts.native}").`);
  if (facts.workers === 0) pass('No service worker: the game is read from the files inside the app.');
  else fail('A service worker was registered inside the app.');

  // ---- the back button closes a sheet, and the app stays in front. Tried at the first question of a
  // throwaway dive, where the bar with Settings shows. A question gives 25 seconds of air and these
  // steps take longer than that on the emulator, so the dive that is played comes afterwards, afresh.
  const backButton = async () => {
    await tap(page.getByRole('button', { name: 'Settings', exact: true }));
    await page.waitForSelector('.sheet', { timeout: 10000 });
    await shot('02-settings');
    const buzzes = await page.locator('.sheet label.setting', { hasText: 'Vibration' }).count();
    if (buzzes) pass('Settings offers vibration.');
    else fail('Settings does not offer vibration.');
    if (await page.locator('.sheet label.setting', { hasText: 'Daily reminder' }).count()) pass('Settings offers the daily reminder, off until asked for.');
    else fail('Settings does not offer the daily reminder.');
    let closed = false;
    for (let attempt = 0; attempt < 2 && !closed; attempt++) {
      if (!(await toFront())) info(`Something else is in front of the app: ${await focus()}.`);
      await sh('input keyevent KEYCODE_BACK');
      closed = await until(page.waitForSelector('.sheet', { state: 'detached', timeout: 8000 }));
    }
    if (closed && (await focus()).includes(PKG)) pass('The back button closes the sheet on top and the app stays open.');
    else fail(`The back button did not close the sheet (in front: ${await focus()}).`);
    // Back again, in the dive: the game asks before the dive is left, and leaving returns to the title.
    if (closed && (await page.locator('.prompt-screen, .reveal-screen').count())) {
      await toFront();
      await sh('input keyevent KEYCODE_BACK');
      const ask = page.locator('.sheet', { hasText: 'Leave the dive?' });
      if (await until(ask.waitFor({ timeout: 10000 }))) {
        await shot('02b-leave-the-dive');
        await tap(ask.getByRole('button', { name: 'Return to the surface' }));
        // the title offers the dive again: "Resume your dive" once a question has been asked
        if (await until(page.getByRole('button', { name: /Begin the descent|Resume your dive/ }).first().waitFor({ timeout: 45000 })))
          pass('Back during a dive asks before leaving it, and leaving returns to the title.');
        else {
          await shot('02c-after-leaving');
          const where = await page.evaluate(() => ({
            screens: [...document.querySelectorAll('.screen')].map((e) => e.className).join(' | '),
            sheet: (document.querySelector('.sheet')?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 120),
            buttons: [...document.querySelectorAll('button')].map((b) => b.textContent?.trim()).filter(Boolean).slice(0, 12).join(' / '),
            history: history.length,
            state: JSON.stringify(history.state),
          })).catch((err) => ({ error: String(err) }));
          fail(`"Return to the surface" did not return to the title: ${JSON.stringify(where)}`);
        }
      } else fail(`Back during a dive did not ask before leaving it (in front: ${await focus()}).`);
    }
  };
  const origin = new URL(facts.href).origin;
  const beginDive = async () => {
    // The emulator has no graphics card: drawing the moving deep in software at full size takes
    // seconds a frame once the keyboard opens, which starves the page (and this check) of time.
    // ?scale=0.25 draws it at a quarter of the size, which a software GPU keeps up with. A real
    // phone draws it with its own GPU and picks its own size. ?fresh: unsaved and uncounted.
    await page.goto(`${origin}/?fresh&scale=0.25`);
    await tap(page.getByRole('button', { name: /Begin the descent/ }).first(), 60000);
    const howTo = page.locator('.sheet').getByRole('button', { name: /Begin the descent/ });
    if (await until(howTo.waitFor({ timeout: 5000 }))) await tap(howTo);
    await page.waitForSelector('.prompt-screen .question', { timeout: 45000 });
  };
  try {
    await beginDive();
    await shot('03-question');
    await backButton();
  } catch (e) {
    await shot('02-back-failed');
    fail(`Trying Settings and the back button stopped: ${e.message}`);
  }

  // ---- a whole dive, unsaved and uncounted (?fresh), so the census never hears of it.
  const said = [];
  try {
    await beginDive();
    for (let q = 0; q < 7; q++) {
      await page.waitForSelector('.prompt-screen .question', { timeout: 45000 });
      await page.waitForSelector('input.answer:not([disabled])', { timeout: 20000 });
      await sleep(1500);
      const text = await page.locator('.prompt-screen .question').innerText();
      const list = answersFor(text);
      if (!list.length) throw new Error(`no answers known for the question "${flat(text)}"`);
      const word = list[(q * 3) % list.length];
      await page.fill('input.answer', word);
      await page.press('input.answer', 'Enter');
      await page.waitForSelector('.reveal-screen', { timeout: 30000 });
      said.push(`${word} (${flat(await page.textContent('#reveal-title'))})`);
      if (q === 0) {
        await sleep(1500);
        await shot('04-reveal');
      }
      await tap(page.locator('.reveal-screen .btn.primary'));
    }
    await page.waitForSelector('.results-screen', { timeout: 45000 });
    await sleep(3500);
    await shot('05-results');
    pass(`A whole daily dive plays: ${said.join(', ')}. Total ${flat(await page.locator('#total').textContent().catch(() => ''))}.`);
  } catch (e) {
    await shot('05-dive-failed');
    const where = await page.evaluate(() => ({
      screens: [...document.querySelectorAll('.screen')].map((e) => e.className).join(' | '),
      sheet: document.querySelector('.sheet')?.textContent?.slice(0, 120) ?? '',
      input: (() => { const i = document.querySelector('input.answer'); return i ? `value="${i.value}" disabled=${i.disabled}` : 'none'; })(),
      text: (document.querySelector('.screen:last-of-type')?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 200),
    })).catch((err) => ({ error: String(err) }));
    info(`Where the dive stood: ${JSON.stringify(where)}`);
    fail(`The dive stopped after ${said.length} answers: ${e.message}`);
  }
  if (page.isClosed()) fail('The game\'s page closed during the dive (the app or its WebView stopped).');
  const from = await page.evaluate(() => {
    const names = performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/bank/'));
    return { site: names.filter((n) => !n.startsWith(location.origin)).length, own: names.filter((n) => n.startsWith(location.origin)).length };
  }).catch(() => ({ site: '?', own: '?' }));
  info(`Answer lists asked of the website: ${from.site}; read from the app's own copy: ${from.own}.`);

  // ---- the phone's own share sheet
  if (!page.isClosed() && (await page.locator('.results-screen').count().catch(() => 0))) {
    await toFront();
    await tap(page.locator('.results-screen button', { hasText: /^Share$/ }).first());
    let front = '';
    for (let i = 0; i < 20 && !/Chooser|Resolver|Sharesheet|intentresolver/i.test(front); i++) {
      await sleep(500);
      front = await focus();
    }
    await shot('06-share-sheet');
    if (/Chooser|Resolver|Sharesheet|intentresolver/i.test(front)) pass('Share opens the phone\'s own share sheet.');
    else fail(`Share did not open the phone's share sheet (in front: ${front}).`);
    await sh('input keyevent KEYCODE_BACK');
    await sleep(1000);
  }

  if (slowTaps) info(`The emulator drew too slowly for ${slowTaps} ordinary tap(s); those buttons were pressed directly.`);
  if (errors.length) fail(`Errors on the page: ${[...new Set(errors)].slice(0, 5).join(' | ')}`);
  else pass('No errors on the page.');

  const summary = `## The Android app, played once on an emulator\n\n${lines.join('\n')}\n`;
  fs.writeFileSync(`${OUT}/summary.md`, summary);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  await device.close().catch(() => {});
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
