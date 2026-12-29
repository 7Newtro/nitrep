const puppeteer = require('puppeteer-core');
const fs = require('fs');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p));
if (!CHROME) { console.log('Chrome tidak ditemukan — batal.'); process.exit(1); }
console.log('Chrome:', CHROME);
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 30000 });
  await new Promise(r => setTimeout(r, 1500));

  const check = async (name, fn) => {
    try { const ok = await fn(); console.log((ok ? '  OK  ' : '  FAIL') + ' ' + name); }
    catch (e) { console.log('  FAIL ' + name + ' — ' + e.message); }
  };
  await check('App render (judul ada)', async () => (await page.$$('textarea')).length > 0);
  await check('Kolom raw report (textarea)', async () => (await page.$$('textarea')).length >= 1);
  await check('Tombol Generate ada', async () => (await page.evaluate(() => [...document.querySelectorAll('button')].some(b => /GENERATE/i.test(b.textContent||'')))));
  await check('Tombol Load Sample ada', async () => (await page.evaluate(() => [...document.querySelectorAll('button')].some(b => /SAMPLE/i.test(b.textContent||'')))));

  // Load Sample -> Generate -> cek dashboard
  await page.evaluate(() => { const b=[...document.querySelectorAll('button')].find(b=>/LOAD SAMPLE/i.test(b.textContent||'')); if(b) b.click(); });
  await new Promise(r => setTimeout(r, 800));
  await page.evaluate(() => { const b=[...document.querySelectorAll('button')].find(b=>/GENERATE/i.test(b.textContent||'')); if(b) b.click(); });
  await new Promise(r => setTimeout(r, 3500));

  await check('Dashboard ter-render (badge/kartu)', async () => (await page.evaluate(() => document.body.innerText.includes('SEA-US') || document.body.innerText.includes('PFE'))));
  await check('Next Fokus editorial 01/02', async () => (await page.evaluate(() => /01\s|02\s/.test(document.body.innerText) && /NEXT FOKUS/i.test(document.body.innerText))));
  await check('Panel Kesimpulan & Next Focus ada', async () => (await page.evaluate(() => /KESIMPULAN & NEXT FOCUS/i.test(document.body.innerText))));
  // UI hardening 2026-12-14: debugger internal & panel exception sengaja dihapus
  // dari UI publik; yang dicek = tidak ada kebocoran trace internal di layar.
  await check('Trace internal tidak tampil di UI', async () => (await page.evaluate(() => !/RAW REPORT DEBUGGER|REQUIRES_CONTEXT|UNMATCHED =/i.test(document.body.innerText))));
  await check('Tombol AI Analyst tersedia', async () => (await page.evaluate(() => [...document.querySelectorAll('button')].some(b => /AI Analyst/i.test(b.textContent || '')))));
  await check('Dirty state pill (Saved)', async () => (await page.evaluate(() => /Unsaved|Saving|Saved/i.test(document.body.innerText))));
  await check('Tema control ada', async () => (await page.evaluate(() => /DARK_INDUSTRIAL|THEME|Tema/i.test(document.body.innerText))));

  await page.screenshot({ path: 'tests/view-test-full.png', fullPage: true });
  console.log('Screenshot: tests/view-test-full.png');
  console.log('JS errors:', errors.length === 0 ? 'NONE' : errors.slice(0,5).join(' | '));
  await browser.close();
})();
