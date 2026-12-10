/**
 * UI-001 — QA Mobile 375px: deteksi overflow horizontal.
 * Jalankan: node tests/mobile-375-check.cjs  (server dev :3000)
 *
 * Metode: document.scrollingElement.scrollWidth vs innerWidth per state
 * (landing, dashboard ter-generate, modal WhatsApp terbuka) + daftar elemen
 * yang melebihi viewport (bukti, bukan tebakan).
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
if (!CHROME) { console.log('Chrome tidak ditemukan'); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

let passed = 0, failed = 0;
const check = (name, cond, detail) => {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`); }
};

/** Ukur overflow + kumpulkan elemen yang melebihi lebar viewport. */
async function measure(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const se = document.scrollingElement;
    const offenders = [];
    document.querySelectorAll('body *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 2 || r.left < -2)) {
        const cs = getComputedStyle(el);
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className && typeof el.className === 'string') ? el.className.slice(0, 70) : '',
          id: el.id || '',
          right: Math.round(r.right), left: Math.round(r.left), w: Math.round(r.width),
          scrollW: el.scrollWidth, clientW: el.clientWidth,
          overflowX: cs.overflowX, pos: cs.position
        });
      }
    });
    // fokus: elemen lebar terbesar (nested offenders terseleksi sendiri)
    offenders.sort((a, b) => b.right - a.right);
    return { vw, docScrollW: se.scrollWidth, bodyScrollW: document.body.scrollWidth, offenders: offenders.slice(0, 12) };
  });
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  // Tanpa isMobile — isMobile:true membuat Chrome menskalakan layout viewport
  // (375 → 426) dan MENYEMBUNYIKAN overflow yang nyata di mode desktop/standar.
  await page.setViewport({ width: 375, height: 812 });
  const jsErrors = [];
  page.on('pageerror', e => { if (!/WebSocket closed/i.test(e.message)) jsErrors.push(e.message); });
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(1200);

  const report = (label, m) => {
    const over = m.docScrollW > m.vw + 2;
    console.log(`\n=== ${label} (viewport ${m.vw}px) ===`);
    console.log(`  scrollWidth: ${m.docScrollW}px ${over ? '→ OVERFLOW ' + (m.docScrollW - m.vw) + 'px' : '→ OK'}`);
    if (m.offenders.length) {
      console.log('  Elemen paling kanan:');
      m.offenders.slice(0, 6).forEach(o =>
        console.log(`    <${o.tag}${o.id ? '#' + o.id : ''}> right=${o.right} w=${o.w} sw=${o.scrollW} cw=${o.clientW} ovx=${o.overflowX} :: ${o.cls.slice(0, 55)}`));
    }
    return !over;
  };

  console.log('=== UI-001: Mobile 375px ===');
  let m = await measure(page);
  check('Landing (textarea + header) tanpa overflow horizontal', report('STATE 1: Landing', m));

  // Load Sample + Generate
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => /LOAD SAMPLE/i.test(b.textContent || '')); if (b) b.click(); });
  await sleep(700);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => /GENERATE/i.test(b.textContent || '')); if (b) b.click(); });
  await page.waitForFunction(() => !document.querySelector('[data-testid="semantic-pipeline"]'), { timeout: 15000 }).catch(() => {});
  await sleep(700);
  m = await measure(page);
  check('Dashboard ter-generate tanpa overflow horizontal', report('STATE 2: Dashboard ter-generate', m));

  // Modal WhatsApp terbuka (modal 375px rentan overflow)
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => /Export WhatsApp/i.test((b.textContent || '').trim())); if (b) b.click(); });
  await sleep(800);
  m = await measure(page);
  check('Modal WhatsApp terbuka tanpa overflow horizontal', report('STATE 3: Modal WhatsApp', m));
  const modalVisible = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Pilih Bagian Export/i.test(b.textContent || '') || /Smart Segmented/i.test(b.textContent || ''));
    return !!btn;
  });
  check('Konten modal dapat dijangkau di 375px (checkbox/tab tampil)', modalVisible);
  // tutup modal
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Tutup'); if (b) b.click(); });
  await sleep(400);

  // Modal settings (threshold table juga rentan)
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => /PENGATURAN DASHBOARD/i.test(b.textContent || '')); if (b) b.click(); });
  await sleep(500);
  m = await measure(page);
  check('Panel Pengaturan terbuka tanpa overflow horizontal', report('STATE 4: Panel Pengaturan', m));

  check('Tidak ada JS error console (mobile)', jsErrors.length === 0, jsErrors.slice(0, 3).join(' | '));

  await page.screenshot({ path: 'tests/qa-mobile-375.png', fullPage: true });
  // screenshot juga state dashboard: tutup panel settings dulu
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => /PENGATURAN DASHBOARD/i.test(b.textContent || '')); if (b) b.click(); });
  await sleep(300);
  await page.screenshot({ path: 'tests/qa-mobile-375-dashboard.png', fullPage: false });

  console.log(`\n===========================================`);
  console.log(`UI-001 HASIL: ${passed} PASS, ${failed} FAIL`);
  console.log(`===========================================`);
  await browser.close();
  process.exit(failed > 0 ? 1 : 0);
})().catch(e => { console.error('UI-001 ERROR:', e); process.exit(2); });
