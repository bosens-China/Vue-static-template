import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { generateRoutesDtsContent } from '../../src/routing/routes-dts.js'

const CORE_DTS = path.resolve(import.meta.dirname, '../../../core/dist/index.d.ts')
const CORE_CLIENT_DTS = path.resolve(import.meta.dirname, '../../../core/client.d.ts')
const MD_DTS = path.resolve(import.meta.dirname, '../../../markdown/dist/index.d.ts')

function runVirtualTypecheck(files: Record<string, string>): ts.Diagnostic[] {
  const virtualRoot = path.resolve(import.meta.dirname, '../../.tmp-href-typecheck')
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    types: [],
    paths: {
      '@vue-static-template/core': [CORE_DTS],
      '@vue-static-template/markdown': [MD_DTS],
    },
  }
  const baseHost = ts.createCompilerHost(options)
  const vfs = new Map<string, string>()
  const fileNames: string[] = []
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(virtualRoot, rel)
    vfs.set(abs, content)
    fileNames.push(abs)
  }
  const host: ts.CompilerHost = {
    ...baseHost,
    fileExists: (f) => vfs.has(f) || baseHost.fileExists(f),
    readFile: (f) => vfs.get(f) ?? (fs.existsSync(f) ? fs.readFileSync(f, 'utf-8') : undefined),
    getSourceFile: (f, langVer) => {
      const text = vfs.get(f)
      if (text !== undefined) return ts.createSourceFile(f, text, langVer, true)
      return baseHost.getSourceFile(f, langVer)
    },
  }
  const program = ts.createProgram(fileNames, options, host)
  return ts.getPreEmitDiagnostics(program)
}

describe('type-safe href() with generated routes.d.ts and client.d.ts', () => {
  it('accepts 1-arg static routes, query/hash suffixes, parameterized routes, and MarkdownPageEntry.route while rejecting invalid routes and missing params', () => {
    const routesDts = generateRoutesDtsContent(['/', '/about', '/blog/[slug]'])
    expect(routesDts).toContain('export type VueStaticRouteMap = {')
    expect(routesDts).toContain('"/": Record<never, never>')
    expect(routesDts).toContain('declare global {')

    const validDiags = runVirtualTypecheck({
      'routes.d.ts': routesDts,
      'app.ts': `
import { href } from '@vue-static-template/core'
import type { MarkdownPageEntry } from '@vue-static-template/markdown'

const home: string = href('/')
const about: string = href('/about?tab=team#top')
const post: string = href('/blog/[slug]', { slug: 'hello' })
const postNum: string = href('/blog/[slug]#intro', { slug: 42 })

declare const entry: MarkdownPageEntry<{ title: string }>
const entryUrl: string = href(entry.route)

export { home, about, post, postNum, entryUrl }
`,
    })
    expect(validDiags.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([])

    const invalidDiags = runVirtualTypecheck({
      'routes.d.ts': routesDts,
      'bad.ts': `
import { href } from '@vue-static-template/core'

export const badRoute = href('/does-not-exist')
export const missingParam = href('/blog/[slug]')
export const extraArg = href('/', { nope: 'x' })
`,
    })
    expect(invalidDiags.length).toBeGreaterThanOrEqual(3)
    const codes = invalidDiags.map((d) => d.code)
    expect(codes).toContain(2345) // invalid route
    expect(codes).toContain(2554) // missing/extra argument
  })

  it('allows plain TS interface in client.d.ts PageContext and defineSlots', () => {
    const clientDts = fs.readFileSync(CORE_CLIENT_DTS, 'utf-8')
    const diags = runVirtualTypecheck({
      'client.d.ts': clientDts,
      'check.ts': `
interface MyFrontmatter {
  title: string
  draft?: boolean
}
interface MySlots {
  header?: (props: { text: string }) => unknown
  default: () => unknown
}
declare const ctx: import('${CORE_CLIENT_DTS.replace(/\\/g, '/').replace(/\.d\.ts$/, '')}').PageContext<MyFrontmatter>
const slots = defineSlots<MySlots>()
export { ctx, slots }
`,
    })
    expect(diags.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([])
  })
})
