import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const pluginRoot = path.resolve(import.meta.dirname, '../../..')

/** Temp project wired to the local plugin, core and TypeScript packages. */
export function createTypecheckProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-tc-parity-'))
  const link = (target: string, at: string): void => {
    fs.mkdirSync(path.dirname(path.join(dir, at)), { recursive: true })
    fs.symlinkSync(target, path.join(dir, at), process.platform === 'win32' ? 'junction' : 'dir')
  }
  link(pluginRoot, 'node_modules/vite-plugin-vue-static')
  link(path.resolve(pluginRoot, '../core'), 'node_modules/@vue-static-template/core')
  link(path.resolve(pluginRoot, '../../node_modules/typescript'), 'node_modules/typescript')
  link(path.resolve(pluginRoot, 'node_modules/@vue/reactivity'), 'node_modules/@vue/reactivity')
  const base: Record<string, string> = {
    'package.json': JSON.stringify({ name: 'tmp-tc-parity', type: 'module' }),
    'tsconfig.json': JSON.stringify({
      compilerOptions: {
        target: 'ES2023',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        lib: ['ES2023', 'DOM', 'DOM.Iterable'],
        strict: true,
        noUnusedLocals: true,
        noUnusedParameters: true,
        noImplicitReturns: true,
        noUncheckedIndexedAccess: true,
        noEmit: true,
        skipLibCheck: true,
      },
      contentMappers: [{ package: 'vite-plugin-vue-static' }],
      include: ['src/**/*.ts', 'src/**/*.d.ts', 'src/**/*.vue', '.vue-static/**/*.d.ts'],
    }),
    'src/env.d.ts': `/// <reference types="vite-plugin-vue-static/client" />\n`,
    'vite.config.ts': `import vueStatic from 'vite-plugin-vue-static'\nexport default { plugins: [vueStatic()] }\n`,
  }
  for (const [rel, content] of Object.entries({ ...base, ...files })) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

/** Shared child components exercised by both the valid and invalid matrices. */
export const SHARED_COMPONENTS: Record<string, string> = {
  // Single-root static components: every standard attribute/event falls through.
  'src/components/FancyButton.vue': `<template><button class="btn"><slot /></button></template>\n`,
  'src/components/LinkBox.vue': `<template><a class="link"><slot /></a></template>\n`,
  'src/components/TextField.vue': `<template><input class="field" /></template>\n`,
  'src/components/Picture.vue': `<template><img class="pic" /></template>\n`,
  'src/components/DataList.vue': `<script setup lang="ts" generic="T extends { id: string }">
export interface DataListOption {
  dense: boolean
}
defineProps<{ items: T[]; options?: DataListOption }>()
defineSlots<{ row(props: { item: T; index: number }): unknown; empty?(props: {}): unknown }>()
</script>
<template>
  <ul>
    <li v-for="(item, index) in items" :key="item.id">
      <slot name="row" :item="item" :index="index" />
    </li>
  </ul>
</template>
`,
  'src/components/InferredSlots.vue': `<script setup lang="ts">
const count: number = 1
const user = { name: 'Ada' }
</script>
<template>
  <section>
    <slot name="cell" :value="count" label-text="Total" />
    <slot :user="user" />
  </section>
</template>
`,
  'src/components/ModelBox.vue': `<script setup lang="ts">
const text = defineModel<string>({ required: true })
const open = defineModel<boolean>('open', { default: false })
const itemCount = defineModel<number>('item-count')
const emit = defineEmits<{ change: [next: number] }>()
function toggle() {
  open.value = !open.value
  emit('change', itemCount.value ?? 0)
}
</script>
<template>
  <div>
    <input v-model="text" />
    <button @click="toggle">{{ open }} {{ itemCount }}</button>
  </div>
</template>
`,
  'node_modules/ext-ui/package.json': JSON.stringify({ name: 'ext-ui', type: 'module' }),
  'node_modules/ext-ui/types.ts': `export interface CardItem {\n  title: string\n}\n`,
  'node_modules/ext-ui/ExtCard.vue': `<script setup lang="ts">
import type { CardItem } from './types'
type Tone = 'info' | 'warn'
defineProps<{ item: CardItem; tone?: Tone }>()
</script>
<template><article>{{ item.title }}</article></template>
`,
}

