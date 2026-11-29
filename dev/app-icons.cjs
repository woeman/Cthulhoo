// Draws the phone app's icon and splash sources into assets/ from the art kit's icon.
// Run: node dev/app-icons.cjs && npx @capacitor/assets generate --ios --android && python3 dev/app-icons-shrink.py
// (needs Playwright, as dev/live-check.cjs does). The results are committed; run again only when the icon changes.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const uri = (f) => `data:image/svg+xml;base64,${fs.readFileSync(path.join(root, f)).toString('base64')}`;
const full = uri('public/icons/app-icon.svg');
const safe = uri('art/logo/app-icon-maskable.svg');
const SEA = 'radial-gradient(circle at 50% 38%, #0d2a3a 0, #061420 55%, #020509 100%)';
// The art fades into the water around it, so no edge shows where the picture ends.
const faded = (src, size, from, to) =>
  `<img src="${src}" style="position:absolute;left:50%;top:50%;width:${size}px;height:${size}px;transform:translate(-50%,-50%);` +
  `-webkit-mask-image:radial-gradient(circle, #000 ${from}%, transparent ${to}%);mask-image:radial-gradient(circle, #000 ${from}%, transparent ${to}%)">`;

const SHOTS = [
  // iOS and the stores: the whole picture, square, no transparency.
  { file: 'icon-only.png', size: 1024, bg: '#020509', html: `<img src="${full}" style="width:1024px;height:1024px">` },
  // Android's two layers. The generated icon insets both by a sixth, so the whole picture is seen and the phone only rounds it.
  { file: 'icon-foreground.png', size: 1024, bg: 'transparent', html: faded(safe, 1024, 60, 71) },
  { file: 'icon-background.png', size: 1024, bg: SEA, html: '' },
  { file: 'splash.png', size: 2732, bg: SEA, html: faded(safe, 1100, 40, 70) },
  { file: 'splash-dark.png', size: 2732, bg: SEA, html: faded(safe, 1100, 40, 70) },
];

(async () => {
  const browser = await chromium.launch();
  for (const s of SHOTS) {
    const page = await browser.newPage({ viewport: { width: s.size, height: s.size }, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0;width:${s.size}px;height:${s.size}px;position:relative;overflow:hidden;background:${s.bg}">${s.html}</body>`);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: path.join(root, 'assets', s.file), omitBackground: s.bg === 'transparent' });
    await page.close();
  }
  await browser.close();
})();
