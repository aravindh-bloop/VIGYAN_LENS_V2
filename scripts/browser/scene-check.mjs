// AR scene self-check in headless Chromium: every experiment's scene is mounted with simulated data for N seconds
// (default 3), then disposed, and the numbers are printed. Fails if anything is left on the GPU or a render loop stays alive.
//   PW_DIR=/tmp/pw node scripts/browser/scene-check.mjs [seconds] [id ...]
// "update ms" is the scene's own update() on THIS computer's CPU (software rendering): a desktop proxy, not a phone measurement.
import { BASE, launch } from './common.mjs';
const [secs = '3', ...only] = process.argv.slice(2);
const { browser, page, errors } = await launch({ throttle: Number(process.env.THROTTLE ?? 1) });
await page.goto(`${BASE}/?probe`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__vigyan, null, { timeout: 15000 });
const rows = await page.evaluate(([s, o]) => window.__vigyan.selfCheck(Number(s), o.length ? o : undefined), [secs, only]);
console.log('scene         states frames  update ms (mean / p95 / max)   objects geom tex  calls  tris   disposed');
for (const r of rows) console.log(`${r.id.padEnd(13)} ${String(r.states.length).padStart(5)} ${String(r.frames).padStart(6)}  ${r.updateMsMean.toFixed(2).padStart(6)} / ${r.updateMsP95.toFixed(2).padStart(6)} / ${r.updateMsMax.toFixed(2).padStart(6)}    ${String(r.objects).padStart(6)} ${String(r.geometries).padStart(4)} ${String(r.textures).padStart(3)} ${String(r.drawCalls).padStart(6)} ${String(r.triangles).padStart(5)}   ${r.error ? 'ERROR ' + r.error : r.disposedClean ? 'clean' : 'LEAK ' + JSON.stringify(r.leftOnGpu)}`);
console.log('page errors:', [...new Set(errors)].slice(0, 5));
await browser.close();
process.exit(rows.every((r) => r.disposedClean && !r.error) && !errors.length ? 0 : 1);
