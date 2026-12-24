import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { watchCheckSite } from '../../../src/cli/watch/index.js'
import { createTempTracker } from '../../helpers.js'

const execFileAsync = promisify(execFile)
const { createTempProject, cleanup } = createTempTracker()
const pluginRoot = path.resolve(import.meta.dirname, '../../..')
const cliBin = path.resolve(pluginRoot, 'dist/cli.js')

afterEach(cleanup)

interface CliRunResult {
  exitCode: number
  stdout: string
  stderr: string
}

async function runCli(args: string[]): Promise<CliRunResult> {
  expect(fs.existsSync(cliBin)).toBe(true)
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [cliBin, ...args])
    return { exitCode: 0, stdout, stderr }
  } catch (err) {
    const failed = err as { code?: number; stdout?: string; stderr?: string }
    return {
      exitCode: typeof failed.code === 'number' ? failed.code : 1,
      stdout: failed.stdout ?? '',
      stderr: failed.stderr ?? '',
    }
  }
}

function linkProjectDeps(root: string): void {
  fs.mkdirSync(path.join(root, 'node_modules/@vue-static-template'), { recursive: true })
  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
  fs.symlinkSync(pluginRoot, path.join(root, 'node_modules/vite-plugin-vue-static'), symlinkType)
  fs.symlinkSync(
    path.resolve(pluginRoot, '../core'),
    path.join(root, 'node_modules/@vue-static-template/core'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(pluginRoot, '../../node_modules/typescript'),
    path.join(root, 'node_modules/typescript'),
    symlinkType,
  )
}

describe('CLI --format json stdout isolation', () => {
  it('redirects vite.config.ts console.log to stderr so check, typecheck, and inspect emit pure JSON on stdout', async () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'tmp-json-stdout', type: 'module' }),
      'tsconfig.json': JSON.stringify({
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
      }),
      'index.html': '<!doctype html><html><head><title>JSON</title></head><body></body></html>',
      'vite.config.ts': `import { vueStatic } from 'vite-plugin-vue-static'
console.log('loaded config')
export default {
  plugins: [vueStatic()],
}
`,
      'src/env.d.ts': `/// <reference types="vite-plugin-vue-static/client" />\n`,
      'src/pages/index.vue': `<template><main><h1>Clean</h1></main></template>\n`,
    })
    linkProjectDeps(root)

    const checkRun = await runCli([
      'check',
      '--root',
      root,
      '--full',
      '--typecheck',
      '--format',
      'json',
    ])
    expect(checkRun.exitCode).toBe(0)
    expect(checkRun.stdout).not.toContain('loaded config')
    expect(checkRun.stderr).toContain('loaded config')
    const checkJson = JSON.parse(checkRun.stdout) as { ok: boolean; errorCount: number }
    expect(checkJson.ok).toBe(true)
    expect(checkJson.errorCount).toBe(0)

    const tcRun = await runCli(['typecheck', '--root', root, '--format', 'json'])
    expect(tcRun.exitCode).toBe(0)
    expect(tcRun.stdout).not.toContain('loaded config')
    expect(tcRun.stderr).toContain('loaded config')
    const tcJson = JSON.parse(tcRun.stdout) as { ok: boolean; errorCount: number }
    expect(tcJson.ok).toBe(true)
    expect(tcJson.errorCount).toBe(0)

    const inspectRun = await runCli(['inspect', '--root', root, '--format', 'json'])
    expect(inspectRun.exitCode).toBe(0)
    expect(inspectRun.stdout).not.toContain('loaded config')
    expect(inspectRun.stderr).toContain('loaded config')
    const inspectJson = JSON.parse(inspectRun.stdout) as { pages: unknown[] }
    expect(inspectJson.pages).toHaveLength(1)
  }, 30_000)

  it('emits valid JSON for missing command and --help under --format json', async () => {
    for (const args of [['--format', 'json'], ['--format=json']] as const) {
      const missing = await runCli([...args])
      expect(missing.exitCode).toBe(1)
      const payload = JSON.parse(missing.stdout) as {
        ok: boolean
        errorCount: number
        diagnostics: CompileDiagnostic[]
      }
      expect(payload.ok).toBe(false)
      expect(payload.errorCount).toBe(1)
      expect(payload.diagnostics[0]!.code).toBe('CLI_USAGE_ERROR')
    }

    for (const args of [
      ['--help', '--format', 'json'],
      ['check', '--help', '--format=json'],
    ] as const) {
      const help = await runCli([...args])
      expect(help.exitCode).toBe(0)
      const payload = JSON.parse(help.stdout) as { ok: boolean; help: string }
      expect(payload.ok).toBe(true)
      expect(payload.help).toContain('Usage: vue-static')
    }
  })
})

describe('MISSING_VUE_STATIC_PLUGIN deduplication in check --typecheck', () => {
  it('emits a single MISSING_VUE_STATIC_PLUGIN diagnostic (errorCount: 1) for CLI `check --full --typecheck --format json`', async () => {
    const root = createTempProject({
      'vite.config.mjs': 'export default { plugins: [] }\n',
      'src/pages/index.vue': '<template><main><h1>Hi</h1></main></template>\n',
    })

    const res = await runCli(['check', '--root', root, '--full', '--typecheck', '--format', 'json'])
    expect(res.exitCode).toBe(1)
    const payload = JSON.parse(res.stdout) as {
      ok: boolean
      errorCount: number
      diagnostics: CompileDiagnostic[]
      typecheck?: unknown
    }
    expect(payload.ok).toBe(false)
    expect(payload.errorCount).toBe(1)
    expect(payload.diagnostics).toHaveLength(1)
    expect(payload.diagnostics[0]!.code).toBe('MISSING_VUE_STATIC_PLUGIN')
    expect(payload.typecheck).toBeUndefined()
  })

  it('skips duplicate typecheck in watchCheckSite when checkSite reports MISSING_VUE_STATIC_PLUGIN', async () => {
    const root = createTempProject({
      'vite.config.mjs': 'export default { plugins: [] }\n',
      'src/pages/index.vue': '<template><main><h1>Hi</h1></main></template>\n',
    })
    const lines: string[] = []
    const handle = watchCheckSite({
      root,
      full: true,
      typecheck: true,
      format: 'json',
      createWatcher: () => ({ close: () => {} }),
      stdout: { write: (chunk) => lines.push(chunk) },
      stderr: { write: () => {} },
    })
    try {
      const initial = await handle.ready
      expect(initial.ok).toBe(false)
      expect(initial.typecheck).toBeNull()
      expect(lines).toHaveLength(1)
      const parsed = JSON.parse(lines[0]!) as {
        ok: boolean
        errorCount: number
        diagnostics: CompileDiagnostic[]
        typecheck?: unknown
      }
      expect(parsed.ok).toBe(false)
      expect(parsed.errorCount).toBe(1)
      expect(parsed.diagnostics).toHaveLength(1)
      expect(parsed.diagnostics[0]!.code).toBe('MISSING_VUE_STATIC_PLUGIN')
      expect(parsed.typecheck).toBeUndefined()
    } finally {
      await handle.close()
    }
  })
})
