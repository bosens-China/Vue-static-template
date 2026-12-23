import fs from 'node:fs'
import path from 'node:path'
import { compilePage } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { typecheckSite } from '../../../src/cli/typecheck.js'
import { createStaticDataResolver } from '../../../src/resolver.js'
import {
  INVALID_CASES,
  INVALID_PAGES,
  SHARED_COMPONENTS,
  VALID_PAGE,
  createTypecheckProject,
} from './typecheck-parity-fixtures.js'

const tempDirs: string[] = []

function project(files: Record<string, string>): string {
  const dir = createTypecheckProject({ ...SHARED_COMPONENTS, ...files })
  tempDirs.push(dir)
  return dir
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

describe('compiler <-> vue-static typecheck parity', () => {
  it('valid compiled SFC patterns pass typecheck with zero diagnostics', async () => {
    const root = project({ 'src/pages/index.vue': VALID_PAGE })
    await compileAllPages(root)
    const res = await typecheckSite({ root })
    expect(res.diagnostics).toEqual([])
    expect(res.ok).toBe(true)
  }, 30_000)

  it('rejects type-invalid patterns with accurate codes and .vue line mapping', async () => {
    const root = project(INVALID_PAGES)
    const res = await typecheckSite({ root })
    expect(res.ok).toBe(false)
    const summary = res.diagnostics.map(
      (d) =>
        `${path.relative(root, d.file).replaceAll('\\', '/')}:${d.line} ${d.code} ${d.message}`,
    )
    for (const c of INVALID_CASES) {
      const source = fs.readFileSync(path.join(root, c.file), 'utf-8').split('\n')
      const line = source.findIndex((l) => l.includes(c.marker)) + 1
      expect(line, c.file).toBeGreaterThan(0)
      const hits = res.diagnostics.filter((d) => path.join(root, c.file) === d.file)
      expect(hits.length, `${c.file}\n${summary.join('\n')}`).toBe(1)
      expect(hits[0]!.line, summary.join('\n')).toBe(line)
      expect(hits[0]!.code).toBe(c.code)
      expect(hits[0]!.message).toContain(c.message)
      expect(hits[0]!.frame).toBeTruthy()
    }
    expect(res.diagnostics).toHaveLength(INVALID_CASES.length)
  }, 30_000)
})
