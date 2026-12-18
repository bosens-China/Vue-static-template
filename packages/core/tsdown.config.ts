import { defineConfig } from 'tsdown'

export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      reactivity: 'src/runtime/reactivity.ts',
    },
    format: 'esm',
    platform: 'node',
    target: 'node20.19',
    dts: true,
    fixedExtension: false,
    clean: true,
  },
  {
    entry: ['src/browser.ts'],
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    dts: true,
    fixedExtension: false,
    clean: false,
    publint: true,
  },
])
