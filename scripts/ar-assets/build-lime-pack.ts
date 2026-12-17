// Builds the "lime-lab" AR pack: apps/server/packs/lime-lab/recipes.json (minified, deterministic).
//   cd apps/server && pnpm exec tsx ../../scripts/ar-assets/build-lime-pack.ts
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fullRecipes } from './recipes';
import { recipeProblems } from '../../apps/web/src/lime/scene/recipes';

const r = fullRecipes(), problems = recipeProblems(r);
if (problems.length) { console.error('invalid recipes:', problems); process.exit(1); }
const out = path.resolve(import.meta.dirname, '../../apps/server/packs/lime-lab');
fs.mkdirSync(out, { recursive: true });
const json = JSON.stringify(r);
fs.writeFileSync(path.join(out, 'recipes.json'), json);
console.log(`recipes.json: ${json.length} bytes, ${zlib.brotliCompressSync(json).length} bytes brotli, ${zlib.gzipSync(json, { level: 9 }).length} bytes gzip`);
