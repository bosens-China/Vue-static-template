import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { compilePage } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { normalizeFsPath } from '../../../src/path-utils.js'
import { createStaticDataResolver } from '../../../src/resolver.js'
import { resolveTscScript } from '../../helpers.js'
import {
  INVALID_CASES,
  INVALID_PAGES,
  SHARED_COMPONENTS,
  VALID_PAGE,
  createTypecheckProject,
} from './typecheck-parity-fixtures.js'

const tempDirs: string[] = []
const tscScript = resolveTscScript()
const TSC_DIAG_LINE_RE = /^(.+?)\((\d+),(\d+)\):\s+(?:error|warning)\s+(TS\d+):\s*(.+)$/

interface TscDiagnostic {
  file: string
  line: number
  column: number
  code: string
  message: string
}

function project(files: Record<string, string>): string {
  const dir = createTypecheckProject({ ...SHARED_COMPONENTS, ...files })
  tempDirs.push(dir)
  return dir
}

function runNativeTsc(root: string): {
  ok: boolean
  output: string
  diagnostics: TscDiagnostic[]
} {
  if (!tscScript) throw new Error('Unable to locate typescript/bin/tsc in workspace')
  const run = spawnSync(
    process.execPath,
    [tscScript, '--noEmit', '--runExternalCode', '--pretty', 'false'],
    { cwd: root, encoding: 'utf-8', timeout: 25_000 },
  )
  const output = `${run.stdout ?? ''}\n${run.stderr ?? ''}`.trim()
  const diagnostics: TscDiagnostic[] = []
  for (const rawLine of output.split(/\r?\n/)) {
    const match = TSC_DIAG_LINE_RE.exec(rawLine)
    if (match) {
      diagnostics.push({
        file: normalizeFsPath(path.resolve(root, match[1]!)),
        line: Number(match[2]),
        column: Number(match[3]),
        code: match[4]!,
        message: match[5]!,
      })
    } else if (diagnostics.length > 0 && /^\s+\S/.test(rawLine)) {
      diagnostics[diagnostics.length - 1]!.message += `\n${rawLine.trimEnd()}`
    }
  }
  return { ok: run.status === 0, output, diagnostics }
}

async function compileAllPages(root: string): Promise<void> {
  const resolver = createStaticDataResolver({ root })
  const pagesDir = path.join(root, 'src/pages')
  for (const file of fs.readdirSync(pagesDir)) {
    await compilePage({ entryFile: path.join(pagesDir, file), resolver })
  }
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

describe('compiler <-> native tsc Content Mapper parity', () => {
  it('valid compiled SFC patterns pass native tsc with zero diagnostics', async () => {
    const root = project({ 'src/pages/index.vue': VALID_PAGE })
    await compileAllPages(root)
    const res = runNativeTsc(root)
    expect(res.output).toBe('')
    expect(res.diagnostics).toEqual([])
    expect(res.ok).toBe(true)
  }, 30_000)

  it('rejects type-invalid patterns with accurate codes and .vue line mapping', () => {
    const root = project(INVALID_PAGES)
    const res = runNativeTsc(root)
    expect(res.ok).toBe(false)
    const summary = res.diagnostics.map(
      (d) =>
        `${path.relative(root, d.file).replaceAll('\\', '/')}:${d.line}:${d.column} ${d.code} ${d.message}`,
    )
    for (const c of INVALID_CASES) {
      const source = fs.readFileSync(path.join(root, c.file), 'utf-8').split('\n')
      const line = source.findIndex((l) => l.includes(c.marker)) + 1
      expect(line, c.file).toBeGreaterThan(0)
      const expectedFile = normalizeFsPath(path.join(root, c.file))
      const hits = res.diagnostics.filter((d) => d.file === expectedFile)
      expect(hits.length, `${c.file}\n${summary.join('\n')}`).toBe(1)
      expect(hits[0]!.line, summary.join('\n')).toBe(line)
      expect(hits[0]!.code).toBe(c.code)
      expect(hits[0]!.message).toContain(c.message)
    }
    expect(res.diagnostics).toHaveLength(INVALID_CASES.length)
  }, 30_000)
})
