import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import type { CompileDiagnostic } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { build, createLogger } from 'vite'
import { checkSite } from '../../../src/cli/check.js'
import { validateDiagnosticRules } from '../../../src/diagnostics/index.js'
import { vueStatic } from '../../../src/index.js'
import type { ContentExtension } from '../../../src/types.js'
import { createTempTracker } from '../../helpers.js'

const execFileAsync = promisify(execFile)
const { createTempProject, createTempDir, cleanup } = createTempTracker()
const cliBin = path.resolve(import.meta.dirname, '../../../dist/cli.js')
const pluginEntryUrl = pathToFileURL(
  path.resolve(import.meta.dirname, '../../../dist/index.js'),
).href

afterEach(cleanup)

interface CliRunResult {
  exitCode: number
  stdout: string
  stderr: string
}

interface JsonErrorPayload {
  ok: boolean
  errorCount: number
  warningCount: number
  diagnostics: CompileDiagnostic[]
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

describe('P0-1: MISSING_VUE_STATIC_PLUGIN enforcement in checkSite and CLI', () => {
  it('fails checkSite() when no vite.config registers vueStatic()', async () => {
    const root = createTempProject({
      'src/pages/index.vue': '<template><h1>Hi</h1></template>',
    })

    const res = await checkSite({ root })
    expect(res.ok).toBe(false)
    expect(res.errorCount).toBe(1)
    expect(res.warningCount).toBe(0)
    expect(res.filesChecked).toBe(0)
    expect(res.diagnostics).toHaveLength(1)
    const diag = res.diagnostics[0]!
    expect(diag.code).toBe('MISSING_VUE_STATIC_PLUGIN')
    expect(diag.severity).toBe('error')
    expect(diag.file).toBe(path.join(root, 'vite.config.ts'))
    expect(diag.hint).toContain('plugins: [vueStatic()]')
    expect(diag.docsUrl).toContain('/framework/api/vite-plugin.html')
  })

  it('fails checkSite() pointing at existing vite.config.mjs when vueStatic() is omitted', async () => {
    const root = createTempProject({
      'vite.config.mjs': 'export default { plugins: [] }\n',
      'src/pages/index.vue': '<template><h1>Hi</h1></template>',
    })

    const res = await checkSite({ root })
    expect(res.ok).toBe(false)
    expect(res.diagnostics[0]!.code).toBe('MISSING_VUE_STATIC_PLUGIN')
    expect(res.diagnostics[0]!.file).toBe(path.join(root, 'vite.config.mjs'))
    expect(res.diagnostics[0]!.message).toContain('vite.config.mjs')

    // Explicit configFile: false or pluginOptions still works for programmatic callers
    const bypassed = await checkSite({ root, configFile: false })
    expect(bypassed.ok).toBe(true)
    const withOptions = await checkSite({ root, pluginOptions: {} })
    expect(withOptions.ok).toBe(true)
  })

  it('fails CLI check with MISSING_VUE_STATIC_PLUGIN in both JSON and text modes', async () => {
    const root = createTempProject({
      'vite.config.mjs': 'export default { plugins: [] }\n',
      'src/pages/index.vue': '<template><h1>Hi</h1></template>',
    })

    const jsonRun = await runCli(['check', '--root', root, '--format', 'json'])
    expect(jsonRun.exitCode).toBe(1)
    const payload = JSON.parse(jsonRun.stdout) as JsonErrorPayload
    expect(payload.ok).toBe(false)
    expect(payload.errorCount).toBe(1)
    expect(payload.diagnostics[0]!.code).toBe('MISSING_VUE_STATIC_PLUGIN')
    expect(payload.diagnostics[0]!.hint).toContain('plugins: [vueStatic()]')

    const textRun = await runCli(['check', '--root', root])
    expect(textRun.exitCode).toBe(1)
    expect(textRun.stderr).toContain('MISSING_VUE_STATIC_PLUGIN')
    expect(textRun.stderr).toContain('plugins: [vueStatic()]')
  })
})

describe('P0-2: CLI --format json emits valid JSON on all failure paths', () => {
  it.each([
    ['unknown option with --format json', ['check', '--unknown-flag', '--format', 'json']],
    ['unknown option with --format=json', ['check', '--format=json', '--unknown-flag']],
    ['missing flag value (--root)', ['check', '--root', '--format=json']],
    ['missing flag value (--config)', ['check', '--format', 'json', '--config']],
    ['unknown command', ['bogus-cmd', '--format', 'json']],
    ['retired typecheck command', ['typecheck', '--format', 'json']],
    ['retired --typecheck flag', ['check', '--typecheck', '--format=json']],
    ['--watch on inspect', ['inspect', '--watch', '--format=json']],
  ])('emits parseable JSON on stdout for %s', async (_label, args) => {
    const res = await runCli(args)
    expect(res.exitCode).toBe(1)
    expect(res.stdout.trim().length).toBeGreaterThan(0)
    const payload = JSON.parse(res.stdout) as JsonErrorPayload
    expect(payload.ok).toBe(false)
    expect(payload.errorCount).toBe(1)
    expect(payload.warningCount).toBe(0)
    expect(payload.diagnostics).toHaveLength(1)
    expect(payload.diagnostics[0]!.code).toBe('CLI_USAGE_ERROR')
    expect(payload.diagnostics[0]!.severity).toBe('error')
    expect(payload.diagnostics[0]!.message.length).toBeGreaterThan(0)
    expect(payload.diagnostics[0]!.hint).toContain('--help')
  })

  it.each(['check', 'inspect'] as const)(
    'emits parseable JSON on stdout when vite.config.ts has a syntax error (%s)',
    async (command) => {
      const root = createTempProject({
        'vite.config.ts': 'export default {{{ broken syntax\n',
        'src/pages/index.vue': '<template><h1>Hi</h1></template>',
      })

      const res = await runCli([command, '--root', root, '--format', 'json'])
      expect(res.exitCode).toBe(1)
      expect(res.stdout.trim().length).toBeGreaterThan(0)
      const payload = JSON.parse(res.stdout) as JsonErrorPayload
      expect(payload.ok).toBe(false)
      expect(payload.errorCount).toBe(1)
      expect(payload.warningCount).toBe(0)
      expect(payload.diagnostics).toHaveLength(1)
      expect(payload.diagnostics[0]!.severity).toBe('error')
      expect(payload.diagnostics[0]!.message.length).toBeGreaterThan(0)
    },
  )

  it('emits parseable JSON when vite.config throws at runtime or --config is missing', async () => {
    const root = createTempProject({
      'vite.config.mjs': 'throw new Error("boom in config")\n',
      'src/pages/index.vue': '<template><h1>Hi</h1></template>',
    })

    const runtimeErr = await runCli(['check', '--root', root, '--format=json'])
    expect(runtimeErr.exitCode).toBe(1)
    const runtimePayload = JSON.parse(runtimeErr.stdout) as JsonErrorPayload
    expect(runtimePayload.ok).toBe(false)
    expect(runtimePayload.diagnostics[0]!.message).toContain('boom in config')

    const missingCfg = await runCli([
      'check',
      '--root',
      root,
      '--config',
      'does-not-exist.config.ts',
      '--format',
      'json',
    ])
    expect(missingCfg.exitCode).toBe(1)
    const missingPayload = JSON.parse(missingCfg.stdout) as JsonErrorPayload
    expect(missingPayload.ok).toBe(false)
    expect(missingPayload.errorCount).toBe(1)
    expect(missingPayload.diagnostics).toHaveLength(1)
  })
})

describe('P1-4: UNKNOWN_DIAGNOSTIC_RULE validation in validateDiagnosticRules, checkSite, and vite build', () => {
  it('validates known rules silently and suggests closest matches for typos', () => {
    expect(
      validateDiagnosticRules(
        {
          diagnostics: {
            rules: {
              STRICT_STATIC_VIOLATION: 'error',
              MISSING_REQUIRED_PROP: 'warn',
              INVALID_FRONTMATTER: 'error',
              LARGE_IMAGE_ASSET: 'off',
              UNKNOWN_DIAGNOSTIC_RULE: 'error',
            },
          },
        },
        '/proj/vite.config.ts',
      ),
    ).toEqual([])

    const diags = validateDiagnosticRules(
      {
        diagnostics: {
          rules: {
            STRICT_STATIC_VIOLATON: 'error',
            strict_static_violation: 'warn',
            TOTALLY_BOGUS_RULE_XYZ_999: 'off',
          },
        },
      },
      '/proj/vite.config.ts',
    )
    expect(diags).toHaveLength(3)
    expect(diags[0]!.code).toBe('UNKNOWN_DIAGNOSTIC_RULE')
    expect(diags[0]!.severity).toBe('warn')
    expect(diags[0]!.file).toBe('/proj/vite.config.ts')
    expect(diags[0]!.message).toContain('STRICT_STATIC_VIOLATON')
    expect(diags[0]!.message).toContain('Did you mean `STRICT_STATIC_VIOLATION`?')
    expect(diags[0]!.hint).toContain('STRICT_STATIC_VIOLATION')

    expect(diags[1]!.message).toContain('Did you mean `STRICT_STATIC_VIOLATION`?')
    expect(diags[2]!.message).toContain('TOTALLY_BOGUS_RULE_XYZ_999')
    expect(diags[2]!.message).not.toContain('Did you mean')
  })

  it('surfaces UNKNOWN_DIAGNOSTIC_RULE in checkSite() and supports severity override', async () => {
    const root = createTempProject({
      'vite.config.mjs': `import { vueStatic } from ${JSON.stringify(pluginEntryUrl)}
export default {
  plugins: [vueStatic({ diagnostics: { rules: { STRICT_STATIC_VIOLATON: 'error' } } })],
}\n`,
      'src/pages/index.vue': '<template><h1>Hi</h1></template>',
    })

    const warnRes = await checkSite({ root })
    expect(warnRes.ok).toBe(true)
    expect(warnRes.warningCount).toBe(1)
    expect(warnRes.diagnostics[0]!.code).toBe('UNKNOWN_DIAGNOSTIC_RULE')
    expect(warnRes.diagnostics[0]!.severity).toBe('warn')
    expect(warnRes.diagnostics[0]!.message).toContain('STRICT_STATIC_VIOLATION')
    expect(warnRes.diagnostics[0]!.file).toBe(path.join(root, 'vite.config.mjs'))

    const errRes = await checkSite({
      root,
      configFile: false,
      pluginOptions: {
        diagnostics: {
          rules: {
            STRICT_STATIC_VIOLATON: 'error',
            UNKNOWN_DIAGNOSTIC_RULE: 'error',
          },
        },
      },
    })
    expect(errRes.ok).toBe(false)
    expect(errRes.errorCount).toBe(1)
    expect(errRes.diagnostics[0]!.code).toBe('UNKNOWN_DIAGNOSTIC_RULE')
  })

  it('surfaces UNKNOWN_DIAGNOSTIC_RULE once during vite build without duplicating', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head><title>Rules</title></head><body></body></html>',
      'src/pages/index.vue': '<template><h1>Hi</h1></template>',
    })

    const warnings: string[] = []
    const logger = createLogger('info')
    logger.warn = (msg) => {
      warnings.push(msg)
    }
    const collected: CompileDiagnostic[] = []
    await build({
      root,
      configFile: false,
      customLogger: logger,
      build: { outDir: createTempDir('vue-static-rules-dist-'), emptyOutDir: true },
      plugins: [
        vueStatic({
          diagnostics: { rules: { STRICT_STATIC_VIOLATON: 'warn' } },
          onDiagnostic: (d) => collected.push(d),
        }),
      ],
    })

    const unknownDiags = collected.filter((d) => d.code === 'UNKNOWN_DIAGNOSTIC_RULE')
    expect(unknownDiags).toHaveLength(1)
    expect(unknownDiags[0]!.severity).toBe('warn')
    expect(unknownDiags[0]!.message).toContain('STRICT_STATIC_VIOLATION')
    const unknownLogs = warnings.filter((w) => w.includes('UNKNOWN_DIAGNOSTIC_RULE'))
    expect(unknownLogs).toHaveLength(1)

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        build: { outDir: createTempDir('vue-static-rules-err-'), emptyOutDir: true },
        plugins: [
          vueStatic({
            diagnostics: {
              rules: { STRICT_STATIC_VIOLATON: 'warn', UNKNOWN_DIAGNOSTIC_RULE: 'error' },
            },
          }),
        ],
      }),
    ).rejects.toThrow(/UNKNOWN_DIAGNOSTIC_RULE/)
  })

  it('allows custom ContentExtension diagnostic codes without UNKNOWN_DIAGNOSTIC_RULE while still catching built-in typos', async () => {
    const customExt: ContentExtension = {
      name: 'custom-post-ext',
      extensions: ['.post'],
      transformPage({ filePath }) {
        return {
          html: '<article><h1>Custom</h1></article>',
          warnings: [
            {
              code: 'CUSTOM_POST_TITLE',
              file: filePath,
              message: 'Missing custom post title.',
            },
          ],
        }
      },
    }

    // Without extensions, unknown rule codes still warn.
    expect(
      validateDiagnosticRules({
        diagnostics: { rules: { CUSTOM_POST_TITLE: 'error' } },
      }).map((d) => d.code),
    ).toEqual(['UNKNOWN_DIAGNOSTIC_RULE'])

    const root = createTempProject({
      'src/pages/hello.post': 'Hello world',
    })

    // With custom extension registered, CUSTOM_POST_TITLE escalates to error with zero UNKNOWN_DIAGNOSTIC_RULE.
    const cleanExtRes = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: {
        extensions: [customExt],
        diagnostics: { rules: { CUSTOM_POST_TITLE: 'error' } },
      },
    })
    expect(cleanExtRes.ok).toBe(false)
    expect(cleanExtRes.diagnostics.some((d) => d.code === 'UNKNOWN_DIAGNOSTIC_RULE')).toBe(false)
    const customDiag = cleanExtRes.diagnostics.find((d) => d.code === 'CUSTOM_POST_TITLE')
    expect(customDiag?.severity).toBe('error')

    // Built-in typos still trigger UNKNOWN_DIAGNOSTIC_RULE even when extensions are present.
    const typoExtRes = await checkSite({
      root,
      configFile: false,
      full: true,
      pluginOptions: {
        extensions: [customExt],
        diagnostics: {
          rules: {
            CUSTOM_POST_TITLE: 'error',
            STRICT_STATIC_VIOLATON: 'warn',
          },
        },
      },
    })
    const unknownDiags = typoExtRes.diagnostics.filter((d) => d.code === 'UNKNOWN_DIAGNOSTIC_RULE')
    expect(unknownDiags).toHaveLength(1)
    expect(unknownDiags[0]!.message).toContain('STRICT_STATIC_VIOLATON')
    expect(unknownDiags[0]!.message).toContain('STRICT_STATIC_VIOLATION')
  })
})