export interface InvalidCase {
  /** Project-relative file that must report the diagnostic. */
  file: string
  code: string
  /** Substring of the offending source line (used to compute the expected line). */
  marker: string
  message: string
}

function page(imports: string[], script: string, template: string): string {
  const importLines = imports.map((name) =>
    name === 'ExtCard'
      ? `import ExtCard from 'ext-ui/ExtCard.vue'`
      : `import ${name} from '../components/${name}.vue'`,
  )
  return `<script setup lang="ts">\n${[...importLines, script].join('\n')}\n</script>\n<template>\n  ${template}\n</template>\n`
}

const LOG = `function log(value: unknown) {\n  console.log(value)\n}`

/** Patterns the compiler accepts (types are erased) that typecheck must reject precisely. */
export const INVALID_PAGES: Record<string, string> = {
  'src/components/BadOutlet.vue': `<script setup lang="ts">
defineSlots<{ default(props: { n: number }): unknown }>()
</script>
<template>
  <div><slot :n="'x'" /></div>
</template>
`,
  'src/pages/fallthrough-typo.vue': page(['FancyButton'], '', `<FancyButton tpye="submit" />`),
  'src/pages/fallthrough-handler.vue': page(
    ['FancyButton'],
    `function onKey(event: KeyboardEvent) {\n  console.log(event.key)\n}`,
    `<FancyButton @click="onKey" />`,
  ),
  'src/pages/native-handler.vue': page(
    [],
    `function takesNumber(n: number) {\n  console.log(n)\n}`,
    `<button @click="takesNumber">x</button>`,
  ),
  'src/pages/native-event.vue': page([], LOG, `<input @input="log($event.clientX)" />`),
  'src/pages/slot-declared.vue': page(
    ['DataList'],
    `const posts = [{ id: '1' }]`,
    `<DataList :items="posts"><template #row="{ item }">{{ item.nope }}</template></DataList>`,
  ),
  'src/pages/slot-inferred.vue': page(
    ['InferredSlots'],
    '',
    `<InferredSlots><template #cell="{ value }">{{ value.toUpperCase() }}</template></InferredSlots>`,
  ),
  'src/pages/slot-outlet.vue': page(['BadOutlet'], '', `<BadOutlet />`),
  'src/pages/vfor-typed.vue': page(
    [],
    `const posts = [{ id: 1 }]`,
    `<p v-for="(post: string) in posts" :key="post">{{ post }}</p>`,
  ),
  'src/pages/model-type.vue': page(
    ['ModelBox'],
    `import { ref } from 'vite-plugin-vue-static'\nconst text = ref('a')\nconst label = ref('b')`,
    `<ModelBox v-model="text" v-model:open="label" />`,
  ),
  'src/pages/model-required.vue': page(['ModelBox'], '', `<ModelBox />`),
  'src/pages/ext-prop.vue': page(['ExtCard'], '', `<ExtCard :item="{ title: 1 }" />`),
  'src/pages/emit-event.vue': page(
    ['ModelBox'],
    `import { ref } from 'vite-plugin-vue-static'\nconst text = ref('a')\n${LOG}`,
    `<ModelBox v-model="text" @change="log($event.toUpperCase())" />`,
  ),
}

