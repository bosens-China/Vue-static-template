import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { VueStaticCompileError, compileFile } from '../../src/index.js'

const tempDirs: string[] = []

function createFixture(files: Record<string, string>): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-imports-')))
  tempDirs.push(dir)
  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(dir, relPath)
    fs.mkdirSync(path.dirname(absPath), { recursive: true })
    fs.writeFileSync(absPath, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('@vue-static-template/node import.meta destructuring, dynamic import(), and local module hardening', () => {
  it('supports destructured, bracket-accessed, and dot-accessed import.meta plus dynamic import() in .ts static data', async () => {
    const rootDir = createFixture({
      'package.json': JSON.stringify({ name: 'meta-dyn-test', type: 'module' }),
      'node_modules/mini-pkg/package.json': JSON.stringify({
        name: 'mini-pkg',
        type: 'module',
        exports: { '.': './index.js' },
      }),
      'node_modules/mini-pkg/index.js': `export const label = 'mini-ok'\n`,
      'src/data/lazy.ts': `export const lazyText = 'lazy-ts'\n`,
      'src/data/meta-check.ts': `#!/usr/bin/env node
const { dirname, filename, url } = import.meta
const bracketDir = import.meta['dirname']
const dotFile = import.meta.filename
const lazyLocal = await import('./lazy')
const lazyPkg = await import(\`mini-pkg\`)
if (false) {
  await import('./never' + '-loaded')
}
export const info = {
  dirname,
  filename,
  url,
  bracketMatches: bracketDir === dirname,
  dotMatches: dotFile === filename,
  lazy: \`\${lazyLocal.lazyText}:\${lazyPkg.label}\`,
}
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { info } from '@/data/meta-check'
</script>
<template>
  <div>
    <p class="dir">{{ info.dirname }}</p>
    <p class="file">{{ info.filename }}</p>
    <p class="url">{{ info.url }}</p>
    <p class="flags">{{ info.bracketMatches }}-{{ info.dotMatches }}</p>
    <p class="lazy">{{ info.lazy }}</p>
  </div>
</template>
`,
    })

    const expectedFile = path.join(rootDir, 'src/data/meta-check.ts')
    const res = await compileFile('src/pages/index.vue', { rootDir, format: false })

    expect(res.html).toContain(`<p class="dir">${path.dirname(expectedFile)}</p>`)
    expect(res.html).toContain(`<p class="file">${expectedFile}</p>`)
    expect(res.html).toContain(`<p class="url">${pathToFileURL(expectedFile).href}</p>`)
    expect(res.html).toContain('<p class="flags">true-true</p>')
    expect(res.html).toContain('<p class="lazy">lazy-ts:mini-ok</p>')
    expect(res.usedFiles).toContain(path.join(rootDir, 'src/data/lazy.ts'))
  })

  it('rewrites dynamic import() in composables and browser scripts, and supports .json + static assets in composables', async () => {
    const rootDir = createFixture({
      'src/assets/icon.svg': '<svg xmlns="http://www.w3.org/2000/svg"><circle r="2"/></svg>',
      'src/data/labels.json': JSON.stringify({ ready: 'Ready!', count: 3 }),
      'src/utils/lazyFmt.ts': `export function formatMsg(v: string): string { return '[' + v + ']' }\n`,
      'src/composables/useWidget.ts': `import { ref } from '@vue-static-template/core/browser'
import labels, { ready } from '../data/labels.json'
import iconUri from '../assets/icon.svg'

export function useWidget() {
  const status = ref(\`\${ready}:\${labels.count}:\${iconUri.slice(0, 15)}\`)
  async function trigger() {
    const [{ formatMsg }, confetti] = await Promise.all([
      import('../utils/lazyFmt'),
      import('canvas-confetti'),
    ])
    status.value = formatMsg(String(Boolean(confetti)))
  }
  return { status, trigger }
}
`,
      'src/pages/widget.vue': `<script setup lang="ts">
import { useWidget } from '../composables/useWidget'
const { status, trigger } = useWidget()
async function ping() {
  await import('analytics-sdk')
  await import('../composables/useWidget')
  await trigger()
}
</script>
<template><button type="button" @click="ping">{{ status }}</button></template>
`,
    })

    const res = await compileFile('src/pages/widget.vue', {
      rootDir,
      pagePrefix: 'widget',
      resolveImport: (pkg) => `https://esm.sh/${pkg}`,
    })

    expect(res.npmImports).toContain('@vue-static-template/core/reactivity')
    expect(res.npmImports).toContain('canvas-confetti')
    expect(res.npmImports).toContain('analytics-sdk')

    const widgetComposable = res.files['assets/js/composables/use-widget.js'] ?? ''
    expect(widgetComposable).toContain("from 'https://esm.sh/@vue-static-template/core/reactivity'")
    expect(widgetComposable).toContain("import('./lazy-fmt.js')")
    expect(widgetComposable).toContain("import('https://esm.sh/canvas-confetti')")

    const labelsModule = res.files['assets/js/composables/labels.js'] ?? ''
    expect(labelsModule).toContain('export default __data')
    expect(labelsModule).toContain('export const ready = __data["ready"]')

    const iconModule = res.files['assets/js/composables/icon.js'] ?? ''
    expect(iconModule).toContain('data:image/svg+xml;base64,')

    const pageJs = res.files['assets/js/pages/widget.js'] ?? ''
    expect(pageJs).toContain("import('https://esm.sh/analytics-sdk')")
    expect(pageJs).toContain("import('../composables/use-widget.js')")
    expect(Object.keys(res.files).filter((k) => k.includes('use-widget'))).toEqual([
      'assets/js/composables/use-widget.js',
    ])

    expect(res.usedFiles).toContain(path.join(rootDir, 'src/data/labels.json'))
    expect(res.usedFiles).toContain(path.join(rootDir, 'src/assets/icon.svg'))
    expect(res.usedFiles).toContain(path.join(rootDir, 'src/utils/lazyFmt.ts'))
  })

  it('throws VueStaticCompileError for syntax errors, CSS imports, core/browser macro imports, and missing ./,@/,# local modules', async () => {
    const rootDir = createFixture({
      'src/styles/app.css': `.x { color: red; }`,
      'src/composables/useSyntaxErr.ts': `import { ref } from '@vue-static-template/node'\nexport function useSyntaxErr() { const x = (; return { x: ref(0) } }\n`,
      'src/composables/useCssImport.ts': `import { ref } from '@vue-static-template/node'\nimport '../styles/app.css'\nexport function useCssImport() { return { x: ref(0) } }\n`,
      'src/composables/useBrowserMacro.ts': `import { ref, useId } from '@vue-static-template/core/browser'\nexport function useBrowserMacro() { return { x: ref(useId()) } }\n`,
      'src/composables/useMissingAt.ts': `import { ref } from '@vue-static-template/node'\nimport { nope } from '@/missing-mod'\nexport function useMissingAt() { return { x: ref(nope) } }\n`,
      'src/composables/useMissingHash.ts': `import { ref } from '@vue-static-template/node'\nimport { nope } from '#missing-mod'\nexport function useMissingHash() { return { x: ref(nope) } }\n`,
      'src/composables/useMissingRel.ts': `import { ref } from '@vue-static-template/node'\nimport { nope } from './does-not-exist'\nexport function useMissingRel() { return { x: ref(nope) } }\n`,
      'src/pages/syntax.vue': `<script setup lang="ts">\nimport { useSyntaxErr } from '../composables/useSyntaxErr'\nconst { x } = useSyntaxErr()\n</script>\n<template><p>{{ x }}</p></template>\n`,
      'src/pages/css.vue': `<script setup lang="ts">\nimport { useCssImport } from '../composables/useCssImport'\nconst { x } = useCssImport()\n</script>\n<template><p>{{ x }}</p></template>\n`,
      'src/pages/macro.vue': `<script setup lang="ts">\nimport { useBrowserMacro } from '../composables/useBrowserMacro'\nconst { x } = useBrowserMacro()\n</script>\n<template><p>{{ x }}</p></template>\n`,
      'src/pages/missing-at.vue': `<script setup lang="ts">\nimport { useMissingAt } from '../composables/useMissingAt'\nconst { x } = useMissingAt()\n</script>\n<template><p>{{ x }}</p></template>\n`,
      'src/pages/missing-hash.vue': `<script setup lang="ts">\nimport { useMissingHash } from '../composables/useMissingHash'\nconst { x } = useMissingHash()\n</script>\n<template><p>{{ x }}</p></template>\n`,
      'src/pages/missing-rel.vue': `<script setup lang="ts">\nimport { useMissingRel } from '../composables/useMissingRel'\nconst { x } = useMissingRel()\n</script>\n<template><p>{{ x }}</p></template>\n`,
    })

    const expectCompileErrorCode = async (entry: string, expectedCode: string) => {
      let caught: unknown
      try {
        await compileFile(entry, { rootDir })
      } catch (err) {
        caught = err
      }
      expect(caught).toBeInstanceOf(VueStaticCompileError)
      expect((caught as VueStaticCompileError).diagnostic.code).toBe(expectedCode)
    }

    await expectCompileErrorCode('src/pages/syntax.vue', 'LOCAL_MODULE_SYNTAX_ERROR')
    await expectCompileErrorCode('src/pages/css.vue', 'UNSUPPORTED_LOCAL_CSS_IMPORT')
    await expectCompileErrorCode('src/pages/macro.vue', 'COMPILE_TIME_ONLY_MACRO_IMPORT')
    await expectCompileErrorCode('src/pages/missing-at.vue', 'LOCAL_MODULE_NOT_FOUND')
    await expectCompileErrorCode('src/pages/missing-hash.vue', 'LOCAL_MODULE_NOT_FOUND')
    await expectCompileErrorCode('src/pages/missing-rel.vue', 'LOCAL_MODULE_NOT_FOUND')
  })

  it('resolves dynamic import() relative to nested child components, preserves ?raw queries, and rejects dynamic .vue imports', async () => {
    const rootDir = createFixture({
      'src/components/nested/note.txt': 'raw-child-note',
      'src/components/nested/other.ts': `export const tag = 'from-nested-ts'\n`,
      'src/components/Other.vue': `<template><i>other-comp</i></template>`,
      'src/components/nested/Widget.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
import Other from '../Other.vue'
const out = ref('idle')
async function load() {
  const [mod, rawNote] = await Promise.all([
    import('./other.js'),
    import('./note.txt?raw'),
  ])
  out.value = \`\${mod.tag}:\${rawNote.default}\`
}
</script>
<template><section><Other /><button type="button" @click="load">{{ out }}</button></section></template>`,
      'src/pages/index.vue': `<script setup lang="ts">
import Widget from '../components/nested/Widget.vue'
</script>
<template><main><Widget /></main></template>`,
      'src/pages/bad-dyn-vue.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
const n = ref(0)
async function bad() {
  await import('../components/Other.vue')
  n.value++
}
</script>
<template><button @click="bad">{{ n }}</button></template>`,
    })

    const res = await compileFile('src/pages/index.vue', { rootDir })
    const widgetJs = res.files['assets/js/components/widget.js'] ?? ''
    expect(widgetJs).toContain("import('../utils/other.js')")
    expect(widgetJs).toContain("import('../utils/note.js')")
    expect(res.files['assets/js/utils/other.js']).toContain('from-nested-ts')
    expect(res.files['assets/js/utils/note.js']).toContain('"raw-child-note"')

    await expect(compileFile('src/pages/bad-dyn-vue.vue', { rootDir })).rejects.toMatchObject({
      diagnostic: { code: 'UNSUPPORTED_LOCAL_VUE_IMPORT' },
    })
  })
})
