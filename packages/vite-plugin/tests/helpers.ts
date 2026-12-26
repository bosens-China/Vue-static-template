import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect } from 'vitest'

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

export function resolveTscScript(startDir = repoRoot): string | null {
  let current = path.resolve(startDir)
  while (true) {
    const candidate = path.join(current, 'node_modules', 'typescript', 'bin', 'tsc')
    if (fs.existsSync(candidate)) return candidate
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  try {
    return createRequire(import.meta.url).resolve('typescript/bin/tsc')
  } catch {
    return null
  }
}

export function createTempTracker() {
  const tempDirs: string[] = []

  const createTempDir = (prefix: string): string => {
    const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix))
    tempDirs.push(dir)
    return dir
  }

  const createTempProject = (files: Record<string, string>): string => {
    const dir = createTempDir('vue-static-plugin-test-')
    for (const [relPath, content] of Object.entries(files)) {
      const absPath = path.join(dir, relPath)
      fs.mkdirSync(path.dirname(absPath), { recursive: true })
      fs.writeFileSync(absPath, content, 'utf-8')
    }
    return dir
  }

  const cleanup = (): void => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    }
  }

  return { createTempDir, createTempProject, cleanup }
}

export function listFilesRecursive(dir: string, base = dir): string[] {
  const results: string[] = []
  if (!fs.existsSync(dir)) {
    return results
  }

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(abs, base))
    } else {
      results.push(path.relative(base, abs).split(path.sep).join('/'))
    }
  }

  return results.sort()
}

export function assertValidStaticLinks(files: string[], read: (rel: string) => string): void {
  const attrRe = /\b(?:href|src)="([^"]+)"/g
  for (const htmlFile of files.filter((f) => f.endsWith('.html'))) {
    const content = read(htmlFile)
    const dir = path.posix.dirname(htmlFile)
    attrRe.lastIndex = 0
    let match = attrRe.exec(content)
    while (match !== null) {
      const rawTarget = match[1] ?? ''
      if (rawTarget.startsWith('#')) {
        expect(content, `Missing anchor #${rawTarget.slice(1)} in ${htmlFile}`).toContain(
          `id="${rawTarget.slice(1)}"`,
        )
      } else if (
        !rawTarget.startsWith('http://') &&
        !rawTarget.startsWith('https://') &&
        !rawTarget.startsWith('data:') &&
        !rawTarget.startsWith('mailto:')
      ) {
        const cleanTarget = rawTarget.split('#')[0] ?? rawTarget
        const resolved = path.posix.normalize(path.posix.join(dir, cleanTarget))
        expect(files, `Broken link "${rawTarget}" in ${htmlFile}`).toContain(resolved)
      }
      match = attrRe.exec(content)
    }
  }

  const importRe = /^\s*import\s+(?:(?!\bfrom\b)[^;])*?\s+from\s+['"](\.\.?\/[^'"]+)['"]/gm
  for (const jsFile of files.filter((f) => f.endsWith('.js'))) {
    const content = read(jsFile)
    const dir = path.posix.dirname(jsFile)
    importRe.lastIndex = 0
    let match = importRe.exec(content)
    while (match !== null) {
      const spec = match[1] ?? ''
      const resolved = path.posix.normalize(path.posix.join(dir, spec))
      expect(files, `Broken JS import "${spec}" in ${jsFile}`).toContain(resolved)
      match = importRe.exec(content)
    }
  }
}
