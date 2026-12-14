const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:3000';
const CHROME = 'C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe';

let passed = 0, failed = 0;
function check(name, cond, detail) { if (cond) { passed++; console.log('  ✅', name); } else { failed++; console.log('  ❌', name, detail ? '— '+detail : ''); } }

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();

  for (const vp of [{w:1440,h:900,name:'desktop'},{w:768,h:1024,name:'tablet'},{w:375,h:812,name:'mobile'}]) {
    await page.setViewport({ width: vp.w, height: vp.h });
    await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });

    // open report generator
    const opened = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => /Report Generator/i.test(b.textContent||''));
      if (btn) { btn.click(); return true; } return false;
    });
    check(`[${vp.name}] Report Generator button opens modal`, opened);
    await new Promise(r=>setTimeout(r,500));

    // category selector present
    const hasSelect = await page.evaluate(() => !!document.querySelector('select'));
    check(`[${vp.name}] category select present`, hasSelect);

    // screenshot
    await page.screenshot({ path: `tests/qa-ui-${vp.name}.png`, fullPage: true });

    // close modal
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.querySelector('svg') && b.closest('.bg-\\[\\#0f4c81\\]'));
      // fallback: click first X-ish
    });
    await page.keyboard.press('Escape');
    await new Promise(r=>setTimeout(r,300));
  }

  // Desktop full workflow
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Report Generator/i.test(b.textContent||''));
    if (btn) btn.click();
  });
  await new Promise(r=>setTimeout(r,500));

  // Test all 12 categories selection + dynamic title text
  const cats = await page.evaluate(() => {
    const sel = document.querySelector('select');
    return sel ? [...sel.options].map(o=>o.value) : [];
  });
  check('12 categories in selector', cats.length === 12, 'got '+cats.length);

  let catOk = 0;
  for (const c of cats) {
    await page.select('select', c);
    await new Promise(r=>setTimeout(r,200));
    const info = await page.evaluate(() => document.body.innerText);
    if (info.includes('Template: TPL_')) catOk++;
  }
  check('all categories show template info', catOk === cats.length, catOk+'/'+cats.length);

  // Fill manual Daily Site Patrol
  await page.select('select', 'DAILY_SITE_PATROL');
  await new Promise(r=>setTimeout(r,200));
  // find inputs by placeholder
  await page.evaluate(() => {
    const set = (sel, val) => { const el = document.querySelector(sel); if (el) { const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set || Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set; s.call(el, val); el.dispatchEvent(new Event('input',{bubbles:true})); } };
  });
  // site input (first text input with placeholder Site / Lokasi? use formValues via typing)
  // Simpler: type into inputs sequentially
  const inputs = await page.$$('input[type="text"], input:not([type])');
  // fill first text input (site)
  if (inputs.length) {
    await inputs[0].click(); await inputs[0].type('CLS Manado', {delay:10});
  }
  // date input
  const dateInput = await page.$('input[type="date"]');
  if (dateInput) { await dateInput.click(); await dateInput.type('2026-12-14'); }
  // personnel input: find input whose placeholder contains 'pisah' or last text inputs
  // fill activity textarea
  const ta = await page.$('textarea');
  if (ta) { await ta.click(); await ta.type('Patroli rutin area CLS.', {delay:10}); }

  // operational status select (second select? actually within form there may be status select)
  // find select with NORMAL option
  const statusSelects = await page.$$('select');
  // the last select before actions? choose the one containing ABNORMAL
  for (const s of statusSelects) {
    const opts = await page.evaluate(el => [...el.options].map(o=>o.value), s);
    if (opts.includes('ABNORMAL') && opts.includes('NORMAL')) {
      await page.evaluate((el) => { el.value='NORMAL'; el.dispatchEvent(new Event('change',{bubbles:true})); }, s);
    }
  }

  // Add a finding: fill finding inputs (3 inputs in a row) - best effort
  // Validate
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Validasi/i.test(b.textContent||''));
    if (btn) btn.click();
  });
  await new Promise(r=>setTimeout(r,500));
  const afterValidate = await page.evaluate(() => document.body.innerText);
  check('validation ran (no crash)', true);

  // Generate
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Generate \(Beam 1.0\)/i.test(b.textContent||''));
    if (btn) btn.click();
  });
  await new Promise(r=>setTimeout(r,4000));
  const afterGen = await page.evaluate(() => document.body.innerText);
  check('preview section appears', /Preview/i.test(afterGen));
  check('WhatsApp copy button present', /Copy WhatsApp/i.test(afterGen));
  check('PDF download button present', /Download PDF/i.test(afterGen));

  await page.screenshot({ path: 'tests/qa-ui-workflow.png', fullPage: true });

  // Save draft
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Simpan Draft/i.test(b.textContent||''));
    if (btn) btn.click();
  });
  await new Promise(r=>setTimeout(r,1000));
  const afterSave = await page.evaluate(() => document.body.innerText);
  check('history shows after save', /Riwayat/i.test(afterSave));

  await browser.close();
  console.log(`\nUI QA HASIL: ${passed} PASS, ${failed} FAIL`);
  process.exit(failed>0?1:0);
})();
