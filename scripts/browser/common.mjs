// Shared helpers for the headless-Chromium checks (leak test, scene self-check, desktop performance proxy).
// playwright-core is NOT a dependency of the project: install it anywhere and point PW_DIR at it, e.g.
//   npm i --prefix /tmp/pw playwright-core && PW_DIR=/tmp/pw node scripts/browser/leak-test.mjs
// Needs the production build served: (cd apps/web && npx vite build && npx vite preview --port 4173).
import { createRequire } from 'node:module';
const require = createRequire((process.env.PW_DIR ?? '/tmp/pw') + '/');
export const { chromium } = require('playwright-core');
export const BASE = process.env.BASE ?? 'http://127.0.0.1:4173';
export const EXPERIMENTS = ['pendulum', 'magnet', 'ph', 'pulse', 'clinometer', 'dice', 'sound', 'speedtrap', 'fizz', 'breathing', 'reactions', 'leaf', 'anglesum'];

export async function launch({ throttle = 1, width = 390, height = 800, grant = true } = {}) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', headless: true,
    args: ['--use-fake-device-for-media-stream', ...(grant ? ['--use-fake-ui-for-media-stream'] : []), '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: grant ? ['camera', 'microphone'] : [] });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  return { browser, ctx, page, cdp, errors };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : NaN; };
