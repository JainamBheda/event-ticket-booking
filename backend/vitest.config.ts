import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // Process entry points are exercised manually, not by the test suite.
      exclude: ['src/server.ts', 'src/db/seed.ts', 'src/db/importEvents.ts'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
