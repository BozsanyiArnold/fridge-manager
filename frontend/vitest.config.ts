import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
})
