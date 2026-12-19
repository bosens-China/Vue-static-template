import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compileFile, compileSource, createCompiler } from '../src/index.js'

const tempDirs: string[] = []

function createFixture(files: Record<string, string>): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-pkg-')))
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

describe('@vue-static-template/node compilation (compileFile, compileSource, createCompiler)', () => {
  it('returns a clean HTML fragment and asset files when template is omitted', async () => {
    const rootDir = createFixture({
      'src/Card.vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template>
  <article class="card"><h2>{{ title }}</h2></article>
</template>
<style scoped>
.card { border: 1px solid #e2e8f0; padding: 12px; }
</style>
`,
    })

    const result = await compileFile('src/Card.vue', {
      rootDir,
      props: { title: '纯片段模式' },
    })

    expect(result.html).toBe(result.body)
    expect(result.html).not.toContain('<!doctype html>')
    expect(result.html).toContain('<h2>纯片段模式</h2>')
    expect(result.css).toContain('.card')
    expect(result.styles).toHaveLength(1)
    expect(result.scripts).toEqual([])
    expect(result.files['index.html']).toBeUndefined()
    expect(result.files['assets/css/pages/index.css']).toContain('.card')
  })

  it('renders a self-contained email HTML document with template: true and inlineCss: true', async () => {
    const rootDir = createFixture({
      'emails/components/EmailButton.vue': `<script setup lang="ts">
const { href, label } = defineProps<{
  href: string
  label: string
}>()
</script>
<template>
  <a class="cta-btn" :href="href">{{ label }}</a>
</template>
<style scoped>
.cta-btn {
  display: inline-block;
  padding: 10px 20px;
  background: #10b981;
  color: #ffffff;
}
</style>
`,
      'emails/data/brand.json': JSON.stringify({ brandName: 'Vue Static Mail' }),
      'emails/welcome.vue': `<script setup lang="ts">
import EmailButton from '#components/EmailButton.vue'
import brand from './data/brand.json'

definePageMeta({
  title: '欢迎加入',
  lang: 'zh-CN',
})

const { userName, verifyUrl, items } = defineProps<{
  userName: string
  verifyUrl: string
  items: string[]
}>()
</script>
<template>
  <main class="mail-card">
    <h1>你好，{{ userName }}</h1>
    <p>欢迎使用 {{ brand.brandName }}</p>
    <ul>
      <li v-for="item in items">{{ item }}</li>
    </ul>
    <EmailButton :href="verifyUrl" label="立即验证邮箱" />
  </main>
</template>
<style scoped>
.mail-card {
  max-width: 600px;
  margin: 0 auto;
}
</style>
`,
    })

    const result = await compileFile('emails/welcome.vue', {
      rootDir,
      alias: { '#components': 'emails/components' },
      props: {
        userName: '小明',
        verifyUrl: 'https://example.com/verify?token=abc',
        items: ['零运行时 HTML', '自动内联样式'],
      },
      template: true,
      inlineCss: true,
      head: {
        metas: [{ name: 'x-apple-disable-message-reformatting', content: '' }],
      },
    })

    expect(result.scripts).toEqual([])
    expect(result.html).toContain('<!doctype html>')
    expect(result.html).toContain('<html lang="zh-CN">')
    expect(result.html).toContain('<title>欢迎加入</title>')
    expect(result.html).toContain('x-apple-disable-message-reformatting')
    expect(result.html).toContain('<style>')
    expect(result.html).toContain('.mail-card')
    expect(result.html).toContain('.cta-btn')
    expect(result.html).toContain('你好，小明')
    expect(result.html).toContain('欢迎使用 Vue Static Mail')
    expect(result.html).toContain('<li>零运行时 HTML</li>')
    expect(result.html).toContain('href="https://example.com/verify?token=abc"')
    expect(result.html).not.toContain('<script')
    expect(result.body).not.toContain('<!doctype html>')
    expect(Object.keys(result.files)).toEqual(['index.html'])
    expect(result.files['index.html']).toBe(result.html)
  })

  it('supports template file paths, raw HTML template strings, external CSS links, and custom htmlFileName', async () => {
    const rootDir = createFixture({
      'templates/base.html': `<!doctype html>
<html lang="en" class="shell">
  <head>
    <meta charset="UTF-8" />
    <title>Default</title>
  </head>
  <body>
    <div id="root"><!-- vue-static-outlet --></div>
  </body>
</html>
`,
      'pages/about.vue': `<template>
  <section class="about">About Us</section>
</template>
<style scoped>
.about { color: #0f172a; }
</style>
`,
    })

    const fromFile = await compileFile('pages/about.vue', {
      rootDir,
      template: 'templates/base.html',
      htmlFileName: 'about.html',
      pagePrefix: 'about',
    })

    expect(fromFile.html).toContain('<html lang="en" class="shell">')
    expect(fromFile.html).toContain('<link rel="stylesheet" href="./assets/css/pages/about.css"')
    expect(fromFile.html).toContain('<div id="root">')
    expect(fromFile.html).toContain('About Us')
    expect(fromFile.files['about.html']).toBe(fromFile.html)
    expect(fromFile.files['assets/css/pages/about.css']).toContain('.about')
    expect(fromFile.usedFiles).toContain(path.join(rootDir, 'templates/base.html'))

    const fromString = await compileFile('pages/about.vue', {
      rootDir,
      template:
        '<!doctype html><html lang="en"><head></head><body><div id="app"></div></body></html>',
      title: 'Raw Shell',
    })

    expect(fromString.html).toContain('<html lang="en">')
    expect(fromString.html).toContain('<title>Raw Shell</title>')
    expect(fromString.html).toContain('About Us')
    expect(fromString.files['index.html']).toBe(fromString.html)
  })

  it('compiles an in-memory SFC string via compileSource while resolving relative components and data', async () => {
    const rootDir = createFixture({
      'components/Badge.vue': `<script setup lang="ts">
const { text } = defineProps<{ text: string }>()
</script>
<template><span class="badge">{{ text }}</span></template>
<style scoped>.badge { font-weight: 600; }</style>
`,
      'data/site.ts': `export const siteName: string = 'Inline Studio'\n`,
    })

    const source = `<script setup lang="ts">
import Badge from './components/Badge.vue'
import { siteName } from './data/site'
</script>
<template>
  <main><h1>{{ siteName }}</h1><Badge text="In-Memory" /></main>
</template>
`

    const result = await compileSource(source, {
      rootDir,
      template: true,
      title: 'Compile Source',
    })

    expect(result.html).toContain('<h1>Inline Studio</h1>')
    expect(result.html).toContain('In-Memory')
    expect(result.html).toContain('<title>Compile Source</title>')
    expect(result.css).toContain('.badge')
    expect(result.usedFiles).toContain(path.join(rootDir, 'components/Badge.vue'))
    expect(result.usedFiles).not.toContain(path.join(rootDir, '__inline__.vue'))
  })

  it('caches disk reads and static data modules in createCompiler until clearCache is called', async () => {
    const rootDir = createFixture({
      'data/info.ts': `export const version: string = 'v1'\n`,
      'pages/home.vue': `<script setup lang="ts">
import { version } from '../data/info'
</script>
<template><p>Release {{ version }}</p></template>
`,
    })

    const compiler = createCompiler({ rootDir })

    const first = await compiler.compile('pages/home.vue')
    expect(first.html).toContain('Release v1')

    fs.writeFileSync(path.join(rootDir, 'data/info.ts'), `export const version: string = 'v2'\n`)
    fs.writeFileSync(
      path.join(rootDir, 'pages/home.vue'),
      `<script setup lang="ts">\nimport { version } from '../data/info'\n</script>\n<template><p>Updated {{ version }}</p></template>\n`,
    )

    const cached = await compiler.compile('pages/home.vue')
    expect(cached.html).toContain('Release v1')

    compiler.clearCache()

    const refreshed = await compiler.compile('pages/home.vue')
    expect(refreshed.html).toContain('Updated v2')

    const inlineA = await compiler.compileSource('<template><p>Inline A</p></template>')
    const inlineB = await compiler.compileSource('<template><p>Inline B</p></template>')
    expect(inlineA.html).toContain('Inline A')
    expect(inlineB.html).toContain('Inline B')

    const overrideHome = await compiler.compileSource('<template><p>Override</p></template>', {
      filePath: 'pages/home.vue',
    })
    expect(overrideHome.html).toContain('Override')
    const afterOverride = await compiler.compile('pages/home.vue')
    expect(afterOverride.html).toContain('Updated v2')
  })

  it('resolves imported defineProps and defineEmits types across .ts, @/ aliases, and .d.ts on disk', async () => {
    const rootDir = createFixture({
      'src/types/base.d.ts': `export interface BaseFieldProps { readonly?: boolean }\n`,
      'src/types/input.ts': `import type { BaseFieldProps } from './base'
export interface InputProps extends BaseFieldProps {
  modelValue?: string
}
export interface InputEmits {
  'update:modelValue': [value: string]
  change: [value: string]
}
`,
      'src/components/LuInput.vue': `<script setup lang="ts">
import type { InputProps, InputEmits } from '@/types/input'

const { modelValue = '' } = defineProps<InputProps>()
const emit = defineEmits<InputEmits>()

function onInput(ev: Event) {
  const val = (ev.target as HTMLInputElement).value
  emit('update:modelValue', val)
  emit('change', val)
}
</script>
<template>
  <div class="lu-input">
    <input :value="modelValue" :readonly="readonly" @input="onInput" />
  </div>
</template>
`,
      'src/pages/form.vue': `<script setup lang="ts">
import { ref } from '@vue-static-template/node'
import LuInput from '../components/LuInput.vue'

const text = ref('hello')
const changed = ref('')
function handleChange(val: string) {
  changed.value = val
}
</script>
<template>
  <main>
    <LuInput v-model="text" readonly class="field" @change="handleChange" />
    <p>{{ text }} {{ changed }}</p>
  </main>
</template>
`,
    })

    const result = await compileFile('src/pages/form.vue', { rootDir, pagePrefix: 'form' })
    expect(result.html).toContain('class="lu-input field"')
    expect(result.html).toMatch(/<input[^>]*\breadonly\b/)
    expect(result.html).not.toMatch(/<div[^>]*\breadonly\b/)

    const pageJs = result.files['assets/js/pages/form.js'] ?? ''
    expect(pageJs).toContain('onUpdateModelValue:')
    expect(pageJs).toContain('onChange: handleChange')
    expect(pageJs).not.toContain("addEventListener('change'")
    expect(result.usedFiles).toContain(path.join(rootDir, 'src/types/input.ts'))
    expect(result.usedFiles).toContain(path.join(rootDir, 'src/types/base.d.ts'))
  })

  it('supports side-effect CSS imports, ?raw text, and ?inline binary assets with inlineCss', async () => {
    const rootDir = createFixture({
      'src/styles/email.css': `.mail { font-family: sans-serif; color: #111; }`,
      'src/snippets/code.txt': `const ok = true`,
      'src/pages/mail.vue': `<script setup lang="ts">
import '@/styles/email.css'
import rawSnippet from '@/snippets/code.txt?raw'
import pixelUri from '@/assets/pixel.png?inline'
</script>
<template>
  <section class="mail">
    <img :src="pixelUri" alt="pixel" />
    <pre>{{ rawSnippet }}</pre>
  </section>
</template>`,
    })
    fs.mkdirSync(path.join(rootDir, 'src/assets'), { recursive: true })
    fs.writeFileSync(
      path.join(rootDir, 'src/assets/pixel.png'),
      new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    )

    const result = await compileFile('src/pages/mail.vue', {
      rootDir,
      template: true,
      inlineCss: true,
      pagePrefix: 'mail',
    })

    expect(result.scripts).toHaveLength(0)
    expect(result.html).toContain('font-family: sans-serif')
    expect(result.html).toContain('src="data:image/png;base64,iVBORw=="')
    expect(result.html).toContain('<pre>const ok = true</pre>')
    expect(result.usedFiles).toContain(path.join(rootDir, 'src/styles/email.css'))
    expect(result.usedFiles).toContain(path.join(rootDir, 'src/snippets/code.txt'))
    expect(result.usedFiles).toContain(path.join(rootDir, 'src/assets/pixel.png'))
  })
})
