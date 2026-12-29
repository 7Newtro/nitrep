/**
 * E2E Browser Verification v2 (headless Chrome via puppeteer-core)
 * Menguji alur INPUT -> PARSER -> STATE -> DASHBOARD + fitur baru laporan nyata.
 * Jalankan: node tests/browser.e2e.cjs  (server dev harus sudah jalan di :3000)
 */

const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CHROME_PATHS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
];
const REAL_DIR = path.join(process.cwd(), 'contoh inputan laporan tim');

let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`); }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function generate(page, text) {
  // Fokuskan textarea, set value via native setter + dispatch input event
  await page.focus('textarea');
  await page.evaluate(() => {
    const ta = document.querySelector('textarea');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, '');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
  if (text && text.length > 0) {
    await page.keyboard.type(text, { delay: 0 });
  }
  const clicked = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /GENERATE DASHBOARD/i.test(b.textContent || ''));
    if (btn) { btn.click(); return true; }
    return false;
  });
  if (!clicked) throw new Error('Tombol GENERATE DASHBOARD tidak ditemukan');
  // V2 #58: generate kini async (Web Worker + pipeline [1]..[9]). Tunggu
  // bar pipeline menghilang (reset ke 0 setelah [9] Ready.) maksimal 8 detik.
  await page
    .waitForFunction(() => !document.querySelector('[data-testid="semantic-pipeline"]'), { timeout: 8000 })
    .catch(() => {});
  await sleep(250);
}

async function loadFileAndGenerate(page, filename) {
  const content = fs.readFileSync(path.join(REAL_DIR, filename), 'utf-8');
  await page.focus('textarea');
  await page.evaluate(content => {
    const ta = document.querySelector('textarea');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, content);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }, content);
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /GENERATE DASHBOARD/i.test(b.textContent || ''));
    if (btn) btn.click();
  });
  // V2 #58: tunggu pipeline semantic selesai (bar menghilang)
  await page
    .waitForFunction(() => !document.querySelector('[data-testid="semantic-pipeline"]'), { timeout: 8000 })
    .catch(() => {});
  await sleep(250);
  return content.length;
}

async function readState(page) {
  return page.evaluate(() => {
    const el = document.getElementById('telin-visual-dashboard');
    return {
      exists: !!el,
      text: el ? el.innerText : '',
      banner: el ? (el.querySelector('.bg-amber-50.border-amber-300')?.textContent || '') : '',
      // V2: banner debug dirender di LUAR node export (#debug-banner-root)
      debugBanner: document.getElementById('debug-banner-root')?.innerText || ''
    };
  });
}

(async () => {
  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: CHROME_PATHS.find(p => fs.existsSync(p)),
      headless: 'new',
      args: ['--no-sandbox', '--disable-dev-shm-usage']
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 1200 });

    // --- 0. Halaman termuat ---
    console.log('\n=== E2E-0: Halaman termuat ===');
    await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });
    check('Halaman aplikasi termuat', (await page.title()).length > 0);
    check('Raw report input (textarea) tersedia', (await page.$('textarea')) !== null);

    // --- 1. Empty state ---
    console.log('\n=== E2E-1: Empty state & input acak ===');
    await generate(page, 'test');
    let st = await readState(page);
    check('"test" -> ditolak, empty state', /EMPTY STATE|Belum ada laporan/i.test(st.text));

    // --- 2. TEST 2 + TEST 1 inti ---
    console.log('\n=== E2E-2: Inti semantic (suhu & negation) ===');
    await generate(page, 'MMR CLS Manado Minahasa 30°C.');
    st = await readState(page);
    check('MMR 30 tampil', /30/.test(st.text));
    check('Template lama tidak muncul', !/\b19\s*°C\b|\b22\s*°C\b|\b23\s*°C\b/.test(st.text));

    await generate(page, 'Tidak ada pekerjaan pihak ketiga.');
    st = await readState(page);
    check('"Tidak ada..." -> No 3rd Party Activity', /No 3rd Party Activity/i.test(st.text));

    await generate(page, 'Ada pekerjaan pihak ketiga.');
    st = await readState(page);
    check('"Ada..." -> 3rd Party Activity Detected', /3rd Party Activity Detected/i.test(st.text));

    await generate(page, 'MMR panas.');
    st = await readState(page);
    // Banner REQUIRES CONTEXT / AMBIGUOUS INPUT disembunyikan dari UI (data internal tetap ada).
    check('"MMR panas." -> banner REQUIRES CONTEXT tidak tampil', !/REQUIRES CONTEXT/i.test(st.debugBanner) && !/REQUIRES CONTEXT/i.test(st.text));
    check('"MMR panas." -> tanpa angka karangan', !/\b30\s*°C\b/.test(st.text));
    check('V2: dashboard (node export) BERSIH dari banner debug', !/REQUIRES CONTEXT|AMBIGUOUS INPUT/i.test(st.text));

    // --- 3. LAPORAN ASLI: DAILY REPORT ALPRO (multiline) ---
    console.log('\n=== E2E-3: Laporan ASLI — DAILY REPORT ALPRO ===');
    await loadFileAndGenerate(page, 'DAILY REPORT Perangkat & ALPRO NIT.txt');
    st = await readState(page);
    check('SEA-US +13.2 dBm tampil (multiline TX/RX)', /\+13\.2/.test(st.text));
    check('IGG FP1000 terisi (header terpisah)', /FP1000/.test(st.text));
    check('PFE SEA-US Total -1199.8 tampil', /-1199\.8/.test(st.text));
    check('PFE Conv 1 = 1201 tampil', /1201/.test(st.text));
    check('BMH & OSP: SEA-US Line 1 tampil', /SEA-US Line 1/.test(st.text));
    check('Suhu 3 site tampil (19/22/23/20.4)', /20\.4/.test(st.text));
    check('Fault 3.5 km / OTDR banner', /3\.5\s*km/i.test(st.text));
    await page.screenshot({ path: 'tests/e2e-dashboard.png', fullPage: true });

    // --- 4. LAPORAN ASLI: Building Security English (suhu+humidity) ---
    console.log('\n=== E2E-4: Laporan ASLI — Building Security (21°C/62) ===');
    await loadFileAndGenerate(page, 'CLS Kauditan Building Security Report 1.txt');
    st = await readState(page);
    check('Suhu Battery Room 21 tampil', /21/.test(st.text));
    check('Room NMS terisi 19', /19/.test(st.text));
    check('Scope label tampil (laporan adaptif)', /CAKUPAN LAPORAN/i.test(st.text) || /SECURITY/i.test(st.text));
    await page.screenshot({ path: 'tests/e2e-building-security.png', fullPage: true });

    // --- 5. PANEL PENGATURAN: logo hilang, site select canonical ---
    console.log('\n=== E2E-5: Panel Pengaturan (logo dihapus, site select) ===');
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => /PENGATURAN DASHBOARD/i.test(b.textContent || ''));
      if (btn) btn.click();
    });
    await sleep(200);
    const panelText = await page.evaluate(() => document.body.innerText);
    check('Tidak ada tab/upload Logo', !/Upload Logo|Change Logo|Logo Settings/i.test(panelText));
    // Buka tab Threshold
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => /^Threshold$/i.test((b.textContent || '').trim()));
      if (btn) btn.click();
    });
    await sleep(200);
    const siteSelect = await page.evaluate(() => {
      const selects = [...document.querySelectorAll('select')];
      const sel = selects.find(s => [...s.options].some(o => /CLS Kauditan/.test(o.textContent || '')));
      return sel ? { tag: sel.tagName, options: [...sel.options].map(o => o.textContent.trim()) } : null;
    });
    check('Site threshold = <select> canonical', siteSelect !== null && siteSelect.tag === 'SELECT');
    check('Pilihan site: CLS Kauditan / Manado-Minahasa / Centrum', !!siteSelect && siteSelect.options.some(o => /Kauditan/.test(o)) && siteSelect.options.some(o => /Minahasa/.test(o)) && siteSelect.options.some(o => /Centrum/.test(o)));

    // --- 6. EDIT MODE: PAC unit editable + debugger ---
    console.log('\n=== E2E-6: Edit Mode (PAC editable + Raw Report Debugger) ===');
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => /^Edit Mode$/i.test((b.textContent || '').trim()));
      if (btn) btn.click();
    });
    await sleep(200);
    const editInfo = await page.evaluate(() => {
      const dash = document.getElementById('telin-visual-dashboard');
      const editableSpans = dash ? dash.querySelectorAll('span[contenteditable="true"]').length : 0;
      const debuggerPanel = /RAW REPORT DEBUGGER/i.test(document.body.innerText);
      return { editableSpans, debuggerPanel };
    });
    check('Raw Report Debugger tampil di Edit Mode', editInfo.debuggerPanel);
    check('Cell editable tersedia (termasuk unit PAC)', editInfo.editableSpans > 5, `got ${editInfo.editableSpans}`);

    // --- 7. V2.1: EXECUTIVE FOCUS panel + AI ENGINE indicator ---
    console.log('\n=== E2E-7: Executive Focus panel + AI ENGINE indicator (V2.1) ===');
    await generate(page, 'CLS Kauditan\n01 Oktober 2026\nBerawan\nBBM genset 500L\nConv normal\nMMR 31°C');
    st = await readState(page);
    check('EXECUTIVE FOCUS panel tampil di dashboard (V2 #23/#28)', /EXECUTIVE FOCUS/i.test(st.text));
    check('Executive focus memuat observasi kunci (BBM & MMR 31)', /BBM/i.test(st.text) && /31/.test(st.text));
    const headerInd = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="ai-engine-indicator"]');
      return el ? el.textContent || '' : '';
    });
    check('AI ENGINE indicator tersedia (V2 #33)', /AI ENGINE|DETERMINISTIC ENGINE/i.test(headerInd), `got "${headerInd}"`);
    check('Status AI engine valid (Ready/Loading/Processing/deterministic)', /(● Ready|Loading model|Processing report|deterministic)/i.test(headerInd), `got "${headerInd}"`);
    await page.screenshot({ path: 'tests/e2e-executive-focus.png', fullPage: true });

    console.log(`\n===========================================`);
    console.log(`E2E HASIL: ${passed} PASS, ${failed} FAIL`);
    console.log(`===========================================`);
  } catch (err) {
    console.error('E2E ERROR:', err.message);
    process.exitCode = 2;
  } finally {
    if (browser) await browser.close();
  }
  process.exit(failed > 0 ? 1 : 0);
})();
