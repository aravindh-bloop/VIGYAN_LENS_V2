// Lessons live on the server's own disk: <DATA_DIR>/lessons/<id>/record.json beside the page image, and
// <DATA_DIR>/hashes/<sha256> pointing at the lesson already made from that exact image.
import fs from 'node:fs/promises';
import path from 'node:path';
import type { LessonRecord } from '@vigyan/shared';
import { config } from './config.js';

const clean = (s: string) => s.replace(/[^\w-]/g, '').slice(0, 80) || 'x';
const SUFFIX: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/json': '.json' };
const root = path.resolve(config.dataDir);
const lessonDir = (id: string) => path.join(root, 'lessons', clean(id));
const recordPath = (id: string) => path.join(lessonDir(id), 'record.json');
const hashPath = (hash: string) => path.join(root, 'hashes', clean(hash));

const readText = (file: string) => fs.readFile(file, 'utf8').catch(() => null);

export const store = {
  /** Keep a file beside a lesson. Returns the URL it will be served from. */
  async putFile(id: string, name: string, bytes: Buffer, mime: string): Promise<string> {
    const stem = path.basename(name).replace(/\.\w+$/, '');
    const file = stem + (SUFFIX[mime] ?? '');
    await fs.mkdir(lessonDir(id), { recursive: true });
    await Promise.all([fs.writeFile(path.join(lessonDir(id), file), bytes), fs.writeFile(path.join(lessonDir(id), `${file}.mime`), mime)]);
    return `${config.publicBase}/api/files/${clean(id)}/${file}`;
  },

  async getFile(id: string, name: string): Promise<{ bytes: Buffer; mime: string } | null> {
    const file = path.basename(name);
    if (file.endsWith('.mime') || file === 'record.json') return null;
    try {
      const bytes = await fs.readFile(path.join(lessonDir(id), file));
      return { bytes, mime: (await readText(path.join(lessonDir(id), `${file}.mime`))) ?? 'application/octet-stream' };
    } catch { return null; }
  },

  async putRecord(rec: LessonRecord): Promise<void> {
    await fs.mkdir(lessonDir(rec.id), { recursive: true });
    await fs.writeFile(recordPath(rec.id), JSON.stringify(rec));
  },

  async getRecord(id: string): Promise<LessonRecord | null> {
    const text = await readText(recordPath(id));
    try { return text ? (JSON.parse(text) as LessonRecord) : null; } catch { return null; }
  },

  async patchRecord(id: string, changes: Partial<LessonRecord>): Promise<void> {
    const rec = await this.getRecord(id);
    if (rec) await this.putRecord({ ...rec, ...changes });
  },

  async lessonForHash(hash: string): Promise<string | null> {
    return (await readText(hashPath(hash)))?.trim() || null;
  },

  async rememberHash(hash: string, id: string): Promise<void> {
    await fs.mkdir(path.dirname(hashPath(hash)), { recursive: true });
    await fs.writeFile(hashPath(hash), id);
  },
};
console.log(`[store] lessons are kept in ${root}`);
