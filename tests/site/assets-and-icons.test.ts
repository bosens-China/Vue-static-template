import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { LU_ICON_PATHS } from '../../packages/lulu/dist/utils/icons.js'

const REPO_ROOT = path.resolve(import.meta.dirname, '../..')
const SITES_ROOT = path.join(REPO_ROOT, 'sites')
const SITE_NAMES = ['home', 'framework', 'lulu', 'hooks'] as const
const SOURCE_EXTS = new Set(['.ts', '.mts', '.js', '.mjs', '.vue', '.css'])

function listSourceFiles(dir: string, exts: ReadonlySet<string>): string[] {
  const results: string[] = []
  if (!fs.existsSync(dir)) return results
  const stack = [dir]
  while (stack.length > 0) {
    const current = stack.pop()!
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.vue-static') {
        continue
      }
      const fullPath = path.join(current, entry.name)
      if (entry.isDirectory()) {
        stack.push(fullPath)
      } else if (entry.isFile() && exts.has(path.extname(entry.name))) {
        results.push(fullPath)
      }
    }
  }
  return results.sort()
}

function collectSpecifiers(source: string): string[] {
  const specifiers: string[] = []
  const patterns = [
    /\b(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /@import\s+(?:url\()?['"]([^'"]+)['"]\)?/g,
  ]
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      if (match[1]) specifiers.push(match[1])
    }
  }
  return specifiers
}

describe('multi-site isolation and static icon guards', () => {
  it('enforces zero cross-site source imports and zero _shared packages across sites/{home,framework,lulu,hooks}', () => {
    expect(fs.existsSync(path.join(SITES_ROOT, '_shared'))).toBe(false)
    expect(fs.existsSync(path.join(REPO_ROOT, 'site'))).toBe(false)

    const violations: string[] = []
    let scannedFiles = 0

    for (const siteName of SITE_NAMES) {
      const siteRoot = path.join(SITES_ROOT, siteName)
      const pkgPath = path.join(siteRoot, 'package.json')
      expect(fs.existsSync(pkgPath), `missing ${pkgPath}`).toBe(true)

      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        dependencies?: Record<string, string>
        devDependencies?: Record<string, string>
      }
      const allDeps = { ...pkg.dependencies, ...pkg.devDependencies }
      for (const depName of Object.keys(allDeps)) {
        if (depName.startsWith('@site/')) {
          violations.push(`${siteName}/package.json depends on sibling site ${depName}`)
        }
      }

      if (siteName === 'home') {
        for (const heavyDep of [
          'shiki',
          'codemirror',
          'markdown-it',
          'marked',
          '@vue-static-template/lulu',
          '@vue-static-template/use',
        ]) {
          if (heavyDep in allDeps) {
            violations.push(`sites/home/package.json must not depend on ${heavyDep}`)
          }
        }
      }

      const files = [
        ...listSourceFiles(path.join(siteRoot, 'src'), SOURCE_EXTS),
        path.join(siteRoot, 'vite.config.ts'),
      ].filter((file) => fs.existsSync(file))

      for (const file of files) {
        scannedFiles += 1
        const relFile = path.relative(REPO_ROOT, file).replaceAll('\\', '/')
        const content = fs.readFileSync(file, 'utf8')
        for (const spec of collectSpecifiers(content)) {
          if (spec.startsWith('@site/')) {
            violations.push(`${relFile}: forbidden workspace site import "${spec}"`)
            continue
          }
          if (spec.startsWith('.')) {
            const cleanSpec = spec.split(/[?#]/)[0] ?? ''
            const resolved = path.resolve(path.dirname(file), cleanSpec)
            const relToSites = path.relative(SITES_ROOT, resolved).replaceAll('\\', '/')
            if (!relToSites.startsWith('..') && !relToSites.startsWith(`${siteName}/`)) {
              violations.push(
                `${relFile}: cross-site relative import "${spec}" -> sites/${relToSites}`,
              )
            }
          }
        }
      }
    }

    expect(scannedFiles).toBeGreaterThan(80)
    expect(violations).toEqual([])
  })

  it('validates every static <LuIcon name> and Lu* icon prop literal across sites/*/src against LU_ICON_PATHS', () => {
    const validIconNames = new Set(Object.keys(LU_ICON_PATHS))
    const vueFiles = SITE_NAMES.flatMap((siteName) =>
      listSourceFiles(path.join(SITES_ROOT, siteName, 'src'), new Set(['.vue'])),
    )
    expect(vueFiles.length).toBeGreaterThan(40)

    const unknownIcons: string[] = []
    let checkedCount = 0

    for (const vueFile of vueFiles) {
      const relPath = path.relative(REPO_ROOT, vueFile).replaceAll('\\', '/')
      const content = fs.readFileSync(vueFile, 'utf8')
      const templateMatch = content.match(/<template\b[^>]*>([\s\S]*)<\/template>/)
      if (!templateMatch) continue
      const template = templateMatch[1] ?? ''

      for (const tag of template.matchAll(/<LuIcon\b([^>]*)>/g)) {
        const attrs = tag[1] ?? ''
        const nameMatch = attrs.match(/(?<![:\w-])name=(["'])([^"']+)\1/)
        if (!nameMatch) continue
        checkedCount += 1
        const iconName = nameMatch[2]!
        if (!validIconNames.has(iconName)) {
          unknownIcons.push(`${relPath}: <LuIcon name="${iconName}">`)
        }
      }

      for (const tag of template.matchAll(/<Lu[A-Z][A-Za-z0-9]*\b([^>]*)>/g)) {
        const attrs = tag[1] ?? ''
        for (const attr of attrs.matchAll(
          /(?<![:\w-])(?:icon|trigger-icon|triggerIcon|prefix-icon|prefixIcon|suffix-icon|suffixIcon)=(["'])([^"']+)\1/g,
        )) {
          checkedCount += 1
          const iconName = attr[2]!
          if (!validIconNames.has(iconName)) {
            unknownIcons.push(`${relPath}: ${attr[0]}`)
          }
        }
      }
    }

    expect(checkedCount).toBeGreaterThan(30)
    expect(unknownIcons).toEqual([])
  })

  it('keeps public/favicon.svg present and byte-identical across all 4 standalone sites', () => {
    const homeFaviconPath = path.join(SITES_ROOT, 'home/public/favicon.svg')
    expect(fs.existsSync(homeFaviconPath), `missing ${homeFaviconPath}`).toBe(true)
    const expected = fs.readFileSync(homeFaviconPath)

    for (const siteName of SITE_NAMES) {
      const faviconPath = path.join(SITES_ROOT, siteName, 'public/favicon.svg')
      expect(fs.existsSync(faviconPath), `missing ${faviconPath}`).toBe(true)
      expect(
        fs.readFileSync(faviconPath).equals(expected),
        `${siteName}/public/favicon.svg must match home/public/favicon.svg`,
      ).toBe(true)
    }
  })
})
