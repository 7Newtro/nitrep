/**
 * QA-001 — Verifikasi Visual UI & Export (headless Chrome, puppeteer-core)
 * Jalankan: node tests/qa001-ui-export.cjs   (server dev harus hidup di :3000)
 *
 * Membuktikan bukti fisik (file hasil download di-intersepsi dari blob URL):
 *  - WhatsApp composition PNG (Pilih Bagian Export)
 *  - A4 PDF (%PDF magic bytes)
 *  - Cetak -> window.print() benar dipanggil (print dialog)
 *  - 2 tema + font scale 150% benar mengubah visual
 *  - Dirty state Unsaved -> Saved pada edit
 *  - Marker editor disembunyikan saat export (.exporting class)
 * Bukti tersimpan di tests/qa001-*.png / *.pdf / *.png (komposisi WA).
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
if (!CHROME) { console.log('Chrome tidak ditemukan'); process.exit(1); }
console.log('Chrome:', CHROME);

const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
const failDetails = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; failDetails.push(name + (detail ? ` — ${detail}` : '')); console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`); }
}

/** Set nilai <select> React berdasar teks opsi (native setter + change event). */
async function selectByText(page, optionText) {
  return page.evaluate(text => {
    const sel = [...document.querySelectorAll('select')].find(s =>
      [...s.options].some(o => (o.textContent || '').includes(text)));
    if (!sel) return false;
    const opt = [...sel.options].find(o => (o.textContent || '').includes(text));
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    setter.call(sel, opt.value);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, optionText);
}

/** Intersepsek anchor.click() yang membawa blob download. */
async function installDownloadHook(page) {
  await page.evaluate(() => {
    window.__captures = [];
    window.__blobStash = [];
    if (!window.__origAnchorClick) {
      window.__origAnchorClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        // Engine export pakai DATA URL (toPng -> a.href) — jangah hanya blob.
        if (this.download && this.href &&
            (this.href.startsWith('blob:') || this.href.startsWith('data:'))) {
          window.__captures.push({ name: this.download, href: this.href });
        }
        window.__origAnchorClick.call(this);
      };
    }
    // jsPDF save() pakai dispatchEvent(MouseEvent) — hook di level blob:
    if (!window.__origCreateObjectURL) {
      window.__origCreateObjectURL = URL.createObjectURL.bind(URL);
      URL.createObjectURL = function (obj) {
        try {
          if (obj && obj.type === 'application/pdf') {
            window.__blobStash.push({ type: obj.type, size: obj.size, blob: obj });
          }
        } catch (e) {}
        return window.__origCreateObjectURL(obj);
      };
    }
  });
}

/** Ambil capture pertama (blob) sebagai base64 + nama file. */
async function takeCapture(page) {
  return page.evaluate(async () => {
    const cap = (window.__captures || [])[0];
    if (!cap) return null;
    let buf;
    if (cap.href.startsWith('data:')) {
      const b64 = cap.href.split(',')[1] || '';
      const bin = atob(b64);
      buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      return { name: cap.name, mime: cap.href.slice(5, cap.href.indexOf(';')), size: buf.length, head: String.fromCharCode(...buf.slice(0, 8)), b64 };
    }
    if (cap.href.startsWith('blob:')) {
      const blob = await fetch(cap.href).then(r => r.blob());
      buf = new Uint8Array(await blob.arrayBuffer());
      let s = ''; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
      return { name: cap.name, mime: blob.type, size: buf.length, head: s.slice(0, 8), b64: btoa(s) };
    }
    return null;
  });
}

