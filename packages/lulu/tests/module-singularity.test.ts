import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createNodeResolver } from '@vue-static-template/node'
import { describe, expect, it } from 'vitest'

const pkgRoot = fileURLToPath(new URL('..', import.meta.url))
const componentsRoot = resolve(pkgRoot, 'src/components')

function collectVueFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...collectVueFiles(full))
    else if (entry.name.endsWith('.vue')) files.push(full)
  }
  return files
}

describe('packages/lulu single-module parity with package exports', () => {
  it('keeps component SFCs importing shared utils/composables/types from ../../../dist/*', () => {
    for (const file of collectVueFiles(componentsRoot)) {
      const content = readFileSync(file, 'utf8')
      expect(
        content,
        `${file} must not split module identity by importing ../../utils, ../../composables, or ../../types`,
      ).not.toMatch(/from\s+['"]\.\.\/\.\.\/(utils\/|composables\/|types\.js)/)
    }
  })

  it('resolves public package exports and component imports to identical singleton modules', async () => {
    const resolver = createNodeResolver({ rootDir: pkgRoot })
    const entryFile = resolve(pkgRoot, 'src/__module_singularity__.vue')

    const pairs = [
      ['@vue-static-template/lulu/utils/icons', 'icon/LuIcon.vue', '../../../dist/utils/icons.js'],
      [
        '@vue-static-template/lulu/utils/light-tip',
        'code-block/LuCodeBlock.vue',
        '../../../dist/utils/light-tip.js',
      ],
      [
        '@vue-static-template/lulu/utils/command',
        'command/LuCommand.vue',
        '../../../dist/utils/command.js',
      ],
    ] as const

    for (const [pkgSpec, compRel, compSpec] of pairs) {
      const exportPath = resolver.resolveImport(pkgSpec, entryFile)
      const componentPath = resolver.resolveImport(compSpec, resolve(componentsRoot, compRel))
      expect(exportPath).toBeTruthy()
      expect(componentPath).toBe(exportPath)
    }

    const iconsExport = resolver.resolveImport('@vue-static-template/lulu/utils/icons', entryFile)!
    const iconsFromComp = resolver.resolveImport(
      '../../../dist/utils/icons.js',
      resolve(componentsRoot, 'icon/LuIcon.vue'),
    )!
    const exportMod = (await resolver.loadStaticData!(iconsExport)) as {
      registerIcons: (icons: Record<string, string>) => void
    }
    const compMod = (await resolver.loadStaticData!(iconsFromComp)) as {
      resolveIconMeta: (opts: { name: string }) => { paths: readonly string[] }
    }
    exportMod.registerIcons({ 'singularity-probe': 'M2 12h20' })
    expect(compMod.resolveIconMeta({ name: 'singularity-probe' }).paths).toEqual(['M2 12h20'])
  })
})
