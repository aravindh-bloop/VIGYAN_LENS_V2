// DESKTOP PERFORMANCE PROXY, NOT A PHONE MEASUREMENT. Headless Chromium on this computer with a 4x CPU slowdown (CDP) and a
// phone-sized screen; software WebGL. Each experiment runs in its demo mode in a fresh browser (cold cache). Per experiment:
//   open ms        navigation → the AR canvas is on screen (code fetched + scene mounted); (stage) = of which creating the
//                  WebGL context and scene, which is SOFTWARE rendering here and much cheaper on a phone's GPU
//   tap open ms    the way a student opens it: the finger presses the card (this fetches the code), lifts 90 ms later; ms from
//                  lift to the AR canvas. cold open ms is the worst case, with nothing fetched ahead.
//   KB fetched     JavaScript + CSS fetched to open it (decoded bytes), from a cold cache
//   frame ms       the AR stage's own frame time (scene update + render + labels): mean / p95 / max over the window
//   fps            frames drawn per second while measuring
//   long tasks     main-thread tasks over 50 ms during the window (count / longest)
//   heap           JS heap after a forced GC at the start → peak during the window (MB)
// Home page: load → home visible, first paint, long tasks while loading.
//   PW_DIR=/tmp/pw node scripts/browser/perf-proxy.mjs [seconds=8] [id ...]
import { BASE, EXPERIMENTS, launch, pct, sleep } from './common.mjs';
const [secs = '8', ...only] = process.argv.slice(2), ids = only.length ? only : EXPERIMENTS, SECONDS = Number(secs), THROTTLE = Number(process.env.THROTTLE ?? 4);
const initLongTasks = () => { window.__lt = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ entryTypes: ['longtask'] }); } catch {} };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);

async function home() {
  const { browser, ctx, page } = await launch({ throttle: THROTTLE });
  await page.addInitScript(initLongTasks);
  const t0 = Date.now(); await page.goto(`${BASE}/`, { waitUntil: 'commit' }); await page.waitForSelector('.home'); const visible = Date.now() - t0;
  await sleep(1500);
  const r = await page.evaluate(() => ({ fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0), lt: window.__lt.filter((x) => x[1] > 50).length, ltMax: Math.max(0, ...window.__lt.map((x) => x[1])), kb: performance.getEntriesByType('resource').filter((e) => /\.(js|css)/.test(e.name)).reduce((s, e) => s + e.decodedBodySize, 0) / 1024 }));
  await browser.close(); return { visible, ...r };
}
const SUBJECT = { pendulum: 1, magnet: 1, sound: 1, speedtrap: 1, ph: 2, fizz: 2, reactions: 2, pulse: 3, breathing: 3, leaf: 3, clinometer: 4, dice: 4, anglesum: 4 }; // tile number on the home screen
/** Open as a student does: pick the subject, press the card (the press fetches the code), release 90 ms later. Returns ms from release to the AR canvas. */
async function tapOpen(id) {
  const { browser, page } = await launch({ throttle: THROTTLE });
  await page.goto(`${BASE}/?probe`, { waitUntil: 'load' }); await page.waitForSelector('.home'); await page.waitForFunction(() => window.__vigyan); await sleep(1500);
  await page.click(`.home-tile:nth-child(${SUBJECT[id]})`); await sleep(500);
  const ms = await page.evaluate(async (i) => {
    const card = document.querySelector(`[data-id="${i}"]`); card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await new Promise((r) => setTimeout(r, 90));
    const t0 = performance.now(); card.click();
    await new Promise((res) => { const w = setInterval(() => { if (document.querySelector('.lab-run .stage-wrap canvas')) { clearInterval(w); res(); } }, 5); });
    return performance.now() - t0;
  }, id);
  await browser.close(); return ms;
}
async function one(id) {
  const tap = await tapOpen(id);
  const { browser, page } = await launch({ throttle: THROTTLE });
  await page.addInitScript(initLongTasks);
  await page.goto(`${BASE}/?probe`, { waitUntil: 'load' }); await page.waitForSelector('.home'); await page.waitForFunction(() => window.__vigyan);
  await sleep(1200);
  const open = await page.evaluate(async (path) => {
    const t0 = performance.now(), n0 = performance.getEntriesByType('resource').length;
    history.pushState(null, '', path); window.dispatchEvent(new Event('vl:navigate'));
    await new Promise((res) => { const id = setInterval(() => { if (document.querySelector('.lab-run .stage-wrap canvas')) { clearInterval(id); res(); } }, 5); });
    const ms = performance.now() - t0;
    const kb = performance.getEntriesByType('resource').slice(n0).filter((e) => /\.(js|css)/.test(e.name)).reduce((s, e) => s + e.decodedBodySize, 0) / 1024;
    return { ms, kb };
  }, `/lab/${id}`);
  const openCtor = await page.evaluate(() => window.__vigyan.ctorMs());
  await page.evaluate(() => window.__vigyan.setDemo(true));
  for (let i = 0; i < 3; i++) { await page.click('.lab-nav .btn.primary'); await sleep(420); } // learn → predict → setup → measure
  const startBtn = await page.$('.lab-body .btn.primary.big'); if (startBtn) await startBtn.click();
  await sleep(1500);
  await page.evaluate(() => { window.__vigyan.resetFrames(); window.__lt.length = 0; });
  const heap0 = await page.evaluate(() => window.__vigyan.heap()); let peak = heap0;
  for (let i = 0; i < SECONDS * 2; i++) { await sleep(500); peak = Math.max(peak, await page.evaluate(() => (performance.memory?.usedJSHeapSize ?? 0))); }
  const { frameMs, updateMs } = await page.evaluate(() => window.__vigyan.frames()), lt = await page.evaluate(() => window.__lt.filter((x) => x[1] > 50));
  const idle = await page.evaluate(() => window.__vigyan.loops()); const ctor = openCtor;
  await browser.close();
  return { id, open, tap, frames: frameMs.length, fps: frameMs.length / SECONDS, fm: mean(frameMs), f95: pct(frameMs, 95), fmax: Math.max(0, ...frameMs), um: mean(updateMs), lt: lt.length, ltMax: Math.max(0, ...lt.map((x) => x[1])), heap0: heap0 / 1048576, peak: peak / 1048576, loops: idle, ctor };
}
const h = await home();
console.log(`HOME (${THROTTLE}x CPU slowdown): visible ${h.visible} ms after navigation, first paint ${h.fcp} ms, JS+CSS ${h.kb.toFixed(0)} KB, long tasks >50 ms while loading: ${h.lt} (longest ${h.ltMax.toFixed(0)} ms)`);
console.log('experiment    cold open ms  (stage)  tap open ms  KB fetched  fps   frame ms (mean/p95/max)   update ms  long tasks (n / max ms)  heap MB (start → peak)');
const rows = [];
for (const id of ids) { const r = await one(id); rows.push(r); console.log(`${id.padEnd(12)} ${r.open.ms.toFixed(0).padStart(11)}  ${('(' + r.ctor.toFixed(0) + ')').padStart(7)}  ${r.tap.toFixed(0).padStart(10)}  ${r.open.kb.toFixed(0).padStart(9)}  ${r.fps.toFixed(1).padStart(4)}   ${r.fm.toFixed(2).padStart(6)} / ${r.f95.toFixed(2).padStart(6)} / ${r.fmax.toFixed(1).padStart(6)}   ${r.um.toFixed(2).padStart(8)}   ${String(r.lt).padStart(4)} / ${r.ltMax.toFixed(0).padStart(5)}            ${r.heap0.toFixed(1)} → ${r.peak.toFixed(1)}`); }
