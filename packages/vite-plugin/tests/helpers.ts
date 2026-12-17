import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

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
