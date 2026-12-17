// The things that break demos, in headless Chromium: a refused permission, a sensor that never delivers, a camera taken away
// mid-measurement, the app sent to the background, rotating the screen, the back button, rapid taps, a crashing experiment and
// corrupt saved progress. Each must end in a clear message and a way forward (demo mode), never a blank screen.
//   PW_DIR=/tmp/pw node scripts/browser/robustness.mjs
import { BASE, launch, sleep } from './common.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const go = (page, p) => page.evaluate((x) => { history.pushState(null, '', x); window.dispatchEvent(new Event('vl:navigate')); }, p);
const toMeasure = async (page) => { for (let i = 0; i < 3; i++) { await page.click('.lab-nav .btn.primary'); await sleep(340); } };
const text = (page, sel) => page.$eval(sel, (e) => e.textContent).catch(() => '');
const open = async (id, o) => { const t = await launch(o); await t.page.goto(`${BASE}/lab/${id}?probe`, { waitUntil: 'load' }); await t.page.waitForSelector('.lab-run .stage-wrap canvas'); await t.page.waitForFunction(() => window.__vigyan); return t; };

{ // 1. camera permission refused
  const { browser, page } = await open('pulse', { grant: false }); await toMeasure(page); await page.click('.lab-body .btn.primary.big');
  await page.waitForSelector('.trouble', { timeout: 6000 }).catch(() => {});
  const t = await text(page, '.trouble'); check('camera permission refused → explained, with demo mode offered', /permission/i.test(t) && /demo/i.test(t), t.slice(0, 90));
  await page.click('.trouble .btn:first-of-type'); await sleep(200); await page.click('.lab-body .btn.primary.big'); await sleep(3500);
  check('…and the demo mode then measures', (await page.evaluate(() => window.__vigyan.sensors())) >= 1 && /\d/.test(await text(page, '.readout')));
  await browser.close();
}
{ // 2. a sensor the phone does not have (the compass: headless Chromium has no Magnetometer)
  const { browser, page } = await open('magnet'); await toMeasure(page); await page.click('.lab-body .btn.primary.big'); await page.waitForSelector('.trouble', { timeout: 6000 }).catch(() => {});
  const t = await text(page, '.trouble'); check('sensor missing → "does not give the app compass data", with Demo mode and Try again', /does not give|No compass/i.test(t) && /Demo mode/i.test(await text(page, '.trouble .row')), t.slice(0, 80));
  check('…and the stage is still on screen (no blank screen)', !!(await page.$('.stage-wrap canvas')));
  await page.click('.trouble .btn:first-of-type'); await sleep(200); await page.click('.lab-body .btn.primary.big'); await sleep(4000);
  check('…the demo mode then runs the hunt', /\d/.test(await text(page, '.readout')));
  await browser.close();
}
{ // 3. the camera taken away mid-measurement
  const { browser, page } = await open('pulse'); await toMeasure(page); await page.click('.lab-body .btn.primary.big'); await sleep(2500);
  check('camera is running', (await page.evaluate(() => window.__vigyan.sensors())) === 1);
  await page.evaluate(() => window.__vigyan.endCamera()); await sleep(500);
  check('camera taken away → message, sensors stopped', !!(await page.$('.trouble')) && (await page.evaluate(() => window.__vigyan.sensors())) === 0, (await text(page, '.trouble')).slice(0, 70));
  await browser.close();
}
{ // 4. sent to the background mid-measurement, and back
  const { browser, page } = await open('dice'); await page.evaluate(() => window.__vigyan.setDemo(true)); await toMeasure(page); await page.click('.lab-body .btn.primary.big'); await sleep(1500);
  check('demo measuring', (await page.evaluate(() => window.__vigyan.sensors())) === 1);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(500);
  check('backgrounded → sensors and render loop stopped, student told', (await page.evaluate(() => [window.__vigyan.sensors(), window.__vigyan.loops()])).join() === '0,0' && /background/i.test(await text(page, '.trouble.soft')));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(400);
  await page.click('.lab-body .btn.primary.big'); await sleep(1200);
  check('back again → can measure again', (await page.evaluate(() => window.__vigyan.sensors())) === 1);
  await browser.close();
}
{ // 5. rotation, 6. back button, 7. rapid taps
  const { browser, page, errors } = await open('magnet');
  await page.setViewportSize({ width: 800, height: 390 }); await sleep(500); const wide = await page.$eval('.stage-wrap canvas', (c) => [c.clientWidth, c.clientHeight]);
  await page.setViewportSize({ width: 390, height: 800 }); await sleep(500); const tall = await page.$eval('.stage-wrap canvas', (c) => [c.clientWidth, c.clientHeight]);
  check('rotating the screen resizes the stage, no errors', wide[0] > tall[0] && errors.length === 0, `${wide.join('×')} → ${tall.join('×')}`);
  const before = await page.$$eval('.dots li.past', (l) => l.length); for (let i = 0; i < 6; i++) await page.click('.lab-nav .btn.primary', { noWaitAfter: true, force: true }).catch(() => {}); await sleep(600);
  const after = await page.$$eval('.dots li.past', (l) => l.length); check('rapid taps do not skip phases', after - before <= 3, `${before} → ${after}`);
  await go(page, '/'); await sleep(300); await page.evaluate(() => history.back()); await sleep(500);
  check('back button returns to the previous screen (the app is not stuck)', !!(await page.$('.lab-run .stage-wrap canvas')), new URL(page.url()).pathname);
  await browser.close();
}
{ // 8. a crashing experiment is contained; 9. corrupt saved progress does not crash
  const { browser, page } = await open('ph'); await page.evaluate(() => { localStorage.setItem('vl.x.ph', '{"phase":"x","trials":5,"prediction":{}}'); window.__vigyan.crash(true); });
  await go(page, '/'); await sleep(200); await go(page, '/lab/ph'); await sleep(800);
  check('a crashing experiment → "hit a problem" card with Back / Demo mode / Try again, app alive', /hit a problem/i.test(await text(page, 'main')) && !!(await page.$('main .btn')));
  await page.evaluate(() => window.__vigyan.crash(false)); await page.click('main .btn.primary'); await sleep(800);
  check('Try again recovers, and corrupt saved progress did not break it', !!(await page.$('.lab-run .stage-wrap canvas')));
  await browser.close();
}
{ // 10. offline: a built-in experiment opens and runs; new chapters say they need the internet
  const t = await launch(); await t.page.goto(`${BASE}/?probe`, { waitUntil: 'load' }); await t.page.waitForSelector('.home');
  // a browser has to have fetched the code first (the APK carries it): open once online, go home, then cut the network
  await go(t.page, '/lab/dice'); await t.page.waitForSelector('.lab-run .stage-wrap canvas'); await go(t.page, '/'); await t.page.waitForSelector('.home'); await t.ctx.setOffline(true); await sleep(300);
  await go(t.page, '/lab/dice'); await t.page.waitForSelector('.lab-run .stage-wrap canvas', { timeout: 8000 }).catch(() => {});
  check('offline: a built-in experiment opens, with the offline note', !!(await t.page.$('.lab-run .stage-wrap canvas')) && /Offline/i.test(await text(t.page, '.lab-run header')), '');
  await t.browser.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all checks passed'); process.exit(failed ? 1 : 0);