export const INVALID_CASES: InvalidCase[] = [
  { file: 'src/pages/fallthrough-typo.vue', code: 'TS2353', marker: 'tpye', message: '"tpye"' },
  {
    file: 'src/pages/fallthrough-handler.vue',
    code: 'TS2322',
    marker: '@click',
    message: 'KeyboardEvent',
  },
  { file: 'src/pages/native-handler.vue', code: 'TS2345', marker: '@click', message: 'number' },
  { file: 'src/pages/native-event.vue', code: 'TS2339', marker: 'clientX', message: "'clientX'" },
  { file: 'src/pages/slot-declared.vue', code: 'TS2339', marker: 'item.nope', message: "'nope'" },
  {
    file: 'src/pages/slot-inferred.vue',
    code: 'TS2339',
    marker: 'toUpperCase',
    message: "'toUpperCase'",
  },
  { file: 'src/components/BadOutlet.vue', code: 'TS2322', marker: '<slot', message: 'number' },
  { file: 'src/pages/vfor-typed.vue', code: 'TS2322', marker: 'v-for', message: 'string' },
  { file: 'src/pages/model-type.vue', code: 'TS2322', marker: 'v-model:open', message: 'boolean' },
  {
    file: 'src/pages/model-required.vue',
    code: 'TS2345',
    marker: '<ModelBox',
    message: 'modelValue',
  },
  { file: 'src/pages/ext-prop.vue', code: 'TS2322', marker: 'title: 1', message: 'string' },
  {
    file: 'src/pages/emit-event.vue',
    code: 'TS2339',
    marker: 'toUpperCase',
    message: "'toUpperCase'",
  },
]

export const VALID_PAGE = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import ExtCard from 'ext-ui/ExtCard.vue'
import DataList, { type DataListOption } from '../components/DataList.vue'
import FancyButton from '../components/FancyButton.vue'
import InferredSlots from '../components/InferredSlots.vue'
import LinkBox from '../components/LinkBox.vue'
import ModelBox from '../components/ModelBox.vue'
import Picture from '../components/Picture.vue'
import TextField from '../components/TextField.vue'

interface Post {
  id: string
  title: string
}
const posts: Post[] = [{ id: '1', title: 'Hello' }]
const pairs: Array<[string, number]> = [['a', 1]]
const record: Record<string, number> = { a: 1 }
const label = 'Save'
const text = ref('hi')
const isOpen = ref(false)
const count = ref(2)
const options: DataListOption = { dense: true }

function onClick(event: MouseEvent) {
  console.log(event.clientX)
}
function onKey(event: KeyboardEvent) {
  console.log(event.key)
}
function onInput(event: Event) {
  console.log(event.type)
}
function log(value: unknown) {
  console.log(value)
}
</script>
<template>
  <main>
    <FancyButton type="submit" disabled title="t" data-test="x" :aria-label="label" tabindex="0" @click="onClick" @keydown.prevent="onKey($event)" @mouseenter="log($event.relatedTarget)">Go</FancyButton>
    <LinkBox href="/a" target="_blank" rel="noopener" download="a.txt" role="link" />
    <TextField placeholder="Name" name="name" :value="text" autocomplete="off" @input="onInput" @focus="log($event.relatedTarget)" />
    <Picture src="/a.png" alt="A" loading="lazy" width="10" height="10" />
    <ExtCard :item="{ title: 'x' }" tone="warn" />
    <DataList :items="posts" :options="options">
      <template #row="{ item, index }">{{ item.title.toUpperCase() }} {{ index.toFixed(0) }}</template>
    </DataList>
    <InferredSlots>
      <template #cell="{ value, labelText }">{{ value.toFixed(1) }} {{ labelText.toUpperCase() }}</template>
      <template #default="{ user }">{{ user.name }}</template>
    </InferredSlots>
    <InferredSlots v-slot="{ user }">{{ user.name.length }}</InferredSlots>
    <ModelBox v-model="text" v-model:open="isOpen" v-model:item-count="count" @change="log($event.toFixed(0))" />
    <p v-for="({ id, title }, idx) in posts" :key="id">{{ title }} {{ idx + 1 }}</p>
    <p v-for="(post: Post, i: number) in posts" :key="post.id">{{ post.title }} {{ i }}</p>
    <p v-for="[name, value] in pairs" :key="name">{{ name.length + value }}</p>
    <p v-for="(value, key, index) in record" :key="key">{{ value + index }} {{ key.length }}</p>
    <span v-for="n in 3" :key="n">{{ n.toFixed(0) }}</span>
    <input @input="log(($event.target as HTMLInputElement).value)" @keyup="log($event.key)" />
    <button @click="log($event.clientX)">pos</button>
  </main>
</template>
`
