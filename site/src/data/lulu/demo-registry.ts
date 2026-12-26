import fs from 'node:fs'
import path from 'node:path'
import {
  LULU_COMPONENTS_ROOT,
  loadAllComponentMetas,
  parseComponentFrontmatter,
} from './components.js'
import { parseMarkdownWithDemoDirectives } from './markdown.js'
import type { ComponentCategory, DemoRegistryEntry } from './types.js'

/**
 * Component slugs whose demo SFCs accept `:code` and `:highlighted-html` props
 * from the parent `LuDemoBlock` host (matching LuCodeBlock highlight/options demos).
 */
export const DEMO_CODE_PROP_SLUGS: readonly string[] = ['lu-code-block']

function toImportSpecifier(dir: string, relativeFile: string): string {
  const normalized = relativeFile.replace(/^\.\//, '').replace(/\\/g, '/')
  return `@/content/lulu/components/${dir}/${normalized}`
}

export function loadAllDemoEntries(componentsRoot = LULU_COMPONENTS_ROOT): DemoRegistryEntry[] {
  const metas = loadAllComponentMetas(componentsRoot)
  const entries: DemoRegistryEntry[] = []

  for (const meta of metas) {
    const compDir = path.join(componentsRoot, meta.dir)
    const raw = fs.readFileSync(path.join(compDir, 'index.md'), 'utf8')
    const { body } = parseComponentFrontmatter(meta.dir, raw)
    const chunks = parseMarkdownWithDemoDirectives(body)

    for (const chunk of chunks) {
      if (chunk.kind !== 'demo') {
        continue
      }
      const sourcePath = path.resolve(compDir, chunk.file)
      if (!fs.existsSync(sourcePath)) {
        throw new Error(
          `[lulu-demo-registry] Missing demo "${chunk.file}" referenced by "${meta.dir}/index.md"`,
        )
      }
      entries.push({
        slug: meta.slug,
        dir: meta.dir,
        category: meta.category,
        demoId: chunk.demoId,
        title: chunk.title,
        description: chunk.description,
        file: chunk.file,
        sourcePath,
        importSpecifier: toImportSpecifier(meta.dir, chunk.file),
      })
    }
  }

  return entries
}

export function getDemosByCategory(
  category: ComponentCategory,
  componentsRoot = LULU_COMPONENTS_ROOT,
): DemoRegistryEntry[] {
  return loadAllDemoEntries(componentsRoot).filter((entry) => entry.category === category)
}

export function getDemosForComponent(
  slug: string,
  componentsRoot = LULU_COMPONENTS_ROOT,
): DemoRegistryEntry[] {
  return loadAllDemoEntries(componentsRoot).filter((entry) => entry.slug === slug)
}

export function readDemoSource(entry: DemoRegistryEntry): string {
  return fs.readFileSync(entry.sourcePath, 'utf8').trimEnd()
}
