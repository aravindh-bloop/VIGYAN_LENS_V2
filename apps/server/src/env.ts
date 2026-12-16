// Reads apps/server/.env.local (git ignores it) into process.env. Import this first, before anything reads the environment.
// On a host such as Render there is no file: the same names are set on the service instead.
import fs from 'node:fs';
import path from 'node:path';

const found = [path.resolve('.env.local'), path.resolve('apps/server/.env.local')].find((f) => fs.existsSync(f));
if (found) {
  try { process.loadEnvFile(found); }
  catch (err) { console.warn(`[env] ${found} could not be read: ${(err as Error).message.slice(0, 80)}`); }
}
