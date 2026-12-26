import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'fast',
          include: [
            'tests/**/*.test.ts',
            'packages/core/tests/**/*.test.ts',
            'packages/node/tests/**/*.test.ts',
            'packages/markdown/tests/**/*.test.ts',
            'packages/create-vue-static/tests/**/*.test.ts',
            'packages/vite-plugin/tests/**/*.test.ts',
          ],
          environment: 'node',
          isolate: false,
        },
      },
      {
        test: {
          name: 'isolated',
          include: ['packages/lulu/tests/**/*.test.ts', 'packages/use/tests/**/*.test.ts'],
          environment: 'node',
          isolate: true,
        },
      },
    ],
  },
})
