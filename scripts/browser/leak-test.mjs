// Leak test: opens and closes every experiment N times (default 30) in headless Chromium, using the app's own navigation,
// with the sensors in the demo mode. After each experiment it checks that no AR stage, render loop or sensor is left alive
// and that the JS heap (after a forced garbage collection, counted from the 10th cycle on) has not grown beyond a small
// allowance. A heap-snapshot diff of 40 cycles (2026-12-17) showed the growth before warm-up is V8 compiled code and browser
// timing entries, not application objects.
//   PW_DIR=/tmp/pw node scripts/browser/leak-test.mjs [cycles] [id ...]
import { BASE, EXPERIMENTS, launch, sleep } from './common.mjs';
const [cycles = '30', ...only] = process.argv.slice(2), ids = only.length ? only : EXPERIMENTS, N = Number(cycles), ALLOW_MB = Number(process.env.HEAP_ALLOW_MB ?? 3);
const { browser, page, errors } = await launch();
await page.goto(`${BASE}/lab/magnet?probe`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__vigyan, null, { timeout: 15000 });
const go = (path) => page.evaluate((p) => { history.pushState(null, '', p); window.dispatchEvent(new Event('vl:navigate')); }, path);
await go('/'); await page.waitForSelector('.home');
const counts = () => page.evaluate(() => ({ stages: window.__vigyan.stages(), loops: window.__vigyan.loops(), sensors: window.__vigyan.sensors(), heap: window.__vigyan.heap() }));
let bad = 0;
console.log('experiment    cycles  stages loops sensors  heap start → end (MB)');
for (const id of ids) {
  let first = 0;
  for (let i = 0; i < N; i++) {
    await go(`/lab/${id}`); await page.waitForSelector('.lab-run .stage-wrap canvas', { timeout: 15000 });
    await page.evaluate(() => { const b = document.querySelector('.switch input'); void b; });
    await sleep(120); // let the scene draw a few frames
    await go('/'); await page.waitForSelector('.home'); await sleep(40);
    if (i === 9) first = (await counts()).heap; // after warm-up: chunks loaded, caches filled, V8 has compiled the hot code
  }
  await sleep(300);
  const c = await counts(), grow = (c.heap - first) / 1048576;
  const ok = c.stages === 0 && c.loops === 0 && c.sensors === 0 && grow < ALLOW_MB; if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${id.padEnd(11)} ${String(N).padStart(5)}   ${String(c.stages).padStart(5)} ${String(c.loops).padStart(5)} ${String(c.sensors).padStart(7)}   ${(first / 1048576).toFixed(1)} → ${(c.heap / 1048576).toFixed(1)}  (${grow >= 0 ? '+' : ''}${grow.toFixed(1)})`);
}
console.log('page errors:', [...new Set(errors)].slice(0, 5));
await browser.close(); process.exit(bad || errors.length ? 1 : 0);
