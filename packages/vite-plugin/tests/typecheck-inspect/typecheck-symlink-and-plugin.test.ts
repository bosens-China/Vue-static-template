import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { generateVirtualTsForSfc, type CompileDiagnostic } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { parseTscOutput, type ShadowFileRecord } from '../../src/cli/typecheck-tsc.js'
import { typecheckSite } from '../../src/cli/typecheck.js'
import { normalizeFsPath } from '../../src/path-utils.js'

const execFileAsync = promisify(execFile)
const tempDirs: string[] = []
const pluginRoot = path.resolve(import.meta.dirname, '../..')
const cliBin = path.resolve(pluginRoot, 'dist/cli.js')

function track(dir: string): string {
  tempDirs.push(dir)
  return dir
}

function makeProject(viteConfigContent?: string): string {
  const dir = track(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-sym-real-')))
  fs.mkdirSync(path.join(dir, 'src/pages'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'src/components'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'node_modules/@vue-static-template'), { recursive: true })

  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
  fs.symlinkSync(pluginRoot, path.join(dir, 'node_modules/vite-plugin-vue-static'), symlinkType)
  fs.symlinkSync(
    path.resolve(pluginRoot, '../core'),
    path.join(dir, 'node_modules/@vue-static-template/core'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(pluginRoot, '../../node_modules/typescript'),
    path.join(dir, 'node_modules/typescript'),
    symlinkType,
  )

  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name: 'tmp-sym-tc', type: 'module' }, null, 2),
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
  if (viteConfigContent !== undefined) {
    fs.writeFileSync(path.join(dir, 'vite.config.ts'), viteConfigContent)
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('typecheckSite symlink path mapping', () => {
  it('maps .vue diagnostics cleanly when project root is a symlink (including preserveSymlinks)', async () => {
    const realDir = makeProject(
      `import vueStatic from 'vite-plugin-vue-static'
export default {
  resolve: { preserveSymlinks: true },
  plugins: [vueStatic()],
}
`,
    )
    fs.writeFileSync(
      path.join(realDir, 'src/components/Badge.vue'),
      `<script setup lang="ts">
defineProps<{ count: number }>()
</script>
<template><span>{{ count }}</span></template>
`,
    )
    fs.writeFileSync(
      path.join(realDir, 'src/pages/index.vue'),
      `<script setup lang="ts">
import Badge from '../components/Badge.vue'
const value: number = 42
</script>
<template>
  <Badge :count="value" />
  <p>{{ value.toUpperCase() }}</p>
</template>
`,
    )

    const linkParent = track(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-sym-lp-')))
    const symRoot = path.join(linkParent, 'nested', 'workspace-link')
    fs.mkdirSync(path.dirname(symRoot), { recursive: true })
    fs.symlinkSync(realDir, symRoot, process.platform === 'win32' ? 'junction' : 'dir')

    const res = await typecheckSite({ root: symRoot })
    expect(res.ok).toBe(false)
    expect(res.errorCount).toBe(1)
    const diag = res.diagnostics[0]!
    expect(diag.code).toBe('TS2339')
    expect(diag.line).toBe(7)
    expect(diag.message).toContain("Property 'toUpperCase' does not exist")
    expect(
      diag.file.endsWith('src/pages/index.vue') || diag.file.endsWith('src\\pages\\index.vue'),
    ).toBe(true)
    expect(diag.file).not.toContain('.vue-static')
    expect(diag.file).not.toContain('nested/nested')
    expect(fs.existsSync(diag.file)).toBe(true)
    expect(diag.frame).toContain('value.toUpperCase()')
  }, 20_000)

  it('maps .vue diagnostics cleanly via CLI `typecheck --format json` when cwd and env.PWD point to a symlinked directory', async () => {
    expect(fs.existsSync(cliBin)).toBe(true)
    const realDir = makeProject(
      `import vueStatic from 'vite-plugin-vue-static'
export default {
  plugins: [vueStatic()],
}
`,
    )
    fs.writeFileSync(
      path.join(realDir, 'src/pages/index.vue'),
      `<script setup lang="ts">
const count: number = 42
</script>
<template>
  <p>{{ count.toUpperCase() }}</p>
</template>
`,
    )

    const linkParent = track(
      fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-cli-pwd-lp-')),
    )
    const symRoot = path.join(linkParent, 'nested', 'workspace-link')
    fs.mkdirSync(path.dirname(symRoot), { recursive: true })
    fs.symlinkSync(realDir, symRoot, process.platform === 'win32' ? 'junction' : 'dir')

    let exitCode = 0
    let stdout = ''
    try {
      const res = await execFileAsync(process.execPath, [cliBin, 'typecheck', '--format', 'json'], {
        cwd: symRoot,
        env: { ...process.env, PWD: symRoot },
      })
      stdout = res.stdout
    } catch (err) {
      const failed = err as { code?: number; stdout?: string }
      exitCode = typeof failed.code === 'number' ? failed.code : 1
      stdout = failed.stdout ?? ''
    }

    expect(exitCode).toBe(1)
    const payload = JSON.parse(stdout) as {
      ok: boolean
      errorCount: number
      diagnostics: CompileDiagnostic[]
    }
    expect(payload.ok).toBe(false)
    expect(payload.errorCount).toBe(1)
    expect(payload.diagnostics).toHaveLength(1)
    const diag = payload.diagnostics[0]!
    expect(diag.code).toBe('TS2339')
    expect(diag.line).toBe(5)
    expect(
      diag.file.endsWith('src/pages/index.vue') || diag.file.endsWith('src\\pages\\index.vue'),
    ).toBe(true)
    expect(diag.file).not.toContain('.vue-static')
    expect(diag.file).not.toContain('nested/nested')
    expect(diag.file).not.toContain('/private/private/')
    expect(fs.existsSync(diag.file)).toBe(true)
  }, 20_000)

  it('resolves tsc diagnostics emitted relative to realpath(root) or as absolute realpaths without path doubling', () => {
    const realDir = track(
      fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-parse-real-')),
    )
    const linkParent = track(
      fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vst-parse-lp-')),
    )
    const symRoot = path.join(linkParent, 'sym-app')
    fs.symlinkSync(realDir, symRoot, process.platform === 'win32' ? 'junction' : 'dir')

    const vueSource = `<script setup lang="ts">\nconst n: number = 1\n</script>\n<template><p>{{ n.toUpperCase() }}</p></template>\n`
    const vueFile = path.join(symRoot, 'src/pages/index.vue')
    const tsFile = path.join(symRoot, 'src/utils/broken.ts')
    const typecheckDir = path.join(symRoot, '.vue-static/typecheck')
    const shadowPath = path.join(typecheckDir, 'src/pages/index.vue.ts')

    fs.mkdirSync(path.dirname(vueFile), { recursive: true })
    fs.mkdirSync(path.dirname(tsFile), { recursive: true })
    fs.mkdirSync(path.dirname(shadowPath), { recursive: true })
    fs.writeFileSync(vueFile, vueSource)
    fs.writeFileSync(tsFile, `export const bad: number = 'oops'\n`)

    const virtualRes = generateVirtualTsForSfc(vueSource, vueFile, {
      helpersImport: '../../_helpers.ts',
    })
    fs.writeFileSync(shadowPath, virtualRes.code)

    const virtualLines = virtualRes.code.split('\n')
    const errLineIdx = virtualLines.findIndex((l) => l.includes('toUpperCase'))
    expect(errLineIdx).toBeGreaterThan(-1)
    const errCol = virtualLines[errLineIdx]!.indexOf('toUpperCase') + 1

    const shadowByPath = new Map<string, ShadowFileRecord>([
      [
        normalizeFsPath(shadowPath),
        {
          vueFile,
          source: vueSource,
          shadowPath,
          virtualCode: virtualRes.code,
          spans: virtualRes.spans,
        },
      ],
    ])

    const relFromRealShadow = normalizeFsPath(path.relative(realDir, shadowPath))
    const absRealShadow = normalizeFsPath(
      path.join(realDir, '.vue-static/typecheck/src/pages/index.vue.ts'),
    )
    const relFromRealTs = normalizeFsPath(path.relative(realDir, tsFile))

    const output = [
      `${relFromRealShadow}(${errLineIdx + 1},${errCol}): error TS2339: Property 'toUpperCase' does not exist on type 'number'.`,
      `${absRealShadow}(${errLineIdx + 1},${errCol}): error TS2339: Property 'toUpperCase' does not exist on type 'number'.`,
      `${relFromRealTs}(1,14): error TS2322: Type 'string' is not assignable to type 'number'.`,
    ].join('\n')

    const diagnostics = parseTscOutput(output, symRoot, typecheckDir, shadowByPath)
    expect(diagnostics).toHaveLength(3)
    expect(diagnostics[0]!.file).toBe(vueFile)
    expect(diagnostics[0]!.line).toBe(4)
    expect(diagnostics[1]!.file).toBe(vueFile)
    expect(diagnostics[1]!.line).toBe(4)
    expect(diagnostics[2]!.file).toBe(tsFile)
    expect(diagnostics[2]!.line).toBe(1)
    for (const d of diagnostics) {
      expect(d.file).not.toContain('.vue-static')
      expect(fs.existsSync(d.file)).toBe(true)
    }
  })
})

describe('typecheckSite MISSING_VUE_STATIC_PLUGIN enforcement', () => {
  it('returns MISSING_VUE_STATIC_PLUGIN when vite.config.ts omits vueStatic()', async () => {
    const root = makeProject(`export default { plugins: [] }\n`)
    fs.writeFileSync(path.join(root, 'src/pages/index.vue'), `<template><p>Hi</p></template>\n`)

    const res = await typecheckSite({ root })
    expect(res.ok).toBe(false)
    expect(res.errorCount).toBe(1)
    expect(res.diagnostics).toHaveLength(1)
    expect(res.diagnostics[0]).toMatchObject({
      code: 'MISSING_VUE_STATIC_PLUGIN',
      severity: 'error',
      hint: expect.stringContaining('plugins: [vueStatic()]'),
      docsUrl: expect.stringContaining('/api/vite-plugin.html'),
    })
    expect(res.diagnostics[0]!.file).toContain('vite.config.ts')
  })

  it('returns MISSING_VUE_STATIC_PLUGIN when no vite config exists, unless configFile: false or pluginOptions is passed', async () => {
    const root = makeProject()
    fs.writeFileSync(path.join(root, 'src/pages/index.vue'), `<template><p>Hi</p></template>\n`)

    const missing = await typecheckSite({ root })
    expect(missing.ok).toBe(false)
    expect(missing.diagnostics[0]?.code).toBe('MISSING_VUE_STATIC_PLUGIN')

    const bypassConfig = await typecheckSite({ root, configFile: false })
    expect(bypassConfig.ok).toBe(true)

    const bypassOpts = await typecheckSite({ root, pluginOptions: {} })
    expect(bypassOpts.ok).toBe(true)
  }, 20_000)
})
