// What a student's phone does when school wifi goes quiet without hanging up
// (the phone hops to another access point, or the network stalls): the socket
// still looks open, so nothing tells the game the line is gone.
//
// It needs a build whose relay is a little stall-able go-between on port 8788:
//   VITE_RELAY_URL=http://127.0.0.1:8788 npx vite build --outDir /tmp/dist-proxy
//   npx vite preview --outDir /tmp/dist-proxy --port 4174 --host 127.0.0.1
//   cd worker && npx wrangler dev --port 8787 --ip 127.0.0.1
//   OUT=/tmp/halfopen node dev/class-halfopen.cjs

const net = require('net');
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');

const OUT = process.env.OUT ?? '/tmp/halfopen';
fs.mkdirSync(OUT, { recursive: true });
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The go-between: passes bytes both ways until told to stall, then holds them (no FIN, no RST).
let stalled = false;
const pipes = new Set();
net
  .createServer((client) => {
    const relay = net.connect(8787, '127.0.0.1');
    const pipe = { client, relay };
    pipes.add(pipe);
    client.on('data', (d) => !stalled && relay.write(d));
    relay.on('data', (d) => !stalled && client.write(d));
    const end = () => {
      pipes.delete(pipe);
      client.destroy();
      relay.destroy();
    };
    client.on('close', end);
    relay.on('close', end);
    client.on('error', end);
    relay.on('error', end);
  })
  .listen(8788, '127.0.0.1');

const prompts = new Map();
for (const f of fs.readdirSync(path.join(__dirname, '../packs')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const p of JSON.parse(fs.readFileSync(path.join(__dirname, '../packs', f), 'utf8')).prompts ?? []) prompts.set(flat(p.text), p);
}

(async () => {
  const browser = await chromium.launch({ args: ['--disable-3d-apis'] });
  const host = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  await host.goto('http://127.0.0.1:4173/?fresh');
  await host.waitForSelector('.title-screen');
  await host.locator('.mode-btn', { hasText: 'Convocation' }).click();
  await host.getByRole('button', { name: /Hold a class/ }).click();
  await host.waitForFunction(() => /[A-Z]+-\d{3}/.test(document.body.innerText), null, { timeout: 15000 });
  const sign = (await host.locator('body').innerText()).match(/[A-Z]+-\d{3}/)[0];
  const fin = host.locator('.cv-topics label').filter({ hasText: /Finance/i });
  if (await fin.count()) await fin.last().click();
  // Pick a 60 s question so there is time to see what happens.
  const sixty = host.locator('fieldset label').filter({ hasText: /^\s*60/ });
  if (await sixty.count()) await sixty.first().click();

  const phone = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  const friend = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  for (const [p, name, base] of [
    [phone, 'Stalled', 'http://127.0.0.1:4174/'],
    [friend, 'Friend', 'http://127.0.0.1:4173/'],
  ]) {
    await p.goto(`${base}?class=${sign}`);
    const n = p.locator('input.sc-input:not([type=checkbox])').first();
    await n.waitFor();
    await n.fill(name);
    await p.getByRole('button', { name: 'Sit down' }).click();
  }
  await sleep(2500);
  await host.locator('.cv-begin').click();
  await phone.waitForSelector('input.answer:not([disabled])', { timeout: 30000 });
  await sleep(800);
  const p = prompts.get(flat(await phone.locator('h2').first().innerText()));
  const answers = p.answers.map((a) => a.answer);

  const log = [];
  const shot = async (tag) => {
    const text = flat(await phone.locator('body').innerText());
    const open = await phone.locator('input.answer:not([disabled])').count();
    const value = await phone.locator('input.answer').inputValue().catch(() => '');
    const peek = await fetch(`http://127.0.0.1:8787/class/${sign}`).then((r) => r.json()).catch(() => null);
    const friendText = flat(await friend.locator('body').innerText()).slice(0, 120);
    console.log(`   relay phase: ${peek?.phase} · friend sees: ${friendText}`);
    log.push({ tag, phase: peek?.phase, friend: friendText, open: !!open, value, text: text.slice(0, 260) });
    console.log(`[${tag}] box open: ${!!open} · box holds “${value}” · ${text.slice(0, 200)}`);
    await phone.screenshot({ path: path.join(OUT, `${tag}.png`) });
  };

  stalled = true;
  await phone.fill('input.answer', answers[0]);
  await phone.press('input.answer', 'Enter');
  await sleep(1500);
  await shot('a-stalled-1.5s');
  await sleep(5000);
  await shot('b-stalled-6.5s');
  await sleep(20000);
  await shot('c-stalled-26s');
  // The access point lets go for good: the connection is reset.
  for (const pp of pipes) {
    pp.client.destroy();
    pp.relay.destroy();
  }
  stalled = false;
  await sleep(4000);
  await shot('d-reset-then-back-4s');
  // The student presses Seal again, as the phone told them to.
  await phone.press('input.answer', 'Enter');
  await sleep(2000);
  await shot('e-sent-again');
  const sealed = !(await phone.locator('input.answer:not([disabled])').count());
  console.log(sealed ? 'PASS the answer went through on the second try' : 'FAIL the answer still did not go through');
  const hostText = flat(await host.locator('body').innerText());
  console.log('host:', hostText.slice(0, 300));
  fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 1));
  await browser.close();
  process.exit(0);
})().catch((e) => {
  console.log('FATAL', e.stack?.slice(0, 600));
  process.exit(1);
});
