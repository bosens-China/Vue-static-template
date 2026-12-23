import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { typecheckSite } from '../../../src/cli/typecheck.js'

const CLI_BIN = path.resolve(import.meta.dirname, '../../../dist/cli.js')
const tempDirs: string[] = []

function makeTempProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-typecheck-'))
  tempDirs.push(dir)
  fs.mkdirSync(path.join(dir, 'src/pages'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'src/components'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'node_modules/@vue-static-template'), { recursive: true })

  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
  fs.symlinkSync(
    path.resolve(import.meta.dirname, '../../..'),
    path.join(dir, 'node_modules/vite-plugin-vue-static'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(import.meta.dirname, '../../../../core'),
    path.join(dir, 'node_modules/@vue-static-template/core'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(import.meta.dirname, '../../../../../node_modules/typescript'),
    path.join(dir, 'node_modules/typescript'),
    symlinkType,
  )

  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name: 'tmp-tc', type: 'module' }, null, 2),
  )
  fs.writeFileSync(
    path.join(dir, 'tsconfig.json'),
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2023',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          lib: ['ES2023', 'DOM', 'DOM.Iterable'],
          paths: { '@/*': ['./src/*'] },
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        include: ['src/**/*.ts', 'src/**/*.d.ts', 'src/**/*.vue', '.vue-static/**/*.d.ts'],
      },
      null,
      2,
    ),
  )
  fs.writeFileSync(
    path.join(dir, 'src/env.d.ts'),
    `/// <reference types="vite-plugin-vue-static/client" />\n`,
  )
  fs.writeFileSync(
    path.join(dir, 'vite.config.ts'),
    `import vueStatic from 'vite-plugin-vue-static'\nexport default { plugins: [vueStatic()] }\n`,
  )
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('typecheckSite and vue-static typecheck CLI', () => {
  it('passes valid .vue templates, narrowing, v-for, defineModel, generic components, and href()', async () => {
    const root = makeTempProject()
    fs.writeFileSync(path.join(root, 'src/pages/about.vue'), `<template><p>About</p></template>\n`)
    fs.writeFileSync(
      path.join(root, 'src/components/CounterCard.vue'),
      `<script setup lang="ts">
const { label = 'Count', start } = defineProps<{ label?: string; start: number }>()
const emit = defineEmits<{ change: [next: number] }>()
const open = defineModel<boolean>('open', { default: false })
function bump() {
  open.value = !open.value
  emit('change', start + 1)
}
</script>
<template>
  <button @click="bump">{{ label }}: {{ start }} ({{ open }})</button>
</template>
`,
    )
    fs.writeFileSync(
      path.join(root, 'src/components/ListBox.vue'),
      `<script setup lang="ts" generic="T extends { id: string; title: string }">
defineProps<{ items: T[] }>()
</script>
<template>
  <ul>
    <li v-for="item in items" :key="item.id">{{ item.title }}</li>
  </ul>
</template>
`,
    )
    fs.writeFileSync(
      path.join(root, 'src/pages/index.vue'),
      `<script setup lang="ts">
import { href, ref } from 'vite-plugin-vue-static'
import CounterCard from '@/components/CounterCard.vue'
import ListBox from '../components/ListBox.vue'

interface Post {
  id: string
  title: string
}

const isOpen = ref(false)
const user = ref<{ name: string } | null>({ name: 'Ada' })
const posts: Post[] = [{ id: '1', title: 'Hello' }]

function onChange(next: number) {
  console.log(next)
}
</script>
<template>
  <main>
    <a :href="href('/about')">About</a>
    <p v-if="user">{{ user.name }}</p>
    <CounterCard :start="1" v-model:open="isOpen" @change="onChange" />
    <ListBox :items="posts" />
  </main>
</template>
`,
    )

    const res = await typecheckSite({ root })
    expect(res.diagnostics).toEqual([])
    expect(res.ok).toBe(true)
    expect(res.vueFilesChecked).toBe(4)
  }, 15_000)

  it('catches template property typos, child prop mismatches, missing props, and bad href() routes mapped to .vue lines', async () => {
    const root = makeTempProject()
    fs.writeFileSync(
      path.join(root, 'src/components/ChildBtn.vue'),
      `<script setup lang="ts">
defineProps<{ count: number; title: string }>()
const emit = defineEmits<{ pick: [id: number] }>()
</script>
<template><button @click="emit('pick', count)">{{ title }}</button></template>
`,
    )
    fs.writeFileSync(
      path.join(root, 'src/pages/index.vue'),
      `<script setup lang="ts">
import { href, ref } from 'vite-plugin-vue-static'
import ChildBtn from '@/components/ChildBtn.vue'

const user = ref({ name: 'Ada' })
function handlePick(id: string) {
  console.log(id)
}
</script>
<template>
  <p>{{ user.agee }}</p>
  <a :href="href('/not-a-route')">bad link</a>
  <ChildBtn :count="'wrong'" @pick="handlePick" />
</template>
`,
    )

    const res = await typecheckSite({ root })
    expect(res.ok).toBe(false)
    expect(res.errorCount).toBeGreaterThanOrEqual(4)
    const indexDiags = res.diagnostics.filter((d) => d.file.endsWith('index.vue'))
    const joined = indexDiags.map((d) => `${d.line}:${d.message}`).join('\n')
    expect(joined).toContain('11:') // user.agee on line 11
    expect(joined).toContain("Property 'agee' does not exist")
    expect(joined).toContain('12:') // href('/not-a-route') on line 12
    expect(joined).toContain('13:') // ChildBtn prop & emit mismatches on line 13
    for (const d of indexDiags) {
      expect(d.frame).toBeTruthy()
    }

    let failed = false
    try {
      execFileSync(
        process.execPath,
        [CLI_BIN, 'check', '--typecheck', '--root', root, '--format', 'json'],
        { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] },
      )
    } catch {
      failed = true
    }
    expect(failed).toBe(true)
  }, 15_000)

  it('returns non-zero exit code on vue-static check --typecheck when template has TS errors', () => {
    const root = makeTempProject()
    fs.writeFileSync(
      path.join(root, 'src/pages/index.vue'),
      `<script setup lang="ts">\nconst n: number = 1\n</script>\n<template><p>{{ n.toUpperCase() }}</p></template>\n`,
    )
    let exitCode = 0
    let output = ''
    try {
      execFileSync(process.execPath, [CLI_BIN, 'typecheck', '--root', root, '--format', 'json'], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (err) {
      const e = err as { status?: number; stdout?: string; stderr?: string }
      exitCode = e.status ?? 1
      output = `${e.stdout ?? ''}\n${e.stderr ?? ''}`
    }
    expect(exitCode).toBe(1)
    expect(output).toContain('toUpperCase')
    expect(output).toContain('index.vue')
  }, 15_000)

  it('handles noUnusedLocals, partial defineProps destructuring, kebab-case & parameterized component events, and JSONC tsconfig without paths', async () => {
    const root = makeTempProject()
    // Overwrite tsconfig.json without `paths`, using JSONC comments + trailing commas + noUnusedLocals
    fs.writeFileSync(
      path.join(root, 'tsconfig.json'),
      `{
  // JSONC comment should not strip "src/**/*.ts" glob
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "strict": true,
    "noUnusedLocals": true,
    "noEmit": true,
    "skipLibCheck": true,
  },
  "include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.vue", ".vue-static/**/*.d.ts",],
}
`,
    )
    fs.mkdirSync(path.join(root, 'src/utils'), { recursive: true })
    fs.writeFileSync(
      path.join(root, 'src/utils/standalone.ts'),
      `export const broken: number = 'not-a-number'\n`,
    )
    fs.writeFileSync(
      path.join(root, 'src/components/ActionRow.vue'),
      `<script setup lang="ts">
const { label = 'Go' } = defineProps<{ label?: string; items: Array<{ id: number; name: string }>; 'aria-note'?: string }>()
const emit = defineEmits<{ 'item-click': [id: number]; close: [] }>()
function triggerFirst() {
  emit('item-click', 1)
  emit('close')
}
</script>
<template>
  <div>
    <span>{{ label }}: {{ items.length }}</span>
    <button @click="triggerFirst">{{ ariaNote }}</button>
  </div>
</template>
`,
    )
    fs.writeFileSync(
      path.join(root, 'src/pages/index.vue'),
      `<script setup lang="ts">
import { defineAsyncComponent, hydrateOnIdle, usePage } from 'vite-plugin-vue-static'
import ActionRow from '../components/ActionRow.vue'

const page = usePage()
const AsyncRow = defineAsyncComponent({
  loader: () => import('../components/ActionRow.vue'),
  hydrate: hydrateOnIdle(),
})
const rows = [{ id: 1, name: 'One' }]
function onPick(id: number) {
  console.log(page.pathname, id)
}
function onClose() {}
</script>
<template>
  <ActionRow :items="rows" @item-click="onPick(rows[0]!.id)" @close="onClose()" />
  <AsyncRow :items="rows" />
</template>
`,
    )

    const res = await typecheckSite({ root })
    expect(res.ok).toBe(false)
    // Only standalone.ts should fail; ActionRow.vue & index.vue must have zero TS6133/TS2322/TS2304 false positives
    expect(res.diagnostics).toHaveLength(1)
    expect(res.diagnostics[0]!.file).toContain('standalone.ts')
    expect(res.diagnostics[0]!.code).toBe('TS2322')
  }, 15_000)

  it('resolves framework types when only the plugin is installed', async () => {
    const root = makeTempProject()
    fs.rmSync(path.join(root, 'node_modules/@vue-static-template'), { recursive: true })
    fs.writeFileSync(
      path.join(root, 'src/pages/index.vue'),
      `<script setup lang="ts">\nimport { ref } from 'vite-plugin-vue-static'\nconst n = ref(1)\nfunction inc() { n.value++ }\n</script>\n<template><button @click="inc">{{ n.toFixed(1) }}</button></template>\n`,
    )
    const res = await typecheckSite({ root })
    expect(res.diagnostics).toEqual([])
    expect(res.ok).toBe(true)
  }, 15_000)

  it('checks .vue files even when the user tsconfig excludes dot directories', async () => {
    const root = makeTempProject()
    const tsconfigPath = path.join(root, 'tsconfig.json')
    const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf-8')) as Record<string, unknown>
    delete tsconfig.include
    tsconfig.files = ['src/env.d.ts', 'src/listed.ts']
    tsconfig.exclude = ['**/.*/']
    fs.writeFileSync(tsconfigPath, JSON.stringify(tsconfig))
    fs.writeFileSync(path.join(root, 'src/listed.ts'), `export const s: string = 1\n`)
    fs.writeFileSync(
      path.join(root, 'src/pages/index.vue'),
      `<script setup lang="ts">\nconst n: number = 'x'\n</script>\n<template><p>{{ n }}</p></template>\n`,
    )
    const res = await typecheckSite({ root })
    expect(res.ok).toBe(false)
    expect(res.diagnostics.map((d) => path.basename(d.file)).sort()).toEqual([
      'index.vue',
      'listed.ts',
    ])
  }, 15_000)

  it('works with skipLibCheck: false, noUnusedLocals: true, rootDir, and external .vue declarations', async () => {
    const root = makeTempProject()
    const tsconfigPath = path.join(root, 'tsconfig.json')
    const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, 'utf-8')) as {
      compilerOptions: Record<string, unknown>
    }
    tsconfig.compilerOptions.skipLibCheck = false
    tsconfig.compilerOptions.noUnusedLocals = true
    tsconfig.compilerOptions.rootDir = './src'
    tsconfig.compilerOptions.composite = true
    fs.writeFileSync(tsconfigPath, JSON.stringify(tsconfig))

    fs.mkdirSync(path.join(root, 'node_modules/ext-ui'), { recursive: true })
    fs.writeFileSync(
      path.join(root, 'node_modules/ext-ui/package.json'),
      JSON.stringify({ name: 'ext-ui', type: 'module' }),
    )
    fs.writeFileSync(
      path.join(root, 'node_modules/ext-ui/ExtTable.vue'),
      `<script setup lang="ts" generic="T extends { id: string }">
type UnusedSlotHelper = { row: T }
defineProps<{ rows: T[]; count: number }>()
</script>
<template><div /></template>
`,
    )
    fs.writeFileSync(
      path.join(root, 'src/pages/index.vue'),
      `<script setup lang="ts">
import ExtTable from 'ext-ui/ExtTable.vue'
const rows = [{ id: '1' }]
</script>
<template><ExtTable :rows="rows" :count="1" /></template>
`,
    )
    const res = await typecheckSite({ root })
    expect(res.diagnostics).toEqual([])
    expect(res.ok).toBe(true)
  }, 15_000)
})
