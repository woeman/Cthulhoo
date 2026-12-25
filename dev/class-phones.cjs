// The classroom on real browser screens: the teacher's laptop and seven phones
// of different sizes, with twenty-odd scripted students filling the class to
// thirty. It checks each phone's layout at every page of a lesson, what a
// student sees when the wifi goes as they answer, and what the phones show
// when the teacher's screen reloads.
//
//   VITE_RELAY_URL=http://127.0.0.1:8787 npx vite build && npx vite preview --port 4173 --host 127.0.0.1
//   cd worker && npx wrangler dev --port 8787 --ip 127.0.0.1
//   OUT=/tmp/phones node dev/class-phones.cjs
//
// Screenshots go to OUT; a summary prints at the end.

const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE ?? 'http://127.0.0.1:4173/';
const RELAY = (process.env.RELAY ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
const OUT = process.env.OUT ?? '/tmp/phones';
const FILL = Number(process.env.FILL ?? 23);
fs.mkdirSync(OUT, { recursive: true });

const PHONES = [
  { label: 'Galaxy Fold (folded) 280', name: 'Fold Kid', viewport: { width: 280, height: 653 } },
  { label: 'iPhone SE (1st) 320', name: '<b>bold</b>', viewport: { width: 320, height: 568 } },
  { label: 'Galaxy S8 360', name: 'Bartholomew Montgomery', device: 'Galaxy S8' },
  { label: 'iPhone SE 375', name: 'Sam', device: 'iPhone SE' },
  { label: 'iPhone 15 393', name: 'Sam', device: 'iPhone 15' },
  { label: 'Pixel 7 412', name: '🦑 Squid Kid', device: 'Pixel 7' },
  { label: 'iPad Mini 768', name: 'Zoë', device: 'iPad Mini' },
];

const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prompts = new Map();
for (const f of fs.readdirSync(path.join(__dirname, '../packs')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const pack = JSON.parse(fs.readFileSync(path.join(__dirname, '../packs', f), 'utf8'));
  for (const p of pack.prompts ?? []) prompts.set(flat(p.text), p);
}
const findings = [];
const find = (t) => {
  findings.push(t);
  console.log('  FINDING', t);
};

/** Layout problems on a page as it stands. */
async function layout(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const doc = document.documentElement;
    const wide = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (!r.width || cs.visibility === 'hidden' || cs.display === 'none' || cs.position === 'fixed') continue;
      if (r.right > vw + 1 && r.left < vw) {
        let p = el.parentElement;
        let clipped = false;
        while (p && p !== document.body) {
          const ps = getComputedStyle(p);
          if (/(hidden|clip|auto|scroll)/.test(ps.overflowX) && p.getBoundingClientRect().right <= vw + 1) {
            clipped = true;
            break;
          }
          p = p.parentElement;
        }
        if (!clipped) wide.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} → ${Math.round(r.right)}px`);
      }
    }
    const input = document.querySelector('input.answer:not([disabled])');
    const ir = input?.getBoundingClientRect();
    const small = [...document.querySelectorAll('button')]
      .filter((b) => b.offsetParent && b.getBoundingClientRect().height < 32 && b.getBoundingClientRect().width < 32)
      .map((b) => `${flat(b.innerText || b.getAttribute('aria-label')) || b.className} ${Math.round(b.getBoundingClientRect().width)}×${Math.round(b.getBoundingClientRect().height)}`);
    function flat(s) {
      return String(s ?? '').replace(/\s+/g, ' ').trim();
    }
    return {
      scrollX: doc.scrollWidth > vw + 1 ? doc.scrollWidth - vw : 0,
      wide: [...new Set(wide)].slice(0, 6),
      input: ir ? { top: Math.round(ir.top), bottom: Math.round(ir.bottom), inView: ir.top >= 0 && ir.bottom <= vh } : null,
      small: small.slice(0, 5),
      pageHeight: doc.scrollHeight,
      vh,
    };
  });
}

async function check(stage, phones) {
  for (const ph of phones) {
    const l = await layout(ph.page);
    ph.layouts.push({ stage, ...l });
    if (l.scrollX) find(`${ph.label}, ${stage}: the page scrolls sideways by ${l.scrollX}px (${l.wide.join('; ')})`);
    else if (l.wide.length) find(`${ph.label}, ${stage}: something pokes past the right edge (${l.wide.join('; ')})`);
    if (l.input && !l.input.inView) find(`${ph.label}, ${stage}: the answer box is off the screen (top ${l.input.top}px on a ${l.vh}px screen)`);
    await ph.page.screenshot({ path: path.join(OUT, `${stage}-${ph.slug}.png`) });
  }
}

/** A scripted student on a bare socket. */
function bot(sign, i) {
  const ws = new WebSocket(`${RELAY.replace(/^http/, 'ws')}/class/${sign}/socket`);
  const b = { ws, view: null, said: 0 };
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', id: `phones-bot-${i}`, name: `Bot ${i + 1}` }));
  ws.onmessage = async (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.t !== 'view') return;
    const was = b.view;
    b.view = m.view;
    if (m.view.phase === 'asking' && (!was || was.n !== m.view.n || was.phase !== 'asking')) {
      const p = prompts.get(flat(m.view.prompt?.text));
      if (!p) return;
      await sleep(Math.max(0, m.view.litAt - m.view.now) + 2000 + Math.random() * 6000);
      const a = p.answers[Math.floor(Math.random() * p.answers.length)].answer;
      if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'say', text: a }));
      b.said++;
    }
  };
  return b;
}

(async () => {
  const browser = await chromium.launch({ args: ['--disable-3d-apis'] });
  const errs = [];
  // ---- the teacher's laptop
  const hc = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const host = await hc.newPage();
  host.on('pageerror', (e) => errs.push(`host: ${e.message}`));
  await host.goto(BASE + '?fresh');
  await host.waitForSelector('.title-screen');
  await host.locator('.mode-btn', { hasText: 'Convocation' }).click();
  await host.getByRole('button', { name: /Hold a class/ }).click();
  await host.waitForFunction(() => /[A-Z]+-\d{3}/.test(document.body.innerText), null, { timeout: 15000 });
  const sign = (await host.locator('body').innerText()).match(/[A-Z]+-\d{3}/)[0];
  console.log('sign', sign);
  const fin = host.locator('.cv-topics label').filter({ hasText: /Finance/i });
  if (await fin.count()) await fin.last().click();

  // ---- the phones
  const phones = [];
  for (const spec of PHONES) {
    const opts = spec.device ? { ...devices[spec.device] } : { viewport: spec.viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const ph = { ...spec, slug: spec.label.replace(/[^a-z0-9]+/gi, '-').toLowerCase(), ctx, page, layouts: [] };
    page.on('pageerror', (e) => errs.push(`${spec.label}: ${e.message}`));
    await page.goto(`${BASE}?class=${sign}`);
    const name = page.locator('input.sc-input:not([type=checkbox])').first();
    await name.waitFor({ timeout: 15000 });
    phones.push(ph);
  }
  await check('1-join-form', phones);
  for (const ph of phones) {
    const name = ph.page.locator('input.sc-input:not([type=checkbox])').first();
    await name.fill(ph.name);
    await ph.page.getByRole('button', { name: 'Sit down' }).click();
  }
  const bots = Array.from({ length: FILL }, (_, i) => bot(sign, i));
  await sleep(4000);
  await check('2-seated', phones);
  const hostText = await host.locator('body').innerText();
  if (!hostText.includes('<b>bold</b>')) find('the big screen does not show the name “<b>bold</b>” as typed (check it is not being read as HTML)');
  const seatedN = (hostText.match(/(\d+) (?:divers|seated|in the hall)/i) ?? [])[1];
  console.log('host says seated:', seatedN ?? '(no count found)', '·', flat(hostText).slice(0, 300));
  await host.screenshot({ path: path.join(OUT, '2-host-lobby.png') });

  // ---- question 1
  await host.locator('.cv-begin').click();
  await Promise.all(phones.map((ph) => ph.page.waitForSelector('input.answer:not([disabled])', { timeout: 30000 })));
  await sleep(800);
  await check('3-asking', phones);
  await host.screenshot({ path: path.join(OUT, '3-host-asking.png') });
  const qText = flat(await phones[3].page.locator('h2').first().innerText());
  const prompt = prompts.get(qText);
  console.log('question 1:', qText, prompt ? `(${prompt.answers.length} answers)` : '(not found in packs)');
  const answers = prompt ? [...prompt.answers].sort((a, b) => a.tier - b.tier).map((a) => a.answer) : ['x'];

  // The on-screen keyboard takes about half an iPhone SE: the answer box must stay in sight.
  const kb = phones[3];
  await kb.page.locator('input.answer').focus();
  await kb.page.setViewportSize({ width: 375, height: 667 - 260 });
  await sleep(500);
  const kl = await layout(kb.page);
  await kb.page.screenshot({ path: path.join(OUT, '3b-keyboard-up-iphone-se.png') });
  if (kl.input && !kl.input.inView) find(`with the keyboard up on an iPhone SE, the answer box sits off the screen (top ${kl.input.top}px of ${kl.vh}px)`);
  await kb.page.setViewportSize({ width: 375, height: 667 });

  // The wifi goes on one phone just as the student answers.
  const lost = phones[4];
  await lost.ctx.setOffline(true);
  await sleep(300);
  await lost.page.fill('input.answer', answers[1]);
  await lost.page.press('input.answer', 'Enter');
  await sleep(6500);
  const lostSays = flat(await lost.page.locator('body').innerText());
  await lost.page.screenshot({ path: path.join(OUT, '4-wifi-gone-after-answer.png') });
  const lostSealed = await lost.page.locator('input.answer:not([disabled])').count();
  console.log('wifi gone, 6.5 s after Enter:', lostSays.slice(0, 400));
  await lost.ctx.setOffline(false);

  // Everyone else answers, each with a small slip.
  const slips = [(s) => s.toLowerCase(), (s) => `${s}.`, (s) => s.slice(0, -1), (s) => `the ${s}`, (s) => s.toUpperCase(), (s) => s, (s) => ` ${s} `];
  for (let i = 0; i < phones.length; i++) {
    const ph = phones[i];
    if (ph === lost) continue;
    const a = answers[(i * 7) % answers.length];
    await ph.page.fill('input.answer', slips[i % slips.length](a));
    await ph.page.press('input.answer', 'Enter');
  }
  await sleep(1500);
  await check('5-answered', phones);
  // Back on the wifi: does the lost phone's answer get through?
  await sleep(4000);
  const lostAfter = flat(await lost.page.locator('body').innerText());
  await lost.page.screenshot({ path: path.join(OUT, '5b-wifi-back.png') });
  const stillOpen = await lost.page.locator('input.answer:not([disabled])').count();
  console.log('wifi back after 4 s:', lostAfter.slice(0, 400), '· answer box open:', !!stillOpen);
  if (stillOpen) {
    find('a student who answered while the wifi was down is left with the answer box open and no word that the answer never arrived (they must notice and press Enter again)');
    await lost.page.press('input.answer', 'Enter');
    await sleep(1500);
  }
  void lostSealed;

  // ---- the reveal
  await Promise.all(phones.map((ph) => ph.page.waitForFunction(() => !document.querySelector('input.answer:not([disabled])') && /m\b|metres|fathom/i.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {})));
  await host.waitForSelector('.cv-next, .cv-end-btn', { timeout: 60000 });
  await sleep(2500);
  await check('6-reveal', phones);
  await host.screenshot({ path: path.join(OUT, '6-host-reveal.png') });
  for (const ph of phones) await ph.page.screenshot({ path: path.join(OUT, `6-reveal-full-${ph.slug}.png`), fullPage: true });

  // ---- the teacher's laptop reloads during question 2
  await host.locator('.cv-next').click();
  await Promise.all(phones.map((ph) => ph.page.waitForSelector('input.answer:not([disabled])', { timeout: 30000 })));
  await host.reload();
  await sleep(1200);
  const during = flat(await phones[3].page.locator('body').innerText());
  await phones[3].page.screenshot({ path: path.join(OUT, '7-host-reloading.png') });
  await host.waitForSelector('.cv-reveal-now, .cv-next, .cv-end-btn', { timeout: 30000 }).catch(() => find('after a reload the teacher’s laptop did not come back to the class'));
  await sleep(1500);
  const after = flat(await phones[3].page.locator('body').innerText());
  await host.screenshot({ path: path.join(OUT, '7-host-after-reload.png') });
  console.log('phone while the big screen reloads:', during.slice(0, 250));
  console.log('phone after it is back:', after.slice(0, 250));

  // A phone locked for 40 s, then unlocked (the browser drops its socket while hidden).
  const locked = phones[5];
  await locked.ctx.setOffline(true);
  await locked.page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await sleep(2000);
  // Everyone answers question 2 so it closes.
  const q2 = prompts.get(flat(await phones[3].page.locator('h2').first().innerText()));
  const a2 = q2 ? q2.answers.map((a) => a.answer) : ['x'];
  for (let i = 0; i < phones.length; i++) {
    if (phones[i] === locked) continue;
    await phones[i].page.fill('input.answer', a2[(i * 5) % a2.length]).catch(() => {});
    await phones[i].page.press('input.answer', 'Enter').catch(() => {});
  }
  await host.locator('.cv-reveal-now').click().catch(() => {});
  await host.waitForSelector('.cv-next, .cv-end-btn', { timeout: 60000 });
  await locked.ctx.setOffline(false);
  await locked.page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await sleep(3000);
  await locked.page.screenshot({ path: path.join(OUT, '8-unlocked-after-reveal.png') });
  console.log('phone unlocked after the reveal:', flat(await locked.page.locator('body').innerText()).slice(0, 250));

  // ---- the end
  await host.locator('.cv-end-btn').click();
  await sleep(500);
  const sure = host.getByRole('button', { name: /^(End|Yes)/ }).first();
  if (await sure.count()) await sure.click().catch(() => {});
  await sleep(3000);
  await check('9-ended', phones);
  await host.screenshot({ path: path.join(OUT, '9-host-ended.png') });

  console.log('\nphones');
  for (const ph of phones) console.log(` ${ph.label}: ${ph.layouts.map((l) => `${l.stage}${l.scrollX ? ' SIDEWAYS' : ''}${l.wide.length ? ' WIDE' : ''}${l.input && !l.input.inView ? ' INPUT-OFF' : ''}${l.small.length ? ` small:${l.small.join('/')}` : ''}`).join(' | ')}`);
  console.log(`bots answered ${bots.reduce((n, b) => n + b.said, 0)} times`);
  console.log('page errors', errs);
  console.log(`\n${findings.length} findings`);
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ sign, findings, errs, phones: phones.map((p) => ({ label: p.label, layouts: p.layouts })) }, null, 1));
  for (const b of bots) b.ws.close();
  await browser.close();
})().catch((e) => {
  console.log('FATAL', e.stack?.slice(0, 800));
  process.exit(1);
});
