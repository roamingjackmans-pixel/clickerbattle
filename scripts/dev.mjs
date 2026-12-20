// npm run dev: Shoallhell's server (accounts, friends, cloud saves) on :3031 when C:\dev\Shoallhell is next door, and
// Vite on :5198. Without the server the game still runs: it just plays offline.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const dir = process.env.SHOALLHELL_DIR || path.resolve('..', 'Shoallhell');
const port = process.env.SHOALLHELL_PORT || '3031';
const kids = [];
if (existsSync(path.join(dir, 'server', 'index.js'))) {
  kids.push(spawn(process.execPath, ['server/index.js'], { cwd: dir, env: { ...process.env, PORT: port }, stdio: 'inherit' }));
  console.log(`Shoallhell server on :${port} (from ${dir})`);
} else console.warn(`No Shoallhell server at ${dir}: accounts and cloud saves are off, the game still plays offline.`);
kids.push(spawn('npx vite', { shell: true, stdio: 'inherit' }));
const stop = () => kids.forEach((k) => k.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
