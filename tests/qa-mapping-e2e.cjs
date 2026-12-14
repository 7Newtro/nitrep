const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CHROME_PATHS = [
  'C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe',
  'C:\\\\Program Files (x86)\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe'
];

let passed = 0, failed = 0;
function check(name, cond, detail) { if (cond) { passed++; console.log('  ✅', name); } else { failed++; console.log('  ❌', name, detail ? '— '+detail : ''); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATHS.find(p => fs.existsSync(p)),
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  const sampleText = 'CLS Kauditan 14 Desember 2026. Cuaca cerah. SEA-US Line 1 TX +13.2 dBm RX +2.6 dBm. PFE SEA-US Total -1199.8 mA. Suhu NMS 19 C. Solar 10800 L. Patroli: tidak ada gangguan. Pekerjaan pihak ketiga: vendor PT X maintenance, tidak ada gangguan kabel.';

  for (const vp of [{w:1440,h:900,name:'desktop'},{w:768,h:1024,name:'tablet'},{w:375,h:812,name:'mobile'}]) {
    console.log(`\n=== ${vp.name.toUpperCase()} ===`);
    const page = await browser.newPage();
    await page.setViewport({ width: vp.w, height: vp.h });
    await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });

    // paste text
    await page.evaluate(t => {
      const ta = document.querySelector('textarea');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, t);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }, sampleText);
    await sleep(300);

    // click ANALYZE & MAP TO DASHBOARD
    const clicked = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => /ANALYZE & MAP TO DASHBOARD/i.test(b.textContent||''));
      if (btn) { btn.click(); return true; } return false;
    });
    check(`[${vp.name}] button present & clicked`, clicked);
    // wait for modal (loading then review)
    await page.waitForFunction(() => /Review Mapping Dashboard/i.test(document.body.innerText), { timeout: 90000 }).catch(()=>{});
    await sleep(2000);
    const modalOpen = await page.evaluate(() => /Review Mapping Dashboard/i.test(document.body.innerText));
    const snippet = await page.evaluate(() => document.body.innerText.slice(0,300));
    console.log('   DEBUG modalOpen=', modalOpen, '| snippet:', JSON.stringify(snippet.slice(0,120)));
    check(`[${vp.name}] review modal opened`, modalOpen);

    // screenshot
    await page.screenshot({ path: `tests/qa-mapping-${vp.name}.png`, fullPage: true });

    // check fields present
    const hasFields = await page.evaluate(() => document.querySelectorAll('table tbody tr').length > 1);
    check(`[${vp.name}] mapping fields rendered`, hasFields);

    // check conflict/missing sections? not required here
    // edit a field value: change site field input? We'll just apply
    // click APPLY APPROVED DATA
    const applied = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find(b => /APPLY APPROVED DATA/i.test(b.textContent||''));
      if (btn) { btn.click(); return true; } return false;
    });
    check(`[${vp.name}] apply button clicked`, applied);
    await sleep(1500);

    // modal closed
    const modalClosed = await page.evaluate(() => !/Review Mapping Dashboard/i.test(document.body.innerText));
    check(`[${vp.name}] modal closed after apply`, modalClosed);

    // verify dashboard updated: site label appears
    const bodyText = await page.evaluate(() => document.body.innerText);
    check(`[${vp.name}] dashboard shows CLS Kauditan`, /CLS Kauditan/i.test(bodyText));
    check(`[${vp.name}] dashboard shows +13.2`, /\+13\.2/.test(bodyText));

    await page.screenshot({ path: `tests/qa-mapping-after-${vp.name}.png`, fullPage: true });
    await page.close();
  }

  await browser.close();
  console.log(`\nMAPPING E2E HASIL: ${passed} PASS, ${failed} FAIL`);
  process.exit(failed>0?1:0);
})();