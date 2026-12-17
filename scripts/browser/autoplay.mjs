// Plays experiments end to end with the Guided Demo Mode (?auto=1) in headless Chromium and reports the phases it
// reached, the time it took, and any page errors. Usage: node scripts/browser/autoplay.mjs [id ...] (default: all)
import { BASE, EXPERIMENTS, launch, sleep } from './common.mjs';
import fs from 'node:fs';
const ids = process.argv.slice(2).length ? process.argv.slice(2) : EXPERIMENTS;
const shots = process.env.SHOTS; if (shots) fs.mkdirSync(shots, { recursive: true });
async function one(id) {
  const { browser, page, errors } = await launch();
  const t0 = Date.now(), seen = new Set(); let record = false;
  await page.goto(`${BASE}/lab/${id}?auto=1`, { waitUntil: 'load' });
  while (Date.now() - t0 < 200000) {
    const dots = await page.$$eval('.dots li', (l) => l.findIndex((x) => x.classList.contains('now'))).catch(() => -1);
    if (dots >= 0 && !seen.has(dots)) { seen.add(dots); if (shots) await page.screenshot({ path: `${shots}/${id}-${dots + 1}.png` }); }
    if (await page.$('.record pre')) { record = true; if (shots) await page.screenshot({ path: `${shots}/${id}-record.png` }); break; }
    if (new URL(page.url()).pathname === '/') break;
    await sleep(500);
  }
  const text = record ? await page.$eval('.record pre', (e) => e.textContent) : '';
  await browser.close();
  return { id, record, phases: seen.size, seconds: Math.round((Date.now() - t0) / 1000), errors: [...new Set(errors)].slice(0, 3), text };
}
const out = [];
for (const id of ids) { const r = await one(id); out.push(r); console.log(`${r.record ? 'OK  ' : 'FAIL'} ${id.padEnd(11)} phases ${r.phases}/9  ${String(r.seconds).padStart(3)} s  ${r.errors.length ? 'ERRORS ' + r.errors.join(' | ') : ''}`); if (r.text) console.log('     ' + r.text.split('\n').slice(0, 4).join('\n     ')); }
process.exit(out.every((r) => r.record && !r.errors.length) ? 0 : 1);
