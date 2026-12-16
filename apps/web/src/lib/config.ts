// Where the server is. The web build served by the server itself talks to its own origin. The Android app carries its
// own copy of the web build, so it has the deployed server's address built in (VITE_API_BASE at build time overrides
// it, e.g. a laptop for testing). The keys stay on the server; the app only knows its address.
import { Capacitor } from '@capacitor/core';

export const DEFAULT_SERVER = 'https://vigyan-lens-yce9.onrender.com';
const BASE = (import.meta.env.VITE_API_BASE || (Capacitor.isNativePlatform() ? DEFAULT_SERVER : '')).trim().replace(/\/+$/, '');

export function apiBase(): string { return BASE; }
/** A URL on the server, for fetch. */
export const apiUrl = (p: string) => `${apiBase()}${p}`;
/** A WebSocket URL on the server. */
export function wsUrl(p: string): string {
  const base = apiBase();
  if (base) return base.replace(/^http/, 'ws') + p;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${p}`;
}
/** A file URL the server returned (it may be relative to the server). */
export const fileUrl = (u: string | undefined) => (!u ? '' : /^(https?:|blob:|data:)/.test(u) ? u : apiUrl(u));
