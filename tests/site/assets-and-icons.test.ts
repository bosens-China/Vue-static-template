import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { LU_ICON_PATHS } from '../../packages/lulu/dist/utils/icons.js'

const REPO_ROOT = path.resolve(import.meta.dirname, '../..')
const SITE_ROOT = path.join(REPO_ROOT, 'site')
const SITE_SRC = path.join(SITE_ROOT, 'src')

function listFilesRecursive(dir: string, suffix: string): string[] {
  const results: string[] = []
  const stack = [dir]
  while (stack.length > 0) {
    const current = stack.pop()!
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name)
      if (entry.isDirectory()) {
        stack.push(fullPath)
      } else if (entry.isFile() && entry.name.endsWith(suffix)) {
        results.push(fullPath)
      }
    }
  }
  return results.sort()
}

describe('site static icon names guard', () => {
  it('validates every static <LuIcon name> and Lu* icon prop literal in site/src against LU_ICON_PATHS', () => {
    const validIconNames = new Set(Object.keys(LU_ICON_PATHS))
    const vueFiles = listFilesRecursive(SITE_SRC, '.vue')
    expect(vueFiles.length).toBeGreaterThan(20)

    const unknownIcons: string[] = []
    let checkedCount = 0

    for (const vueFile of vueFiles) {
      const relPath = path.relative(SITE_ROOT, vueFile).replaceAll('\\', '/')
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
})
