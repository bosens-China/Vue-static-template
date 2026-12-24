import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { version as cliVersion } from '../package.json'

const cliBin = path.resolve(import.meta.dirname, '../dist/cli.js')
const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function runCli(args: string[], cwd?: string) {
  return spawnSync(process.execPath, [cliBin, ...args], {
    cwd,
    encoding: 'utf-8',
  })
}

interface JsonSuccessPayload {
  ok: true
  targetDir: string
  packageName: string
  template: string
  packageManager: string
  files: string[]
}

interface JsonErrorPayload {
  ok: false
  error: {
    code: string
    message: string
    hint?: string
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('create-vue-static CLI --format json', () => {
  it('documents --format in --help', () => {
    const res = runCli(['--help'])
    expect(res.status).toBe(0)
    expect(res.stdout).toContain('--format <type>')
  })

  it('outputs valid JSON for --help and --version under --format json', () => {
    for (const args of [
      ['--help', '--format', 'json'],
      ['--help', '--format=json'],
    ] as const) {
      const res = runCli([...args])
      expect(res.status).toBe(0)
      expect(res.stderr).toBe('')
      const payload = JSON.parse(res.stdout) as { ok: boolean; help: string }
      expect(payload.ok).toBe(true)
      expect(payload.help).toContain('Usage: create-vue-static')
    }

    for (const args of [
      ['--version', '--format', 'json'],
      ['-v', '--format=json'],
    ] as const) {
      const res = runCli([...args])
      expect(res.status).toBe(0)
      expect(res.stderr).toBe('')
      const payload = JSON.parse(res.stdout) as { ok: boolean; version: string }
      expect(payload.ok).toBe(true)
      expect(payload.version).toBe(cliVersion)
    }
  })

  it('outputs structured JSON on success for both --format json and --format=json', () => {
    for (const formatArgs of [['--format', 'json'], ['--format=json']] as const) {
      const targetDir = path.join(makeTempDir('cvs-cli-json-ok-'), 'my-app')
      const res = runCli([targetDir, '--template', 'minimal', '--pm', 'pnpm', ...formatArgs])

      expect(res.status).toBe(0)
      expect(res.stderr).toBe('')
      const payload = JSON.parse(res.stdout) as JsonSuccessPayload
      expect(payload.ok).toBe(true)
      expect(payload.targetDir).toBe(path.resolve(targetDir))
      expect(payload.packageName).toBe('my-app')
      expect(payload.template).toBe('minimal')
      expect(payload.packageManager).toBe('pnpm')
      expect(payload.files).toContain('AGENTS.md')
      expect(payload.files).toContain('src/pages/index.vue')
      expect(payload.files).not.toContain('src/components/Counter.vue')
    }
  })

  it('outputs structured JSON error for unknown flags in JSON mode', () => {
    const res = runCli(['--unknown-flag', '--format', 'json'])
    expect(res.status).toBe(1)
    expect(res.stdout.trim()).not.toBe('')
    const payload = JSON.parse(res.stdout) as JsonErrorPayload
    expect(payload.ok).toBe(false)
    expect(payload.error.code).toBe('UNKNOWN_OPTION')
    expect(payload.error.message).toContain('--unknown-flag')
    expect(payload.error.hint).toBeTruthy()
  })

  it('outputs structured JSON error when target dir is missing in non-TTY', () => {
    const res = runCli(['--format', 'json'])
    expect(res.status).toBe(1)
    const payload = JSON.parse(res.stdout) as JsonErrorPayload
    expect(payload.ok).toBe(false)
    expect(payload.error.code).toBe('MISSING_TARGET_DIR')
    expect(payload.error.message).toContain('Missing <target-dir>')
    expect(payload.error.hint).toBeTruthy()
  })

  it('outputs structured JSON error for non-empty directory without --force', () => {
    const dir = makeTempDir('cvs-cli-json-nonempty-')
    fs.writeFileSync(path.join(dir, 'existing.txt'), 'keep', 'utf-8')

    const res = runCli([dir, '--format=json'])
    expect(res.status).toBe(1)
    const payload = JSON.parse(res.stdout) as JsonErrorPayload
    expect(payload.ok).toBe(false)
    expect(payload.error.code).toBe('TARGET_NOT_EMPTY')
    expect(payload.error.message).toContain('not empty')
    expect(payload.error.hint).toContain('--force')
  })

  it('outputs structured JSON error for invalid template and invalid pm', () => {
    const targetDir = path.join(makeTempDir('cvs-cli-json-invalid-'), 'site')

    const badTemplate = runCli([targetDir, '--template', 'spa', '--format', 'json'])
    expect(badTemplate.status).toBe(1)
    const tplPayload = JSON.parse(badTemplate.stdout) as JsonErrorPayload
    expect(tplPayload.ok).toBe(false)
    expect(tplPayload.error.code).toBe('INVALID_TEMPLATE')
    expect(tplPayload.error.message).toContain('spa')

    const badPm = runCli([targetDir, '--pm=bun', '--format=json'])
    expect(badPm.status).toBe(1)
    const pmPayload = JSON.parse(badPm.stdout) as JsonErrorPayload
    expect(pmPayload.ok).toBe(false)
    expect(pmPayload.error.code).toBe('INVALID_PACKAGE_MANAGER')
    expect(pmPayload.error.message).toContain('bun')
  })

  it('outputs structured JSON error for missing flag value, file target, and extra arg', () => {
    const missingVal = runCli(['my-site', '--template', '--format', 'json'])
    expect(missingVal.status).toBe(1)
    expect((JSON.parse(missingVal.stdout) as JsonErrorPayload).error.code).toBe(
      'MISSING_FLAG_VALUE',
    )

    const filePath = path.join(makeTempDir('cvs-cli-json-file-'), 'not-a-dir')
    fs.writeFileSync(filePath, 'hello', 'utf-8')
    const notDir = runCli([filePath, '--format', 'json'])
    expect(notDir.status).toBe(1)
    expect((JSON.parse(notDir.stdout) as JsonErrorPayload).error.code).toBe('TARGET_NOT_DIRECTORY')

    const extraArg = runCli(['site-a', 'site-b', '--format', 'json'])
    expect(extraArg.status).toBe(1)
    expect((JSON.parse(extraArg.stdout) as JsonErrorPayload).error.code).toBe('UNEXPECTED_ARGUMENT')
  })

  it('preserves default text mode on success and writes errors to stderr on failure', () => {
    const targetDir = path.join(makeTempDir('cvs-cli-text-'), 'hello-site')
    const ok = runCli([targetDir, '--template', 'minimal', '--pm', 'pnpm'])
    expect(ok.status).toBe(0)
    expect(ok.stdout).toContain('Created minimal project "hello-site"')
    expect(ok.stderr).toBe('')

    const bad = runCli(['--unknown-flag'])
    expect(bad.status).toBe(1)
    expect(bad.stdout).toBe('')
    expect(bad.stderr).toContain('Unknown option: --unknown-flag')
  })
})
