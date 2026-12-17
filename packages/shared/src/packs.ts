// AR packs: the files one experiment needs (geometry recipes, the hand-tracking runtime), kept on the server and fetched
// once, when that experiment is first opened. A pack has a manifest: its id, a version, and each file's size and SHA-256.
// Files are addressed by their hash (/api/packs/<id>/<sha256>/<name>), so a cached copy is valid by construction and the
// server can say "immutable" for them.
export type PackFile = { name: string; bytes: number; sha256: string };
export type PackManifest = { id: string; version: string; files: PackFile[]; totalBytes: number };

/** A short version for a set of files: 32-bit FNV-1a over "name:sha" lines (sorted), as 8 hex digits. */
export function packVersion(files: PackFile[]): string {
  let h = 0x811c9dc5;
  for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name))) for (const ch of `${f.name}:${f.sha256}\n`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
export function buildManifest(id: string, files: PackFile[]): PackManifest {
  return { id, version: packVersion(files), files: files.map((f) => ({ name: f.name, bytes: f.bytes, sha256: f.sha256 })), totalBytes: files.reduce((s, f) => s + f.bytes, 0) };
}
/** Problems with a manifest a server sent (an empty list means it can be trusted structurally). */
export function manifestProblems(m: unknown): string[] {
  const out: string[] = [], x = m as Partial<PackManifest> | null;
  if (!x || typeof x !== 'object') return ['not an object'];
  if (typeof x.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(x.id)) out.push('bad id');
  if (typeof x.version !== 'string' || !x.version) out.push('no version');
  if (!Array.isArray(x.files) || !x.files.length) out.push('no files');
  else {
    const names = new Set<string>();
    for (const f of x.files) {
      if (!f || typeof f.name !== 'string' || !/^[A-Za-z0-9._-]{1,80}$/.test(f.name)) out.push(`bad file name ${String(f?.name)}`);
      else if (names.has(f.name)) out.push(`duplicate ${f.name}`); else names.add(f.name);
      if (!f || !Number.isInteger(f.bytes) || f.bytes < 0) out.push(`bad size for ${f?.name}`);
      if (!f || typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) out.push(`bad hash for ${f?.name}`);
    }
    if (x.totalBytes !== x.files.reduce((s, f) => s + (f?.bytes ?? 0), 0)) out.push('total does not match');
    if (x.version !== packVersion(x.files)) out.push('version does not match the files');
  }
  return out;
}
export const isCompressible = (name: string) => /\.(json|js|mjs|css|svg|wasm|txt|glb)$/i.test(name);
/** The best content-encoding a client accepts: brotli, then gzip, else none. */
export function pickEncoding(accept: string | undefined | null, compressible: boolean): 'br' | 'gzip' | 'identity' {
  if (!compressible || !accept) return 'identity';
  const ok = new Set<string>();
  for (const part of accept.split(',')) { const [name, ...params] = part.trim().split(';'); const q = params.map((p) => /^\s*q\s*=\s*([\d.]+)/.exec(p)?.[1]).find(Boolean); if (name && (q === undefined || Number(q) > 0)) ok.add(name.trim().toLowerCase()); }
  const has = (e: string) => ok.has(e);
  return has('br') ? 'br' : has('gzip') ? 'gzip' : 'identity';
}
