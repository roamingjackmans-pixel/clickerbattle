import { defineConfig } from 'vitest/config';

// The headless bot simulators (tests/sim): `npm run balance` plays bot matches across every Law and path and prints
// the pace report. Hard limit: 10 minutes for the whole run (files run in parallel).
export default defineConfig({
  define: { __GAME_VERSION__: JSON.stringify('sim') },
  test: {
    include: ['tests/sim/**/*.test.ts'],
    environment: 'node',
    testTimeout: 600_000,
    hookTimeout: 600_000,
  },
});
