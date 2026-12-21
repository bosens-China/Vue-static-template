import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  VueStaticCompileError,
  compileFile,
  compileSource,
  createCompiler,
  type CompileDiagnostic,
} from '../../src/index.js'

const tempDirs: string[] = []

function makeProject(files: Record<string, string>): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vst-node-req-props-')))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  vi.restoreAllMocks()
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('@vue-static-template/node [MISSING_REQUIRED_PROP] diagnostics', () => {
  it('warns by default on missing or typoed required props in compileSource and populates warnings', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const source = `<script setup lang="ts">
const { name, greeting = 'Hello' } = defineProps<{
  name: string
  greeting?: string
  subtitle?: string
}>()
</script>
<template><p>{{ greeting }} {{ name }}!</p></template>`

    const res = await compileSource(source, {
      filePath: 'emails/greeting.vue',
      props: { naem: 'Alice' },
    })

    expect(res.body).toContain('<p>Hello !</p>')
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toBe(
      '[MISSING_REQUIRED_PROP] Required prop "name" is missing in emails/greeting.vue.',
    )
    expect(res.warnings).toHaveLength(1)
    expect(res.warnings?.[0]?.code).toBe('MISSING_REQUIRED_PROP')
    expect(res.warnings?.[0]?.message).toBe(
      'Required prop "name" is missing in emails/greeting.vue.',
    )
  })

  it('supports custom onWarn callback without spamming console.warn and treats undefined value as missing', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const captured: Array<{ msg: string; diag: CompileDiagnostic }> = []

    const source = `<script setup lang="ts">
const { name, code } = defineProps<{ name: string; code: string }>()
</script>
<template><div>{{ name }} - {{ code }}</div></template>`

    const res = await compileSource(source, {
      props: { name: undefined },
      onWarn: (msg, diag) => captured.push({ msg, diag }),
    })

    expect(warnSpy).not.toHaveBeenCalled()
    expect(captured.map((c) => c.msg)).toEqual([
      '[MISSING_REQUIRED_PROP] Required prop "name" is missing in __inline__.vue.',
      '[MISSING_REQUIRED_PROP] Required prop "code" is missing in __inline__.vue.',
    ])
    expect(res.warnings).toHaveLength(2)
  })

  it('treats falsy and empty values (0, false, "", null) as provided and respects destructuring defaults', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const source = `<script setup lang="ts">
const {
  name,
  count,
  ok,
  note,
  role = 'member',
} = defineProps<{
  name: string
  count: number
  ok: boolean
  note: string | null
  role: string
  optionalTag?: string
}>()
</script>
<template><p>{{ name }}|{{ count }}|{{ ok }}|{{ note === null ? 'null' : note }}|{{ role }}</p></template>`

    const res = await compileSource(source, {
      strictProps: true,
      props: {
        name: '',
        count: 0,
        ok: false,
        note: null,
      },
    })

    expect(warnSpy).not.toHaveBeenCalled()
    expect(res.warnings).toBeUndefined()
    expect(res.body).toContain('|0|false|null|member')
  })

  it('throws VueStaticCompileError (MISSING_REQUIRED_PROP) when strictProps: true in compileFile and createCompiler', async () => {
    const rootDir = makeProject({
      'src/types/base.d.ts': `export interface RecipientBase { recipientEmail: string; cc?: string }\n`,
      'src/types/invoice.ts': `import type { RecipientBase } from './base'
export interface InvoiceProps extends RecipientBase {
  amountCents: number
  currency?: string
}
`,
      'emails/invoice.vue': `<script setup lang="ts">
import type { InvoiceProps } from '@/types/invoice'
const { recipientEmail, amountCents, currency = 'USD' } = defineProps<InvoiceProps>()
</script>
<template><div>{{ recipientEmail }}: {{ amountCents }} {{ currency }}</div></template>`,
    })

    await expect(
      compileFile('emails/invoice.vue', {
        rootDir,
        strictProps: true,
        props: { recipientEmail: 'billing@example.com' },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(VueStaticCompileError)
      const compileErr = err as VueStaticCompileError
      expect(compileErr.diagnostic.code).toBe('MISSING_REQUIRED_PROP')
      expect(compileErr.message).toContain(
        'Required prop "amountCents" is missing in emails/invoice.vue.',
      )
      return true
    })

    const ok = await compileFile('emails/invoice.vue', {
      rootDir,
      strictProps: true,
      props: { recipientEmail: 'billing@example.com', amountCents: 0 },
    })
    expect(ok.body).toContain('billing@example.com: 0 USD')
    expect(ok.warnings).toBeUndefined()

    const compiler = createCompiler({ rootDir, strictProps: true })
    const cachedOk = await compiler.compile('emails/invoice.vue', {
      props: { recipientEmail: 'a@b.com', amountCents: 250 },
    })
    expect(cachedOk.body).toContain('a@b.com: 250 USD')

    // Subsequent cached compile with missing prop still enforces strictProps!
    await expect(
      compiler.compile('emails/invoice.vue', {
        props: { amountCents: 250 },
      }),
    ).rejects.toThrow(/\[MISSING_REQUIRED_PROP\][\s\S]*recipientEmail/)

    // Per-call override strictProps: false downgrades back to warning
    const warnings: string[] = []
    const warnResult = await compiler.compile('emails/invoice.vue', {
      strictProps: false,
      props: { amountCents: 250 },
      onWarn: (msg) => warnings.push(msg),
    })
    expect(warnings).toEqual([
      '[MISSING_REQUIRED_PROP] Required prop "recipientEmail" is missing in emails/invoice.vue.',
    ])
    expect(warnResult.warnings).toHaveLength(1)
  })

  it('handles local, imported, and re-exported discriminated union defineProps without false-positiving on branch-specific fields', async () => {
    const rootDir = makeProject({
      'src/types/branches.ts': `export interface LinkBranch { kind: 'link'; aOnly: string; sharedTitle: string }
export type RawUnion = LinkBranch | { kind: 'text'; bOnly: number; sharedTitle: string }
`,
      'src/types/index.ts': `export { type RawUnion as ImportedBannerUnion } from './branches'\n`,
      'emails/union-banner.vue': `<script setup lang="ts">
import type { ImportedBannerUnion } from '@/types'
const { kind, sharedTitle } = defineProps<{ id: string } & ImportedBannerUnion>()
</script>
<template><div>{{ id }}: {{ sharedTitle }} ({{ kind }})</div></template>`,
    })

    const validImported = await compileFile('emails/union-banner.vue', {
      rootDir,
      strictProps: true,
      props: { id: 'u1', kind: 'link', aOnly: 'https://example.com', sharedTitle: 'Docs' },
    })
    expect(validImported.warnings).toBeUndefined()
    expect(validImported.body).toContain('u1: Docs (link)')

    await expect(
      compileFile('emails/union-banner.vue', {
        rootDir,
        strictProps: true,
        props: { id: 'u1', kind: 'link', aOnly: 'https://example.com' },
      }),
    ).rejects.toThrow(/Required prop "sharedTitle" is missing/)
  })

  it('does not treat inherited Object.prototype keys (toString, valueOf, constructor) as provided when omitted', async () => {
    const source = `<script setup lang="ts">
const { toString, valueOf, constructor: ctor } = defineProps<{
  toString: string
  valueOf: number
  constructor: string
}>()
</script>
<template><span>{{ toString }}|{{ valueOf }}|{{ ctor }}</span></template>`

    const warnings: string[] = []
    await compileSource(source, {
      props: {},
      onWarn: (msg) => warnings.push(msg),
    })
    expect(warnings).toEqual([
      '[MISSING_REQUIRED_PROP] Required prop "toString" is missing in __inline__.vue.',
      '[MISSING_REQUIRED_PROP] Required prop "valueOf" is missing in __inline__.vue.',
      '[MISSING_REQUIRED_PROP] Required prop "constructor" is missing in __inline__.vue.',
    ])

    await expect(compileSource(source, { strictProps: true, props: {} })).rejects.toThrow(
      /Required prop "toString" is missing/,
    )

    const ok = await compileSource(source, {
      strictProps: true,
      props: { toString: 'str', valueOf: 0, constructor: 'cls' },
    })
    expect(ok.warnings).toBeUndefined()
    expect(ok.body).toContain('str|0|cls')
  })

  it('resolves defineProps<T>() imported from compiled .js specifier via sibling .d.ts declarations', async () => {
    const rootDir = makeProject({
      'dist/types.js': `export {}\n`,
      'dist/types.d.ts': `export interface CompiledLayoutProps { heading: string; sticky?: boolean }\n`,
      'components/Shell.vue': `<script setup lang="ts">
import type { CompiledLayoutProps } from '../dist/types.js'
const { heading, sticky = true } = defineProps<CompiledLayoutProps>()
</script>
<template><header :data-sticky="sticky">{{ heading }}</header></template>`,
    })

    const res = await compileFile('components/Shell.vue', {
      rootDir,
      strictProps: true,
      props: { heading: 'Docs' },
    })
    expect(res.body).toContain('Docs')
    expect(res.warnings).toBeUndefined()
  })
})
