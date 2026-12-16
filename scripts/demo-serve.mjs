#!/usr/bin/env node
// pnpm demo:serve: start the VIGYAN LENS server on this computer and open an account-less Cloudflare quick tunnel to
// it, then print the https address to paste into the app (Settings → Server address → Save and test).
// The API keys stay on this computer: the tunnel only carries the app's requests to the server.
// cloudflared is used from the PATH; if it is not installed, Cloudflare's official binary is downloaded once into
// ~/.cache/vigyan-lens/ (no account, no sudo). Ctrl+C stops both.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8080);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const server = path.join(root, 'apps/server');

if (!fs.existsSync(path.join(server, '.env.local'))) {
  console.error('apps/server/.env.local is missing. Create it with:\n  GEMINI_API_KEY=...\n  GROQ_API_KEY=...');
  process.exit(1);
}

async function cloudflared() {
  if (spawnSync('cloudflared', ['--version']).status === 0) return 'cloudflared';
  const arch = { x64: 'amd64', arm64: 'arm64', arm: 'arm', ia32: '386' }[os.arch()];
  if (os.platform() !== 'linux' || !arch) {
    console.error('Install cloudflared first: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/');
    process.exit(1);
  }
  const dir = path.join(os.homedir(), '.cache/vigyan-lens'), bin = path.join(dir, 'cloudflared');
  if (!fs.existsSync(bin)) {
    console.log(`Downloading cloudflared (linux-${arch}) from github.com/cloudflare/cloudflared …`);
    fs.mkdirSync(dir, { recursive: true });
    const res = await fetch(`https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${arch}`);
    if (!res.ok) { console.error(`Download failed (${res.status}). Install cloudflared yourself.`); process.exit(1); }
    fs.writeFileSync(bin, Buffer.from(await res.arrayBuffer()), { mode: 0o755 });
  }
  return bin;
}

const kids = [];
const stop = () => { for (const k of kids) { try { k.kill('SIGTERM'); } catch { /* gone */ } } process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);

// 1. the server (the web build is not needed: the app carries its own)
const srv = spawn('pnpm', ['exec', 'tsx', 'src/index.ts'], { cwd: server, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
kids.push(srv);
srv.stdout.on('data', (d) => process.stdout.write(`[server] ${d}`.replace(/\n(?=.)/g, '\n[server] ')));
srv.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));
srv.on('exit', (c) => { console.error(`server stopped (${c})`); stop(); });

// wait until it answers
for (let i = 0; i < 60; i++) {
  try { const r = await fetch(`http://localhost:${PORT}/api/health`); if (r.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}

// 2. the tunnel
const cf = spawn(await cloudflared(), ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], { stdio: ['ignore', 'pipe', 'pipe'] });
kids.push(cf);
let url = '', registered = false, shown = false;
const scan = async (d) => {
  const text = String(d);
  const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(text);
  if (m) url = m[0];
  if (/Registered tunnel connection/i.test(text)) registered = true;
  if (!url || !registered || shown) return;
  shown = true;
  const line = '─'.repeat(url.length + 4);
  console.log(`\n┌${line}┐\n│  ${url}  │\n└${line}┘`);
  console.log('In the app: Settings → Server address → paste this → Save and test.');
  console.log('This address changes every time demo:serve starts. Ctrl+C stops the server and the tunnel.');
  // a brand-new address can take a minute to appear in DNS (this computer's more than the phone's)
  for (let i = 0; i < 20; i++) {
    try { if ((await fetch(`${url}/api/health`)).ok) { console.log('Checked from this computer: the address answers.\n'); return; } } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 3000));
  }
  console.log('This computer cannot reach the address yet (often only its DNS is slow). Try Save and test on the phone.\n');
};
cf.stdout.on('data', scan); cf.stderr.on('data', scan);
cf.on('exit', (c) => { console.error(`cloudflared stopped (${c})`); stop(); });
