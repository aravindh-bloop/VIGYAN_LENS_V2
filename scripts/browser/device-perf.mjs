// REAL-PHONE performance run over USB: drives the debug app's WebView through Chrome DevTools (adb forward), runs every
// experiment in its demo mode for N seconds, and reads the phone's own graphics statistics (dumpsys gfxinfo: janky frames,
// frame-time percentiles of what Android actually drew), plus the AR stage's own frame time, long tasks and JS heap.
//   adb forward tcp:9222 localabstract:webview_devtools_remote_$(adb shell pidof in.vigyanlens.app)
//   PW_DIR=/tmp/pw node scripts/browser/device-perf.mjs [seconds=8] [id ...]
// Needs the app open and the screen on. Sensors are simulated (demo mode), so this measures drawing and maths, not sensors.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { EXPERIMENTS } from './common.mjs';
const { chromium } = createRequire((process.env.PW_DIR ?? '/tmp/pw') + '/')('playwright-core');
const [secs = '8', ...only] = process.argv.slice(2), ids = only.length ? only : EXPERIMENTS, S = Number(secs), PKG = 'in.vigyanlens.app';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync(process.env.ADB ?? 'adb', a, { encoding: 'utf8' });
const pick = (txt, re) => Number((re.exec(txt) ?? [])[1] ?? NaN);
const browser = await chromium.connectOverCDP('http://127.0.0.1:9222'), page = browser.contexts()[0].pages()[0];
await page.goto('https://localhost/?probe', { waitUntil: 'load' }); await page.waitForFunction(() => window.__vigyan);
const model = adb('shell', 'getprop', 'ro.product.model').trim(), battery0 = adb('shell', 'dumpsys', 'battery');
console.log(`phone ${model}, ${S} s per experiment, demo mode (simulated sensors)`);
console.log('experiment    janky frames %   gfx frame ms p50/p90/p99    AR frame ms mean/p95    fps   long tasks   JS heap MB start→peak   app CPU % (top, 100 = one core)');
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : NaN; };
for (const id of ids) {
  await page.evaluate(() => { history.pushState(null, '', '/'); window.dispatchEvent(new Event('vl:navigate')); }); await sleep(600);
  await page.evaluate((i) => localStorage.removeItem('vl.x.' + i), id); // start from the first phase, not where the last run stopped
  await page.evaluate((p) => { history.pushState(null, '', p); window.dispatchEvent(new Event('vl:navigate')); }, `/lab/${id}`);
  await page.waitForSelector('.lab-run .stage-wrap canvas'); await page.evaluate(() => window.__vigyan.setDemo(true));
  for (let i = 0; i < 3; i++) { await page.click('.lab-nav .btn.primary'); await sleep(450); }
  const start = await page.$('.lab-body .btn.primary.big'); if (start) await start.click(); await sleep(1500);
  await page.evaluate(() => { window.__vigyan.resetFrames(); window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ entryTypes: ['longtask'] }); });
  adb('shell', 'dumpsys', 'gfxinfo', PKG, 'reset'); const w0 = Date.now(); const heap0 = await page.evaluate(() => performance.memory.usedJSHeapSize); let peak = heap0;
  const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0]; let cpu = [];
  for (let i = 0; i < S * 2; i++) { await sleep(500); peak = Math.max(peak, await page.evaluate(() => performance.memory.usedJSHeapSize)); if (i % 4 === 3) { const t = adb('shell', 'top', '-b', '-n', '1', '-p', pid); const l = t.split('\n').find((x) => x.trim().startsWith(pid)); if (l) cpu.push(Number(l.trim().split(/\s+/)[8])); } }
  const elapsed = (Date.now() - w0) / 1000; const g = adb('shell', 'dumpsys', 'gfxinfo', PKG), { frameMs, } = await page.evaluate(() => window.__vigyan.frames()), lt = await page.evaluate(() => window.__lt.filter((d) => d > 50));
  console.log(`${id.padEnd(12)} ${pick(g, /Janky frames: \d+ \(([\d.]+)%\)/).toFixed(1).padStart(10)}      ${pick(g, /50th percentile: (\d+)ms/)}/${pick(g, /90th percentile: (\d+)ms/)}/${pick(g, /99th percentile: (\d+)ms/)}              ${(frameMs.reduce((a, b) => a + b, 0) / (frameMs.length || 1)).toFixed(2)}/${pct(frameMs, 95).toFixed(2)}      ${(frameMs.length / elapsed).toFixed(1).padStart(5)}   ${String(lt.length).padStart(5)}        ${(heap0 / 1048576).toFixed(1)}→${(peak / 1048576).toFixed(1)}            ${(cpu.reduce((a, b) => a + b, 0) / (cpu.length || 1)).toFixed(0)}`);
}
const battery1 = adb('shell', 'dumpsys', 'battery'), t = (b) => pick(b, /temperature: (\d+)/) / 10;
console.log(`battery temperature ${t(battery0)} → ${t(battery1)} °C, level ${pick(battery0, /level: (\d+)/)} → ${pick(battery1, /level: (\d+)/)} % (the phone is on USB power: level is not a drain measurement)`);
await browser.close();
