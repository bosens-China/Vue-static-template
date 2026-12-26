import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { generateRoutesDtsContent } from '../../src/routing/routes-dts.js'

const CORE_DTS = path.resolve(import.meta.dirname, '../../../core/dist/index.d.ts')
const CORE_CLIENT_DTS = path.resolve(import.meta.dirname, '../../../core/client.d.ts')
const CORE_AMBIENT_DTS = path.resolve(import.meta.dirname, '../../../core/ambient.d.ts')
const PLUGIN_ROOT = path.resolve(import.meta.dirname, '../..')
const CORE_ROOT = path.resolve(import.meta.dirname, '../../../core')
const MD_DTS = path.resolve(import.meta.dirname, '../../../markdown/dist/index.d.ts')
const TSC_JS = path.resolve(import.meta.dirname, '../../../../node_modules/typescript/bin/tsc')

interface CliDiagnostic {
  code: number
  text: string
}

function runTscTypecheck(files: Record<string, string>): CliDiagnostic[] {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-href-ts-'))
  try {
    const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
    fs.mkdirSync(path.join(tmpDir, 'node_modules/@vue-static-template'), { recursive: true })
    fs.symlinkSync(
      PLUGIN_ROOT,
      path.join(tmpDir, 'node_modules/vite-plugin-vue-static'),
      symlinkType,
    )
    fs.symlinkSync(
      CORE_ROOT,
      path.join(tmpDir, 'node_modules/@vue-static-template/core'),
      symlinkType,
    )
    const fileNames: string[] = []
    for (const [rel, content] of Object.entries(files)) {
      const abs = path.join(tmpDir, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, content, 'utf-8')
      if (/\.[cm]?ts$/.test(rel)) fileNames.push(rel)
    }
    const tsconfig = {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        strict: true,
        skipLibCheck: true,
        noEmit: true,
        types: [],
        paths: {
          '@vue-static-template/core': [CORE_DTS],
          '@vue-static-template/markdown': [MD_DTS],
        },
      },
      files: fileNames,
    }
    fs.writeFileSync(path.join(tmpDir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2), 'utf-8')

    let output = ''
    try {
      execFileSync(
        process.execPath,
        [TSC_JS, '-p', 'tsconfig.json', '--noEmit', '--pretty', 'false'],
        {
          cwd: tmpDir,
          encoding: 'utf-8',
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      )
    } catch (err) {
      const e = err as { status?: number | null; stdout?: string; stderr?: string }
      if (typeof e.status !== 'number') throw err
      output = `${e.stdout ?? ''}\n${e.stderr ?? ''}`
    }

    const diags: CliDiagnostic[] = []
    for (const line of output.split(/\r?\n/)) {
      const m = /error TS(\d+):\s*(.+)$/.exec(line)
      if (m) diags.push({ code: Number(m[1]), text: m[2]!.trim() })
    }
    return diags
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

describe('type-safe href() with generated routes.d.ts and client.d.ts', () => {
  it('accepts 1-arg static routes, query/hash suffixes, parameterized routes, and MarkdownPageEntry.route while rejecting invalid routes and missing params', () => {
    const routesDts = generateRoutesDtsContent(['/', '/about', '/blog/[slug]'])
    expect(routesDts).toContain('/// <reference types="vite-plugin-vue-static/client" />')
    expect(routesDts).toContain('export type VueStaticRouteMap = {')
    expect(routesDts).toContain('"/": Record<never, never>')
    expect(routesDts).toContain('declare global {')

    const validDiags = runTscTypecheck({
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
    expect(validDiags.map((d) => d.text)).toEqual([])

    const invalidDiags = runTscTypecheck({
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
    const ambientDts = fs.readFileSync(CORE_AMBIENT_DTS, 'utf-8')
    const diags = runTscTypecheck({
      'ambient.d.ts': ambientDts,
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
    expect(diags.map((d) => d.text)).toEqual([])
  })

  it('resolves CSS side-effect imports via routes.d.ts without explicit vite-plugin-vue-static imports or env.d.ts', () => {
    const routesDts = generateRoutesDtsContent(['/'])
    expect(routesDts).toContain('/// <reference types="vite-plugin-vue-static/client" />')

    const diags = runTscTypecheck({
      'routes.d.ts': routesDts,
      'styles.css': 'body { margin: 0; }\n',
      'page.ts': `import './styles.css'\nexport const ok = true\n`,
    })
    expect(diags.map((d) => d.text)).toEqual([])
  })
})
