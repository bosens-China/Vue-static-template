import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const OXLINT_BIN = path.resolve(
  import.meta.dirname,
  '../../../../../node_modules/.bin',
  process.platform === 'win32' ? 'oxlint.cmd' : 'oxlint',
)
const PLUGIN_DIST = path.resolve(import.meta.dirname, '../../../dist/oxlint.js')

describe('vite-plugin-vue-static/oxlint JS plugin', () => {
  it('flags runtime compile-time macro imports in non-.vue TS modules via Oxlint jsPlugins', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-oxlint-'))
    try {
      fs.writeFileSync(
        path.join(tmpDir, '.oxlintrc.json'),
        JSON.stringify(
          {
            plugins: ['typescript'],
            jsPlugins: [{ name: 'vue-static', specifier: PLUGIN_DIST }],
            rules: { 'vue-static/no-external-compile-macro': 'error' },
          },
          null,
          2,
        ),
      )
      fs.writeFileSync(
        path.join(tmpDir, 'bad.ts'),
        `import { usePage } from 'vite-plugin-vue-static'\nexport const p = usePage()\n`,
      )
      fs.writeFileSync(
        path.join(tmpDir, 'good.ts'),
        `import { ref } from 'vite-plugin-vue-static'\nexport const count = ref(0)\n`,
      )

      let failedOutput = ''
      let failed = false
      try {
        execFileSync(OXLINT_BIN, ['--config', '.oxlintrc.json', 'bad.ts'], {
          cwd: tmpDir,
          encoding: 'utf-8',
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      } catch (err) {
        failed = true
        const e = err as { stdout?: string; stderr?: string }
        failedOutput = `${e.stdout ?? ''}\n${e.stderr ?? ''}`
      }
      expect(failed).toBe(true)
      expect(failedOutput).toContain('EXTERNAL_COMPILE_ONLY_MACRO')

      const okOut = execFileSync(OXLINT_BIN, ['--config', '.oxlintrc.json', 'good.ts'], {
        cwd: tmpDir,
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      expect(okOut).not.toContain('EXTERNAL_COMPILE_ONLY_MACRO')
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
