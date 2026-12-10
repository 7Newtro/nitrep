/**
 * GlowCursor regression check — efek terlihat di browser?
 * Metode: screenshot CLIP region kosong yang sama, byte-compare:
 *   A = sebelum mouse menyentuh region (glow pasti tidak ada)
 *   B = 100ms setelah mouse bagas ke region (sebelum idle fade 700ms)
 * Beda byte → trail terender. Identik → BUG.
 * Jalankan: node tests/glow-cursor-check.cjs (server :3000)
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLIP = { x: 1150, y: 650, width: 120, height: 130 }; // area kosong kanan-bawah empty state

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(1200);

  // A: region kosong, mouse belum pernah di sana
  const a = await page.screenshot({ clip: CLIP });
  // B: gerakkan mouse masuk region, screenshot cepat sebelum fade
  await page.mouse.move(1200, 700, { steps: 12 });
  await sleep(100);
  const b = await page.screenshot({ clip: CLIP });
  const identical = Buffer.compare(a, b) === 0;

  console.log(`Clip region ${CLIP.width}x${CLIP.height}: A=${a.length}B B=${b.length}B`);
  console.log(identical ? '❌ IDENTIK — glow TIDAK terender' : '✅ BERBEDA — glow trail terender');
  fs.writeFileSync('tests/glow-a.png', a);
  fs.writeFileSync('tests/glow-b.png', b);
  await browser.close();
  process.exit(identical ? 1 : 0);
})().catch(e => { console.error('GLOW CHECK ERROR:', e); process.exit(2); });
