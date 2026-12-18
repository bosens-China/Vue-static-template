import path from 'node:path'
import type { StaticDataResolver } from '../src/index.js'

export function createMemoryResolver(files: Record<string, string>): StaticDataResolver {
  return {
    resolveImport(specifier, importer) {
      let base: string | null = null
      if (specifier.startsWith('@/')) {
        base = path.posix.normalize(`/src/${specifier.slice(2)}`)
      } else if (specifier.startsWith('.')) {
        base = path.posix.normalize(path.posix.join(path.posix.dirname(importer), specifier))
      }
      if (!base) return null
      for (const candidate of [base, `${base}.ts`, `${base}.js`, `${base}.vue`, `${base}.json`]) {
        if (candidate in files) return candidate
      }
      return null
    },
    readFile(filePath) {
      const content = files[filePath]
      if (content === undefined) throw new Error(`Missing file: ${filePath}`)
      return content
    },
    async loadStaticData(filePath) {
      if (filePath.endsWith('.json') && filePath in files) {
        return { default: JSON.parse(files[filePath]!) as unknown }
      }
      throw new Error(`Missing static data: ${filePath}`)
    },
  }
}
