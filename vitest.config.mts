import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/int/**/*.int.spec.{ts,tsx}'],
    // DB-backed suites share one local Postgres server and can be slow when
    // Vitest runs files in parallel. Keep assertions strict while allowing
    // enough time for schema pulls and migrations.
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
})
