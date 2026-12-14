const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CHROME_PATHS = [
  'C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe',
  'C:\\\\Program Files (x86)\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe'
];
const CHROME = CHROME_PATHS.find(p => fs.existsSync(p));
if (!CHROME) { console.log('Chrome not found'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));

const scenarios = [
  { name: 'S01 empty-ish whitespace', text: '   \n\n   \t  ' },
  { name: 'S02 single token garbage', text: 'test' },
  { name: 'S03 mixed ID/EN extreme', text: 'DAILY REPORT Perangkat & ALPRO\nNetwork Indonesia Timur - Manado\nPeriod : Rabu Desember 10 , 2026\nWeather\n🌞 Clear\nOSP SEA-US\nLine 1 Davao (FP0110)\n* TX : +13,2 dBm\n* RX : +2,6 dBm 🆗\nMMR CLS Manado Minahasa 30°C/62%\nSolar 10800 L\nConv normal\nNo third party activity' },
  { name: 'S04 spaced letters recovery', text: 'S E A - U S  D a v a o  L 1  T X  + 1 3 . 2  d B m  R X  + 2 . 6  d B m' },
  { name: 'S05 merged tokens', text: 'DavaoL1TX+13.2dBmRX+2.6dBmMMR30°C/62%Solar10800L' },
  { name: 'S06 multi-site bundle single line', text: 'CLS Kauditan 19°C, DC MDO Centrum 22°C, CLS Manado-Minahasa 23°C, Solar Kauditan 5000L Manado 10800L' },
  { name: 'S07 humidity confusion', text: 'MMR CLS Kauditan humidity 62% temperature 19°C, NMS room lembap, PAC 1 (Working) | PAC 2 (Standby)' },
  { name: 'S08 third party negation variants', text: 'Tidak ada pekerjaan pihak ketiga. Ada pekerjaan pihak ketiga di SEA-US Line 1. Perbaikan drainase seg 2.' },
  { name: 'S09 BMH/OSP extreme', text: 'BMH SEA-US : 🆗 (BIR).\nSEA-US :\n* Line 1 : ⚒️Ada pekerjaan pihak ke-3\n* Line 2 : ⚒️ Perbaikan drainase\nIGG :\n* Line 1 : ⚒️ Perbaikan pedestal 250 - 500 meter\nOSP Telin :\n* Seg 1 : 🆗 tanpa aktivitas pihak ke-3\n* Seg 3 : ⚒️Ada pekerjaan pihak ke-3' },
  { name: 'S10 DWDM span loss', text: 'DWDM 6500 PNK-MDO\nLine 1 (Working)🆗\nFrom MDO - To PNK\n* RX : +0.13 dBm\n* TX : +16.8 dBm\nLine 2 (Standby)⚠️\n* RX : -8.03 dBm\n* TX : +16.8 dBm' },
  { name: 'S11 PFE converters', text: 'PFE SEA-US Total Current -1199.8 mA Voltage 278.5 V\nConv 1 +1201 mA 281 V\nConv 2 +1199 mA 280 V\nConv 3 +1198 mA 279 V\nBIFROST PU1 53.5V 1200mA PU2 53.4V 1198mA' },
  { name: 'S12 building security english', text: 'CLS Kauditan Building Security Report\nDate: 01 October 2026\nWeather: Clear\nBattery Room Temperature: 21°C/62\nNMS Room: 19°C/55\nCCTV 16/16 active\nAPAR ready\nGuards: Andi, Budi on duty' },
  { name: 'S13 health team aggregate', text: 'Kesehatan tim: total 10, fit 10, gejala 0, compliance 100%' },
  { name: 'S14 free-form activity & hazard', text: 'MMR panas. Kabel putus di segmen 2. Kebakaran kecil di gudang. Monitoring mitigasi perbaikan. PAC 1 rusak.' },
  { name: 'S15 huge mixed garbage', text: 'asdfghjkl qwerty 12345 !@#$% ^&*() Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. 999999 °C / -999 dBm / 0 L / null / undefined / NaN / Infinity' }
];

async function generate(page, text) {
  await page.evaluate(() => {
    const ta = document.querySelector('textarea');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, '');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
  if (text && text.length > 0) {
    await page.evaluate((t) => {
      const ta = document.querySelector('textarea');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, t);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
  }
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /GENERATE DASHBOARD/i.test(b.textContent || ''));
    if (btn) btn.click();
  });
  await page.waitForFunction(() => !document.querySelector('[data-testid="semantic-pipeline"]'), { timeout: 10000 }).catch(() => {});
  await sleep(300);
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1200 });

  let totalFail = 0;
  const results = [];

  for (const sc of scenarios) {
    const errors = [];
    const handler = m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); };
    const pageErr = e => errors.push('PAGEERROR: ' + e.message);
    page.on('console', handler);
    page.on('pageerror', pageErr);

    await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });
    await generate(page, sc.text);

    const state = await page.evaluate(() => {
      const el = document.getElementById('telin-visual-dashboard');
      const body = document.body.innerText;
      return {
        exists: !!el,
        hasNaN: /NaN/.test(body),
        hasUndefined: /undefined/.test(body),
        mainComponents: /SEA-US|PFE|SITE CONDITION|VISUAL|DASHBOARD/i.test(body),
        textLen: body.length
      };
    });

    const scErrors = [...errors];
    page.off('console', handler);
    page.off('pageerror', pageErr);

    const pass = scErrors.length === 0 && !state.hasNaN && !state.hasUndefined && state.exists;
    if (!pass) totalFail++;
    results.push({ name: sc.name, pass, errors: scErrors, state });
    console.log(`${pass ? '✅' : '❌'} ${sc.name} | errors=${scErrors.length} nan=${state.hasNaN} undef=${state.hasUndefined} exists=${state.exists}`);
    if (scErrors.length) scErrors.slice(0,3).forEach(e => console.log('   ' + e));
  }

  console.log('\n===========================================');
  console.log(`QA-15 HASIL: ${scenarios.length - totalFail}/${scenarios.length} PASS, ${totalFail} FAIL`);
  console.log('===========================================');

  await browser.close();
  process.exit(totalFail > 0 ? 1 : 0);
})();