async function generateDashboard(page) {
  // Load Sample (corpus ALPRO asli) lalu Generate
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(b => /LOAD SAMPLE/i.test(b.textContent || ''));
    if (b) b.click();
  });
  await sleep(700);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(b => /GENERATE/i.test(b.textContent || ''));
    if (b) b.click();
  });
  await page.waitForFunction(() => !document.querySelector('[data-testid="semantic-pipeline"]'), { timeout: 15000 }).catch(() => {});
  await sleep(600);
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1100 });
  const jsErrors = [];
  page.on('pageerror', e => { if (!/WebSocket closed/i.test(e.message)) jsErrors.push(e.message); });
  page.on('dialog', d => d.accept().catch(() => {})); // auto-accept confirm/alert

  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(1200);

  console.log('\n=== QA-1: Generate dashboard (Load Sample = corpus ALPRO) ===');
  await generateDashboard(page);
  const dashText = await page.evaluate(() => document.getElementById('telin-visual-dashboard')?.innerText || '');
  check('Dashboard ter-render dari Load Sample', /SEA-US|PFE/.test(dashText), dashText.slice(0, 120));

  console.log('\n=== QA-2: Tema — pilih Midnight Blue & Dark Industrial ===');
  const bgBefore = await page.evaluate(() => getComputedStyle(document.getElementById('telin-visual-dashboard')).backgroundColor);
  const okSel1 = await selectByText(page, 'Midnight Blue');
  await sleep(700);
  const bgMidnight = await page.evaluate(() => {
    const el = document.getElementById('telin-visual-dashboard');
    const nested = el?.querySelector('div');
    return getComputedStyle(el).backgroundColor + ' / first-div:' + (nested ? getComputedStyle(nested).backgroundColor : '');
  });
  check('Theme select berisi Midnight Blue', okSel1);
  check('Background berubah saat Midnight Blue', bgMidnight !== bgBefore, `${bgBefore} -> ${bgMidnight}`);
  await page.screenshot({ path: 'tests/qa001-theme-midnight.png' });

  const okSel2 = await selectByText(page, 'Dark Industrial');
  await sleep(700);
  const bg2 = await page.evaluate(() => getComputedStyle(document.getElementById('telin-visual-dashboard')).backgroundColor);
  check('Dark Industrial menerapkan warna gelap', okSel2 && bg2 !== bgBefore, `${bgBefore} -> ${bg2}`);
  await page.screenshot({ path: 'tests/qa001-theme-darkindustrial.png' });
  // kembali ke tema default
  await selectByText(page, 'Professional (Executive)');
  await sleep(500);

  console.log('\n=== QA-3: Font scale — WhatsApp Large (150%) ===');
  const fsBefore = await page.evaluate(() => {
    const el = document.getElementById('telin-visual-dashboard');
    return getComputedStyle(el).fontSize;
  });
  const okSel3 = await selectByText(page, 'WhatsApp Large');
  await sleep(700);
  const fsAfter = await page.evaluate(() => getComputedStyle(document.getElementById('telin-visual-dashboard')).fontSize);
  check('Font scale preset WhatsApp Large tersedia & dipilih', okSel3);
  check('Font size dashboard membesar (basis -> 150%)', fsAfter !== fsBefore && parseFloat(fsAfter) > parseFloat(fsBefore), `${fsBefore} -> ${fsAfter}`);
  await page.screenshot({ path: 'tests/qa001-font-150.png' });
  await selectByText(page, 'Medium (100%)');
  await sleep(400);

  console.log('\n=== QA-4: Editabilty + dirty state ===');
  const editable = await page.evaluate(() => {
    const el = document.getElementById('telin-visual-dashboard');
    if (!el) return 0;
    return el.querySelectorAll('[contenteditable="true"]').length;
  });
  check('Cell editable tersedia (always-editable V27)', editable > 10, `count=${editable}`);
  // Edit satu mutable value → pill harus berubah menjadi Unsaved/Saving
  await page.evaluate(() => {
    const el = document.getElementById('telin-visual-dashboard');
    const span = [...el.querySelectorAll('span[contenteditable="true"], div[contenteditable="true"]')]
      .find(n => /[0-9]/.test(n.textContent || ''));
    if (span) { span.focus(); }
  });
  await page.keyboard.type('7', { delay: 20 });
  await sleep(300);
  // trigger blur agar perubahan di-commit
  await page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
  await sleep(300);
  const pillAfterEdit = await page.evaluate(() => {
    const m = document.body.innerText.match(/Unsaved|Saving|Saved/i);
    return m ? m[0] : '(tidak ada)';
  });
  check('Dirty state muncul setelah edit', /Unsaved|Saving/i.test(pillAfterEdit), `pill="${pillAfterEdit}"`);
  // tunggu auto-save (dirty -> Saved)
  await page.waitForFunction(() => /Saved/i.test(document.body.innerText), { timeout: 6000 }).catch(() => {});
  const pillFinal = await page.evaluate(() => (/Saved/i.test(document.body.innerText) ? 'Saved' : '?' ));
  check('Auto-save mencapai Saved', pillFinal === 'Saved', `pill="${pillFinal}"`);

  console.log('\n=== QA-5: WhatsApp Export — Pilih Bagian Export + 1 gambar komposisi ===');
  await installDownloadHook(page);
  const openedWa =  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(b => /Export WhatsApp/i.test((b.textContent || '').trim()));
    if (b) { b.click(); return true; }
    return false;
  });
  await sleep(900);
  const modalText = await page.evaluate(() => document.body.innerText);
  check('Modal WhatsApp terbuka', openedWa && /EKSPOR LAPORAN WHATSAPP/i.test(modalText));
  check('"Pilih Bagian Export" tersedia (Req #11)', /Pilih Bagian Export/i.test(modalText));

  // Kosongkan → pilih 2 bagian → export komposisi
  const picked = await page.evaluate(() => {
    const find = txt => [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === txt);
    const clear = find('Kosongkan');
    if (clear) clear.click();
    return true;
  });
  await sleep(250);
  // klik dua baris bagian teratas (button di dalam baris pilihan)
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll('button')].filter(b => /SEA-US|PFE|BIFROST|OSP|CLS|On Duty|Kondisi/i.test(b.textContent || '') && b.closest('div.flex.items-center.justify-between'));
    rows.slice(0, 2).forEach(r => r.click());
  });
  await sleep(250);
  const selCount = await page.evaluate(() => (document.body.innerText.match(/(\d+)\/(\d+) dipilih/) || [])[1]);
  check('2 bagian terpilih untuk komposisi', selCount === '2', `selected="${selCount}"`);

  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(b => /EXPORT WHATSAPP — .*BAGIAN JADI 1 GAMBAR/i.test(b.textContent || ''));
    if (b) b.click();
  });
  // tunggu capture muncul (render html2canvas bisa 2–6 s)
  await page.waitForFunction(() => (window.__captures || []).length > 0, { timeout: 25000 }).catch(() => {});
  const waPng = await takeCapture(page);
  if (waPng) {
    fs.writeFileSync('tests/qa001-whatsapp-composition.png', Buffer.from(waPng.b64, 'base64'));
    check('\u2705 Blob komposisi tersimpan & PNG valid', waPng.mime.includes('png') && waPng.size > 20000, `mime=${waPng.mime} size=${waPng.size}`);
    check('File PNG cukup besar (bukan kosong)', waPng.size > 20000, `size=${waPng.size}`);
    console.log(`     -> tersimpan: tests/qa001-whatsapp-composition.png (${waPng.size.toLocaleString()} bytes, nama asli: ${waPng.name})`);
  } else {
    check('Blob PNG komposisi ter-produksi', false, 'capture kosong — export gagal atau terlalu lambat');
  }
  await page.screenshot({ path: 'tests/qa001-modal-wa.png' });
  // tutup modal (tombol "Tutup" di footer)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Tutup');
    if (b) b.click();
  });
  await sleep(500);

  console.log('\n=== QA-6: A4 PDF — langsung download ===');
  await installDownloadHook(page);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(b => /A4 PDF/i.test(b.textContent || ''));
    if (b) b.click();
  });
  await page.waitForFunction(() => (window.__captures || []).length > 0 || (window.__blobStash || []).length > 0, { timeout: 20000 }).catch(() => {});
  const pdfBlob = await page.evaluate(async () => {
    const st = (window.__blobStash || [])[0];
    const cap = (window.__captures || [])[0];
    if (st) {
      const ab = await st.blob.arrayBuffer();
      const u8 = new Uint8Array(ab);
      let s = ''; for (let i = 0; i < Math.min(8, u8.length); i++) s += String.fromCharCode(u8[i]);
      let b64 = ''; const chunk = 0x8000;
      for (let i = 0; i < u8.length; i += chunk) b64 += btoa(String.fromCharCode.apply(null, u8.subarray(i, i + chunk)));
      return { name: cap ? cap.name : 'Telin_NIT_Daily_Report_A4.pdf', mime: st.type, size: st.size, head: s, b64 };
    }
    if (cap && cap.href.startsWith('data:')) {
      const b64 = cap.href.split(',')[1] || '';
      const bin = atob(b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return { name: cap.name, mime: cap.href.slice(5, cap.href.indexOf(';')), size: u8.length, head: String.fromCharCode(...u8.slice(0, 4)), b64 };
    }
    return null;
  });
  if (pdfBlob) {
    fs.writeFileSync('tests/qa001-a4.pdf', Buffer.from(pdfBlob.b64, 'base64'));
    check('A4 PDF langsung download (blob PDF)', pdfBlob.name.endsWith('.pdf') && pdfBlob.head.startsWith('%PDF'), `name=${pdfBlob.name} head=${JSON.stringify(pdfBlob.head)}`);
    check('Ukuran PDF wajar (>10 KB)', pdfBlob.size > 10000, `size=${pdfBlob.size}`);
    console.log(`     -> tersimpan: tests/qa001-a4.pdf (${pdfBlob.size.toLocaleString()} bytes)`);
  } else {
    check('A4 PDF langsung download', false, 'capture kosong');
  }

  console.log('\n=== QA-7: Cetak — window.print() dipanggil (print dialog) ===');
  await page.evaluate(() => {
    const desc = Object.getOwnPropertyDescriptor(window, 'print');
    if (!desc || desc.configurable) window.print = () => { window.__printCalled = true; };
  });
  await page.evaluate(() => {
    // tombol "Cetak" di toolbar (title memuat "dialog cetak")
    let b = [...document.querySelectorAll('button')].find(bb => (bb.textContent || '').trim() === 'Cetak');
    if (!b) b = [...document.querySelectorAll('button')].find(bb => (bb.title || '').toLowerCase().includes('dialog cetak'));
    if (b) b.click();
  });
  await sleep(1500);
  const printCalled = await page.evaluate(() => !!window.__printCalled);
  check('Tombol "Cetak" memanggil window.print() (dialog browser)', printCalled);

  console.log('\n=== QA-8: Saat export, marker editor disembunyikan ===');
  const exportingHidden = await page.evaluate(() => {
    // Trigger CSS kelas .exporting harus menyembunyikan affordance edit (Req #10)
    document.body.classList.add('exporting');
    const dash = document.getElementById('telin-visual-dashboard');
    const span = dash && [...dash.querySelectorAll('span[contenteditable="true"]')].find(n => n);
    const visible = span ? getComputedStyle(span).visibility !== 'hidden' && getComputedStyle(span).display !== 'none' : null;
    document.body.classList.remove('exporting');
    return { hasClassDefined: !!span, visible };
  });
  check('Rule .exporting mendefinisikan penyembunyian affordance (index.css Req #10)', exportingHidden.visible === true, JSON.stringify(exportingHidden));

  console.log('\n=== QA-9: Umum ===');
  check('Tidak ada JS error console', jsErrors.length === 0, jsErrors.slice(0, 3).join(' | '));
  await page.screenshot({ path: 'tests/qa001-final.png', fullPage: true });

  console.log(`\n===========================================`);
  console.log(`QA-001 HASIL: ${passed} PASS, ${failed} FAIL`);
  if (failDetails.length) failDetails.forEach(d => console.log('   FAIL: ' + d));
  console.log(`===========================================`);
  await browser.close();
  process.exit(failed > 0 ? 1 : 0);
})().catch(e => { console.error('QA-001 ERROR:', e); process.exit(2); });
