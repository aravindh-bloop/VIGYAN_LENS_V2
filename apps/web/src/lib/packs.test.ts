// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildManifest, manifestProblems, pickEncoding, packVersion, isCompressible } from '@vigyan/shared';
import { openPack, packCached, type CacheLike, type PackDeps } from './packs';

const sha = async (b: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
const enc = (s: string) => new TextEncoder().encode(s);
async function makePack(files: Record<string, string>) {
  const entries = await Promise.all(Object.entries(files).map(async ([name, text]) => ({ name, bytes: enc(text).length, sha256: await sha(enc(text).buffer as ArrayBuffer) })));
  return { manifest: buildManifest('lab', entries), files };
}
function fakeCache(): CacheLike & { map: Map<string, Response> } {
  const map = new Map<string, Response>();
  return { map, async match(k) { return map.get(k)?.clone(); }, async put(k, r) { map.set(k, r); }, async delete(k) { return map.delete(k); }, async keys() { return [...map.keys()]; } };
}
function deps(server: { manifest: any; files: Record<string, string> } | null, cache = fakeCache(), kv = new Map<string, string>()) {
  const calls: string[] = [];
  const d: PackDeps = {
    cache, sha256: sha, kv: { get: (k) => kv.get(k) ?? null, set: (k, v) => void kv.set(k, v) },
    async fetch(path) {
      calls.push(path);
      if (!server) throw new Error('offline');
      if (path.endsWith('manifest.json')) return new Response(JSON.stringify(server.manifest), { status: 200 });
      const name = path.split('/').pop()!; const body = server.files[name];
      return body === undefined ? new Response('no', { status: 404 }) : new Response(enc(body), { status: 200 });
    },
  };
  return { d, calls, cache, kv };
}

describe('manifest', () => {
  it('version follows the content, and a good manifest has no problems', async () => {
    const p = await makePack({ 'a.json': '{"a":1}', 'b.json': '{"b":2}' });
    expect(manifestProblems(p.manifest)).toEqual([]);
    const q = await makePack({ 'a.json': '{"a":1}', 'b.json': '{"b":3}' });
    expect(packVersion(p.manifest.files)).not.toBe(packVersion(q.manifest.files));
    expect(p.manifest.totalBytes).toBe(14);
  });
  it('catches bad names, bad hashes, wrong totals and a wrong version', async () => {
    const p = await makePack({ 'a.json': 'x' });
    expect(manifestProblems({ ...p.manifest, files: [{ ...p.manifest.files[0]!, name: '../evil' }] }).length).toBeGreaterThan(0);
    expect(manifestProblems({ ...p.manifest, files: [{ ...p.manifest.files[0]!, sha256: 'zz' }] }).length).toBeGreaterThan(0);
    expect(manifestProblems({ ...p.manifest, totalBytes: 99 })).toContain('total does not match');
    expect(manifestProblems({ ...p.manifest, version: '00000000' })).toContain('version does not match the files');
    expect(manifestProblems(null)).toEqual(['not an object']);
  });
  it('picks brotli, then gzip, and leaves incompressible files alone', () => {
    expect(pickEncoding('gzip, deflate, br', true)).toBe('br'); expect(pickEncoding('gzip', true)).toBe('gzip'); expect(pickEncoding('br;q=0, gzip', true)).toBe('gzip');
    expect(pickEncoding('br', false)).toBe('identity'); expect(pickEncoding(undefined, true)).toBe('identity');
    expect(isCompressible('x.wasm')).toBe(true); expect(isCompressible('model.task')).toBe(false);
  });
});

describe('openPack', () => {
  it('downloads once with progress, verifies, caches, then opens from the cache without the files', async () => {
    const server = await makePack({ 'recipes.json': '{"vessels":1}', 'big.json': 'x'.repeat(5000) });
    const t = deps(server); const prog: number[] = [];
    const pack = await openPack('lab', { deps: t.d, onProgress: (p) => prog.push(p.loaded / p.total) });
    expect(pack?.status).toBe('downloaded'); expect(prog.at(-1)).toBeCloseTo(1, 9); expect(t.cache.map.size).toBe(2);
    expect(await pack!.json('recipes.json')).toEqual({ vessels: 1 });
    t.calls.length = 0;
    const again = await openPack('lab', { deps: t.d });
    expect(again?.status).toBe('cached'); expect(t.calls).toEqual(['/api/packs/lab/manifest.json']); // only the manifest
  });
  it('works offline after the first open (manifest kept on the phone)', async () => {
    const server = await makePack({ 'recipes.json': '{"a":1}' }); const first = deps(server);
    await openPack('lab', { deps: first.d });
    const offline = deps(null, first.cache, first.kv);
    expect(await packCached('lab', offline.d)).toBe(true);
    const pack = await openPack('lab', { deps: offline.d });
    expect(pack?.status).toBe('cached'); expect(await pack!.text('recipes.json')).toBe('{"a":1}');
  });
  it('offline on the very first open: null, so the app uses its built-in version', async () => {
    const t = deps(null); expect(await openPack('lab', { deps: t.d })).toBeNull(); expect(await packCached('lab', t.d)).toBe(false);
  });
  it('a file that does not match its hash is refused and never cached', async () => {
    const server = await makePack({ 'recipes.json': '{"a":1}' });
    const tampered = { manifest: server.manifest, files: { 'recipes.json': '{"a":2}' } }; // same length, other content
    const t = deps(tampered); expect(await openPack('lab', { deps: t.d })).toBeNull(); expect(t.cache.map.size).toBe(0);
  });
  it('a wrong size is refused too, and a missing file (404) gives null', async () => {
    const server = await makePack({ 'recipes.json': '{"a":1}' });
    expect(await openPack('lab', { deps: deps({ manifest: server.manifest, files: { 'recipes.json': '{"a":1}extra' } }).d })).toBeNull();
    expect(await openPack('lab', { deps: deps({ manifest: server.manifest, files: {} }).d })).toBeNull();
  });
  it('a damaged manifest falls back to the kept one, or null', async () => {
    const server = await makePack({ 'recipes.json': '{"a":1}' });
    expect(await openPack('lab', { deps: deps({ manifest: { ...server.manifest, totalBytes: 1 }, files: server.files }).d })).toBeNull();
  });
  it('a new version replaces the old files in the cache', async () => {
    const v1 = await makePack({ 'recipes.json': '{"v":1}' }), v2 = await makePack({ 'recipes.json': '{"v":2}' });
    const t = deps(v1); await openPack('lab', { deps: t.d });
    const t2 = deps(v2, t.cache, t.kv); const p = await openPack('lab', { deps: t2.d });
    expect(p?.status).toBe('downloaded'); expect(t.cache.map.size).toBe(1); expect(await p!.json('recipes.json')).toEqual({ v: 2 });
  });
  it('asking for a file the pack does not have throws a clear error', async () => {
    const server = await makePack({ 'recipes.json': '{}' }); const p = await openPack('lab', { deps: deps(server).d });
    await expect(p!.text('nope.json')).rejects.toThrow('no nope.json');
  });
});
