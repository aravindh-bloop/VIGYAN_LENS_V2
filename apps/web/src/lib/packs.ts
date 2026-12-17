// AR packs on the phone: fetch an experiment's files from the server the first time it is opened, check each file's
// SHA-256, keep them in Cache Storage (keyed by pack id + hash, so a cached file is valid by construction), and use the
// cache afterwards, which is what makes the experiment work offline after the first open.
// If the pack is neither cached nor downloadable, openPack() answers null and the caller uses its built-in basic version.
import { manifestProblems, type PackManifest } from '@vigyan/shared';
import { apiUrl } from './config';

export type PackProgress = { loaded: number; total: number; file: string };
export type CacheLike = { match(key: string): Promise<Response | undefined>; put(key: string, res: Response): Promise<void>; delete(key: string): Promise<boolean>; keys(): Promise<string[]> };
export type PackDeps = {
  fetch: (path: string, signal?: AbortSignal) => Promise<Response>;
  cache: CacheLike;
  kv: { get(k: string): string | null; set(k: string, v: string): void };
  sha256: (buf: ArrayBuffer) => Promise<string>;
};
export type PackStatus = 'cached' | 'downloaded';
export type Pack = { manifest: PackManifest; status: PackStatus; blob(name: string): Promise<Blob>; text(name: string): Promise<string>; json<T>(name: string): Promise<T>; url(name: string): Promise<string>; dispose(): void };

/** The type a cached file is served with (a .wasm must be application/wasm for streaming compilation). */
const mimeOf = (name: string) => /\.wasm$/i.test(name) ? 'application/wasm' : /\.js$/i.test(name) ? 'text/javascript' : /\.json$/i.test(name) ? 'application/json' : 'application/octet-stream';
const prefix = (id: string) => `/__pack/${id}/`;
const keyOf = (id: string, sha: string, name: string) => `${prefix(id)}${sha}/${name}`;

export function browserDeps(): PackDeps {
  let cachePromise: Promise<Cache> | null = null;
  const open = () => (cachePromise ??= caches.open('vigyan-packs'));
  return {
    fetch: (path, signal) => fetch(apiUrl(path), { signal }),
    cache: {
      async match(k) { return (await open()).match(k); },
      async put(k, r) { await (await open()).put(k, r); },
      async delete(k) { return (await open()).delete(k); },
      async keys() { return (await (await open()).keys()).map((r) => new URL(r.url).pathname); },
    },
    kv: { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ok */ } } },
    sha256: async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join(''),
  };
}

async function manifestFor(id: string, d: PackDeps, signal?: AbortSignal): Promise<PackManifest | null> {
  const kept = () => { try { const m = JSON.parse(d.kv.get(`vl.pack.${id}`) ?? 'null'); return m && manifestProblems(m).length === 0 ? (m as PackManifest) : null; } catch { return null; } };
  try {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000);
    signal?.addEventListener('abort', () => ac.abort());
    const res = await d.fetch(`/api/packs/${id}/manifest.json`, ac.signal).finally(() => clearTimeout(t));
    if (!res.ok) return kept();
    const m = await res.json();
    if (manifestProblems(m).length || m.id !== id) return kept();
    d.kv.set(`vl.pack.${id}`, JSON.stringify(m));
    return m as PackManifest;
  } catch { return kept(); }
}

/** Is every file of the pack (as last known) in the cache? For a "works offline" label; never touches the network. */
export async function packCached(id: string, d: PackDeps = browserDeps()): Promise<boolean> {
  try {
    const m = JSON.parse(d.kv.get(`vl.pack.${id}`) ?? 'null') as PackManifest | null;
    if (!m || manifestProblems(m).length) return false;
    for (const f of m.files) if (!(await d.cache.match(keyOf(id, f.sha256, f.name)))) return false;
    return true;
  } catch { return false; }
}

/** Open a pack: cached, else downloaded (with progress), else null. Never throws. */
export async function openPack(id: string, o: { onProgress?: (p: PackProgress) => void; signal?: AbortSignal; deps?: PackDeps } = {}): Promise<Pack | null> {
  const d = o.deps ?? browserDeps();
  try {
    const m = await manifestFor(id, d, o.signal);
    if (!m) return null;
    const missing: typeof m.files = [];
    for (const f of m.files) if (!(await d.cache.match(keyOf(id, f.sha256, f.name)))) missing.push(f);
    let status: PackStatus = 'cached';
    if (missing.length) {
      status = 'downloaded';
      const total = missing.reduce((s, f) => s + f.bytes, 0); let done = 0;
      for (const f of missing) {
        const res = await d.fetch(`/api/packs/${id}/${f.sha256}/${f.name}`, o.signal);
        if (!res.ok || !res.body) return null;
        const reader = res.body.getReader(), chunks: Uint8Array[] = []; let got = 0;
        for (;;) { const r = await reader.read(); if (r.done) break; chunks.push(r.value); got += r.value.length; o.onProgress?.({ loaded: done + got, total, file: f.name }); }
        const buf = new Uint8Array(got); let off = 0; for (const c of chunks) { buf.set(c, off); off += c.length; }
        if (got !== f.bytes || (await d.sha256(buf.buffer)) !== f.sha256) return null; // damaged or tampered: never kept
        await d.cache.put(keyOf(id, f.sha256, f.name), new Response(buf, { headers: { 'content-type': mimeOf(f.name) } }));
        done += f.bytes;
      }
      // drop files of older versions of this pack
      const keep = new Set(m.files.map((f) => keyOf(id, f.sha256, f.name)));
      for (const k of await d.cache.keys()) if (k.startsWith(prefix(id)) && !keep.has(k)) await d.cache.delete(k);
    }
    const urls = new Map<string, string>();
    const file = (name: string) => { const f = m.files.find((x) => x.name === name); if (!f) throw new Error(`pack ${id} has no ${name}`); return f; };
    const blob = async (name: string) => { const f = file(name), r = await d.cache.match(keyOf(id, f.sha256, f.name)); if (!r) throw new Error(`${name} is not in the cache`); return r.blob(); };
    return {
      manifest: m, status, blob,
      text: async (n) => (await blob(n)).text(), json: async <T,>(n: string) => JSON.parse(await (await blob(n)).text()) as T,
      url: async (n) => { let u = urls.get(n); if (!u) { u = URL.createObjectURL(await blob(n)); urls.set(n, u); } return u; },
      dispose: () => { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); },
    };
  } catch (e) { console.warn(`[packs] ${id} unavailable`, e); return null; }
}
