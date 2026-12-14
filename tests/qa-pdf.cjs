const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const BASE = 'http://localhost:3000';
const CHROME = 'C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe';
const DL = path.resolve('tests', 'dl');
if (!fs.existsSync(DL)) fs.mkdirSync(DL, { recursive: true });

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const client = await page.target().createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });

  await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Report Generator/i.test(b.textContent||''));
    if (btn) btn.click();
  });
  await new Promise(r=>setTimeout(r,500));

  // fill minimal
  const siteInput = await page.$('input[placeholder*="Site"], input[placeholder*="site"]');
  // fallback: first text input in modal
  const inputs = await page.$$('input[type="text"]');
  if (inputs[0]) { await inputs[0].click(); await inputs[0].type('CLS Manado'); }
  const dateInput = await page.$('input[type="date"]');
  if (dateInput) { await dateInput.click(); await dateInput.type('2026-12-14'); }
  const ta = await page.$('textarea');
  if (ta) { await ta.click(); await ta.type('Patroli rutin.'); }

  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Validasi/i.test(b.textContent||''));
    if (btn) btn.click();
  });
  await new Promise(r=>setTimeout(r,500));
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Generate \(Beam 1.0\)/i.test(b.textContent||''));
    if (btn) btn.click();
  });
  await new Promise(r=>setTimeout(r,4000));

  // click Download PDF
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /Download PDF/i.test(b.textContent||''));
    if (btn) btn.click();
  });
  await new Promise(r=>setTimeout(r,3000));

  const files = fs.readdirSync(DL).filter(f=>f.endsWith('.pdf'));
  console.log('PDF files:', files);
  if (files.length) {
    const f = path.join(DL, files[files.length-1]);
    console.log('size', fs.statSync(f).size);
    try {
      const txt = execSync(`pdftotext -layout "${f}" -`, { encoding: 'utf8' });
      console.log('--- PDF TEXT (first 1500 chars) ---');
      console.log(txt.slice(0,1500));
      console.log('--- page count ---');
      console.log((txt.match(/\f/g)||[]).length + 1);
    } catch (e) { console.log('pdftotext error', e.message); }
  }
  await browser.close();
})();
