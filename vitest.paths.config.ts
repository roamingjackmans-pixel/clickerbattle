import { defineConfig } from 'vitest/config';

// npm run paths: the path matrix (tests/paths), eight files in parallel, then scripts/paths-report.mjs.
export default defineConfig({
  define: { __GAME_VERSION__: JSON.stringify('sim') },
  test: { include: ['tests/paths/*.test.ts'], environment: 'node', testTimeout: 900_000, maxWorkers: 8, fileParallelism: true },
});
