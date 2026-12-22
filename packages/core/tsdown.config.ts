import { defineConfig } from 'tsdown'

function externalizeReactivity(targetId: string) {
  return {
    name: 'externalize-core-reactivity',
    resolveId(id: string, importer: string | undefined) {
      if (
        importer &&
        !/\.d\.[cm]?ts$/.test(importer) &&
        (id === './runtime/reactivity.js' || id === '../runtime/reactivity.js')
      ) {
        return { id: targetId, external: true }
      }
      return null
    },
  }
}

export default defineConfig([
  {
    entry: {
      reactivity: 'src/runtime/reactivity.ts',
      dom: 'src/runtime/dom/index.ts',
    },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    dts: true,
    fixedExtension: false,
    clean: true,
  },
  {
    entry: {
      index: 'src/index.ts',
    },
    format: 'esm',
    platform: 'node',
    target: 'node20.19',
    dts: true,
    fixedExtension: false,
    clean: false,
    plugins: [externalizeReactivity('./reactivity.js')],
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
    plugins: [externalizeReactivity('@vue-static-template/core/reactivity')],
  },
])
