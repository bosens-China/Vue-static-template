import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { compilePage, type StaticDataResolver } from '../../src/index.js'

function createMemResolver(
  files: Record<string, string>,
  dataModules: Record<string, Record<string, unknown>> = {},
): StaticDataResolver {
  return {
    resolveImport(specifier, importer) {
      if (!specifier.startsWith('.')) return null
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(importer), specifier))
      for (const candidate of [base, `${base}.ts`, `${base}.js`, `${base}.json`]) {
        if (candidate in files || candidate in dataModules) return candidate
      }
      return null
    },
    readFile(filePath) {
      const content = files[filePath]
      if (content === undefined) throw new Error(`Missing file: ${filePath}`)
      return content
    },
    async loadStaticData(filePath) {
      if (filePath in dataModules) return dataModules[filePath]!
      throw new Error(`Unexpected Node execution of module: ${filePath}`)
    },
  }
}

describe('diff-review edge-case hardening', () => {
  it('namespaces nested data-c, guards non-JSON ref folding, respects slot v-if, and cascades browser demotion', async () => {
    const resolver = createMemResolver(
      {
        '/src/utils/cfg.ts': '',
        '/src/components/Sw.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const on = ref(false)
function flip() { on.value = !on.value }
</script><template><button @click="flip">{{ on }}</button></template>`,
        '/src/components/Bar.vue': `<script setup lang="ts">
import Sw from './Sw.vue'
</script><template><header><Sw /></header></template>`,
        '/src/components/CondTable.vue': `<script setup lang="ts">
const { show = false } = defineProps<{ show?: boolean }>()
</script><template><table><tbody><slot v-if="show" name="body" /></tbody></table></template>`,
        '/src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { CONFIG, readStorage } from '../utils/cfg'
import Bar from '../components/Bar.vue'
import Sw from '../components/Sw.vue'
import CondTable from '../components/CondTable.vue'
const saved = readStorage()
const fallback = saved || 'light'
const cfg = ref(CONFIG)
const rows = ref(['x'])
function ping() { return fallback + String(cfg.value) }
</script>
<template><main><Bar /><Sw /><CondTable :show="false"><template #body><tr v-for="r in rows"><td>{{ r }}</td></tr></template></CondTable><button @click="ping">go</button></main></template>`,
      },
      {
        '/src/utils/cfg.ts': {
          CONFIG: { format: (n: number) => String(n) },
          readStorage: () => {
            throw new ReferenceError('localStorage is not defined')
          },
        },
      },
    )

    const res = await compilePage({ entryFile: '/src/pages/index.vue', resolver, format: false })
    expect(res.html).toContain('data-c="bar--sw-1"')
    expect(res.html).toContain('data-c="sw-1"')
    expect(res.html).toContain('<tbody></tbody>')

    const pageJs = res.scripts.find((s) => s.fileName === 'assets/js/pages/index.js')!.code
    expect(pageJs).toContain("import { CONFIG, readStorage } from '../utils/cfg.js'")
    expect(pageJs).not.toContain('let cfg = {}')
    expect(pageJs).toContain('const saved = readStorage()')
    expect(pageJs).toMatch(/const fallback = saved \|\| ['"]light['"]/)
  })
})
