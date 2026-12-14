const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--no-sandbox']
  });
  const page = await browser.newPage();
  const consoleMsgs = [];
  page.on('console', m => consoleMsgs.push({type:m.type(), text:m.text()}));
  page.on('pageerror', e => consoleMsgs.push({type:'pageerror', text:e.message}));
  page.on('requestfailed', r => consoleMsgs.push({type:'requestfailed', text:r.url() + ' ' + r.failure().errorText}));

  // Desktop
  await page.setViewport({width:1366,height:900});
  await page.goto('http://localhost:3000', {waitUntil:'networkidle2', timeout:30000});
  await page.screenshot({path:'scratchpad/audit-desktop.png', fullPage:true});
  console.log('DESKTOP_LOADED');

  // Mobile
  const mpage = await browser.newPage();
  await mpage.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await mpage.goto('http://localhost:3000', {waitUntil:'networkidle2', timeout:30000});
  await mpage.screenshot({path:'scratchpad/audit-mobile.png', fullPage:true});
  console.log('MOBILE_LOADED');

  console.log('CONSOLE:', JSON.stringify(consoleMsgs.slice(0,50)));
  await browser.close();
})();