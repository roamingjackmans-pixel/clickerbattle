import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// Served at josephjackman.com/games/clickerbattle/ (published by the games repo from this repo's `ready` branch).
const BASE = '/games/clickerbattle/';
// Accounts, friends, cloud saves and the 1v1 room relay are Shoallhell's server (shared accounts, game id `cb`). In
// development it runs on port 3031 (scripts/dev.mjs starts it when C:\dev\Shoallhell is there), proxied under its base.
const SERVER = process.env.SHOALLHELL_SERVER || 'http://localhost:3031';

/** "1.0.12 (68c4b39)": package.json major.minor, commit count, commit. GAME_VERSION overrides it. */
function gameVersion(): string {
  if (process.env.GAME_VERSION) return process.env.GAME_VERSION;
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
  const [major = '1', minor = '0'] = pkg.version.split('.');
  try {
    const git = (...args: string[]): string => execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return `${major}.${minor}.${git('rev-list', '--count', 'HEAD')} (${git('rev-parse', '--short', 'HEAD')})`;
  } catch {
    return pkg.version;
  }
}

export default defineConfig({
  base: BASE,
  define: { __GAME_VERSION__: JSON.stringify(gameVersion()) },
  build: { target: 'es2022', outDir: 'dist', sourcemap: true, assetsInlineLimit: 0 },
  server: {
    port: 5198,
    strictPort: true,
    proxy: {
      '/games/shoallhell/api': { target: SERVER, changeOrigin: true },
      '/games/shoallhell/socket.io': { target: SERVER, ws: true, changeOrigin: true },
    },
  },
  preview: { port: 4198 },
});
