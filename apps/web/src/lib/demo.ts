// Demo mode (Settings): bigger text for a screen recording, and the bundled pendulum page is read ahead of time, so
// its lesson opens at once. Only the lesson plan is prepared: every measurement in the experiment is still the phone's
// own sensor data.
import { createLesson } from './api';

const KEY = 'vl.demo';
export const demoMode = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export function setDemoMode(on: boolean) {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* ok */ }
  applyDemoMode();
  if (on) void preloadDemoPage();
}
export function applyDemoMode() { document.documentElement.classList.toggle('demo', demoMode()); }

export const DEMO_PAGE = '/demo/pendulum-page.jpg';
export async function demoPageBlob(): Promise<Blob> { return (await fetch(DEMO_PAGE)).blob(); }

/** Read the demo page once in the background; the plan is then kept on the phone (by image hash) and on the server. */
export async function preloadDemoPage() {
  try { await createLesson(await demoPageBlob(), () => {}); } catch (e) { console.warn('[demo] preload failed', e); }
}

/** The sample-page button: in development builds and in builds made with VITE_DEMO=1 (the debug APK). */
export const DEMO_BUTTON = import.meta.env.DEV || import.meta.env.VITE_DEMO === '1';
