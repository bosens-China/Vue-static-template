import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    reactivity: 'src/reactivity/index.ts',
    cli: 'src/cli/index.ts',
    oxlint: 'src/oxlint/index.ts',
    tools: 'src/tools/index.ts',
    'content-mapper': 'src/content-mapper/server.ts',
  },
  format: 'esm',
  platform: 'node',
  target: 'node20.19',
  dts: true,
  fixedExtension: false,
  clean: true,
  publint: true,
})
