import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createNodeResolver, renderHtmlDocument } from '../src/index.js'

const tempDirs: string[] = []

function createFixture(files: Record<string, string>): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-render-')))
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

describe('Node.js offline/email HTML rendering (renderHtmlDocument & createNodeResolver)', () => {
  it('renders a standalone email HTML document with inlined scoped CSS, nested components, and zero JS', async () => {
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

    const result = await renderHtmlDocument({
      rootDir,
      entryFile: 'emails/welcome.vue',
      alias: { '#components': 'emails/components' },
      props: {
        userName: '小明',
        verifyUrl: 'https://example.com/verify?token=abc',
        items: ['零运行时 HTML', '自动内联样式'],
      },
      extraHead: '<meta name="x-apple-disable-message-reformatting" />',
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
  })

  it('resolves source .vue components from node_modules via createNodeResolver', async () => {
    const rootDir = createFixture({
      'package.json': JSON.stringify({ name: 'email-demo', type: 'module' }),
      'node_modules/@demo/mail-ui/package.json': JSON.stringify({
        name: '@demo/mail-ui',
        type: 'module',
        exports: { './Footer.vue': './Footer.vue' },
      }),
      'node_modules/@demo/mail-ui/Footer.vue': `<script setup lang="ts">
const { company = 'Acme' } = defineProps<{ company?: string }>()
</script>
<template>
  <footer class="mail-footer">© {{ company }}</footer>
</template>
<style scoped>
.mail-footer { color: #64748b; }
</style>
`,
      'src/notice.vue': `<script setup lang="ts">
import MailFooter from '@demo/mail-ui/Footer.vue'
</script>
<template>
  <section><p>账单通知</p><MailFooter company="Vue Static" /></section>
</template>
`,
    })

    const resolver = createNodeResolver({ rootDir })
    const resolved = resolver.resolveImport(
      '@demo/mail-ui/Footer.vue',
      path.join(rootDir, 'src/notice.vue'),
    )
    expect(resolved).toBe(path.join(rootDir, 'node_modules/@demo/mail-ui/Footer.vue'))

    const doc = await renderHtmlDocument({
      rootDir,
      entryFile: 'src/notice.vue',
      title: '账单通知',
      inlineStyles: false,
    })

    expect(doc.html).toContain('<title>账单通知</title>')
    expect(doc.html).toContain('© Vue Static')
    expect(doc.html).not.toContain('<style>')
    expect(doc.css).toContain('.mail-footer')
  })
})
