/**
 * GlowCursor full verification:
 *  1. Trail terrender saat pointer bergerak (clip byte-compare)
 *  2. Fade out saat idle >700ms (kembali identik dengan baseline)
 *  3. Hidden saat body.exporting (Req #20)
 *  4. Layer tidak berada di dalam node dashboard (tidak ikut capture toPng)
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLIP = { x: 1150, y: 650, width: 120, height: 130 };
let passed = 0, failed = 0;
const check = (name, cond, detail) => {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`); }
};
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const jsErrors = [];
  page.on('pageerror', e => { if (!/WebSocket closed/i.test(e.message)) jsErrors.push(e.message); });
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(1200);

  const a = await page.screenshot({ clip: CLIP });
  await page.mouse.move(1200, 700, { steps: 12 });
  await sleep(80);
  const b = await page.screenshot({ clip: CLIP });
  check('1. Trail terrender saat pointer masuk region', Buffer.compare(a, b) !== 0);

  // diamkan > idleTimeout 700 + fadeDuration 900 => harus kembali ke kondisi tanpa glow
  await sleep(2200);
  const c = await page.screenshot({ clip: CLIP });
  check('2. Fade out setelah idle (region kembali normal)', Buffer.compare(a, c) === 0, `A=${a.length} C=${c.length}`);

  // exporting harus menyembunyikan layer
  const hidden = await page.evaluate(() => {
    document.body.classList.add('exporting');
    const layer = document.querySelector('.glow-cursor-layer');
    const disp = getComputedStyle(layer).display;
    document.body.classList.remove('exporting');
    return disp;
  });
  check('3. Layer hidden saat body.exporting (Req #20 export bersih)', hidden === 'none', `display=${hidden}`);

  // layer di luar node dashboard => html2canvas/toPng tidak memasukkannya
  const outside = await page.evaluate(() => {
    const dash = document.getElementById('telin-visual-dashboard');
    const layer = document.querySelector('.glow-cursor-layer');
    return dash && layer ? !dash.contains(layer) : null;
  });
  check('4. GlowCursor layer di luar #telin-visual-dashboard', outside === true);

  // print media sudah di CSS (verified by rule) + cek tidak ada JS error
  check('5. Tidak ada JS error/console severe', jsErrors.length === 0, jsErrors.slice(0, 2).join(' | '));

  await page.screenshot({ path: 'tests/glow-full-evidence.png' });
  console.log(`\nGLOW FULL CHECK: ${passed} PASS, ${failed} FAIL`);
  await browser.close();
  process.exit(failed > 0 ? 1 : 0);
})().catch(e => { console.error('GLOW FULL ERROR:', e); process.exit(2); });
