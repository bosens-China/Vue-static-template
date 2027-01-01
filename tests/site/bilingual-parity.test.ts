import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { apiPages } from '../../sites/framework/src/data/api/index.js'
import { docArticles } from '../../sites/framework/src/data/docs/index.js'
import { enApiSeeAlsoLabels } from '../../sites/framework/src/i18n/api-en.js'
import { enDocArticles, TRANSLATED_DOC_SLUGS } from '../../sites/framework/src/i18n/docs-en.js'
import { getFrameworkUi } from '../../sites/framework/src/i18n/ui.js'
import {
  loadAllComponentMetas,
  LULU_COMPONENTS_ROOT,
  parseComponentFrontmatter,
} from '../../sites/lulu/src/data/components.js'
import { loadAllLuluGuideMetas, LULU_GUIDES_ROOT } from '../../sites/lulu/src/data/guides.js'
import { createLuluFiles } from '../../sites/lulu/src/data/llms.js'
import { parseMarkdownWithDemoDirectives } from '../../sites/lulu/src/data/markdown.js'
import { listFilesRecursive } from './site-dist-assertions.js'

const REPO_ROOT = path.resolve(import.meta.dirname, '../..')
const SITES_DIST = path.join(REPO_ROOT, 'sites/dist')
const CJK_RE = /[\u4e00-\u9fff]/
const LEGACY_LULU_FALLBACK_RE =
  /var\(--ui-radius,\s*4px\)|var\(--ui-border,\s*#d0d0d5\)|var\(--ui-dark-border,\s*#ababaf\)|var\(--ui-light-border,\s*#ededef\)|#(?:d0d0d5|ababaf|ededef)\b/i
const API_TABLE_HEADER_RE = /^\|\s*(?:名称|属性名|属性|Name|事件名|Event|插槽名|Slot|Token)\s*\|/

const readRepo = (rel: string) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8')

function stripFencedCodeBlocks(markdown: string): string {
  let inFence = false
  return markdown
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => {
      if (/^\s*(?:```|~~~)/.test(line)) {
        inFence = !inFence
        return false
      }
      return !inFence
    })
    .join('\n')
}

function extractApiTableSymbols(markdownBody: string): string[] {
  const lines = stripFencedCodeBlocks(markdownBody).split('\n')
  const symbols: string[] = []
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim()
    if (
      !API_TABLE_HEADER_RE.test(line) ||
      i + 1 >= lines.length ||
      !/^\|[\s:|-]+\|$/.test(lines[i + 1]!.trim())
    ) {
      continue
    }
    i += 2
    while (i < lines.length && lines[i]!.trim().startsWith('|')) {
      const firstCell = lines[i]!.trim().split('|')[1] ?? ''
      for (const match of firstCell.matchAll(/`([^`]+)`/g)) {
        if (match[1]) symbols.push(match[1].trim())
      }
      i += 1
    }
  }
  return [...new Set(symbols)].sort()
}

function isFreshSiteDist(): boolean {
  const marker = path.join(SITES_DIST, '.nojekyll')
  if (!fs.existsSync(marker)) return false
  const distTime = fs.statSync(marker).mtimeMs
  const srcDirs = [
    'packages/lulu/src',
    'sites/home/src',
    'sites/framework/src',
    'sites/lulu/src',
    'sites/hooks/src',
  ]
  for (const relDir of srcDirs) {
    const absDir = path.join(REPO_ROOT, relDir)
    for (const relFile of listFilesRecursive(absDir)) {
      if (fs.statSync(path.join(absDir, relFile)).mtimeMs > distTime) return false
    }
  }
  return true
}

describe('R1 dark mode #09090b & R2 LuLu CSS fallback alignment', () => {
  it('unifies dark mode root background to #09090b across all 4 doc sites with zero #141519', () => {
    const tokenExpectations: Array<[string, string[]]> = [
      ['sites/home/src/styles/shell.css', ['#09090b']],
      ['sites/framework/src/styles/tokens.css', ['--fw-bg: #09090b', 'rgba(9, 9, 11, 0.88)']],
      ['sites/framework/src/styles/playground.css', ['--pg-canvas: #09090b']],
      ['sites/hooks/src/styles/tokens.css', ['--hk-bg: #09090b']],
      ['packages/lulu/src/tokens.css', ['--ui-page-bg: #09090b']],
      [
        'sites/lulu/src/styles/base.css',
        ['--site-surface: #111113', '--site-surface-alt: #18181b'],
      ],
    ]
    for (const [rel, tokens] of tokenExpectations) {
      const css = readRepo(rel)
      for (const token of tokens) expect(css, `${rel} missing ${token}`).toContain(token)
      expect(css, `${rel} must not retain #141519`).not.toContain('#141519')
    }
    expect(readRepo('sites/framework/src/styles/playground.css')).not.toContain('#0a0c10')
    expect(readRepo('sites/lulu/src/styles/article.css')).not.toContain('lulu-en-notice')
  })

  it('removes legacy 4px / #d0d0d5 / #ababaf / #ededef token fallbacks from packages/lulu & sites/lulu', () => {
    const scanDirs = [
      'packages/lulu/src',
      'sites/lulu/src/styles',
      'sites/lulu/src/components',
      'sites/lulu/src/content/components',
    ]
    const exts = new Set(['.vue', '.css', '.ts', '.md'])
    const violations: string[] = []
    let scanned = 0
    for (const relDir of scanDirs) {
      const absDir = path.join(REPO_ROOT, relDir)
      for (const relFile of listFilesRecursive(absDir)) {
        if (!exts.has(path.extname(relFile))) continue
        scanned += 1
        const match = fs
          .readFileSync(path.join(absDir, relFile), 'utf8')
          .match(LEGACY_LULU_FALLBACK_RE)
        if (match) violations.push(`${relDir}/${relFile}: matched "${match[0]}"`)
      }
    }
    expect(scanned).toBeGreaterThan(80)
    expect(violations).toEqual([])
  })
})

describe('R4a & R3 sites/lulu bilingual paired Markdown parity', () => {
  it('enforces 1:1 zh/en Markdown pairing, removes legacy TS overlays, and validates EN metadata/prose/tables', () => {
    for (const rel of [
      'sites/lulu/src/data/en/components.ts',
      'sites/lulu/src/data/en/guides.ts',
      'sites/lulu/src/data/en/guides-extra.ts',
    ]) {
      expect(fs.existsSync(path.join(REPO_ROOT, rel)), `${rel} must be deleted`).toBe(false)
    }
    expect(readRepo('sites/lulu/src/components/shell/ComponentPageHeader.vue')).not.toContain(
      'lulu-en-notice',
    )

    const compDirs = fs
      .readdirSync(LULU_COMPONENTS_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
    expect(compDirs.length).toBeGreaterThanOrEqual(51)

    const issues: string[] = []
    for (const dir of compDirs) {
      const zhPath = path.join(LULU_COMPONENTS_ROOT, dir, 'index.md')
      const enPath = path.join(LULU_COMPONENTS_ROOT, dir, 'index.en.md')
      const hasZh = fs.existsSync(zhPath)
      const hasEn = fs.existsSync(enPath)
      if (hasZh !== hasEn) {
        issues.push(`${dir}: ${hasZh ? 'missing index.en.md' : 'orphan index.en.md'}`)
        continue
      }
      if (!hasZh) continue

      const zhParsed = parseComponentFrontmatter(dir, fs.readFileSync(zhPath, 'utf8'))
      const enParsed = parseComponentFrontmatter(dir, fs.readFileSync(enPath, 'utf8'))
      for (const field of ['title', 'tier', 'summary'] as const) {
        const val = enParsed.meta[field].trim()
        if (!val || CJK_RE.test(val))
          issues.push(`${dir}/index.en.md: invalid frontmatter "${field}"`)
      }
      if (CJK_RE.test(stripFencedCodeBlocks(enParsed.body))) {
        issues.push(`${dir}/index.en.md: CJK remains in EN prose/headers/tables`)
      }

      const demoIds = (body: string) =>
        parseMarkdownWithDemoDirectives(body)
          .filter((c) => c.kind === 'demo')
          .map((c) => c.demoId)
      expect(demoIds(enParsed.body), `${dir} :::demo IDs`).toEqual(demoIds(zhParsed.body))
      expect(extractApiTableSymbols(enParsed.body), `${dir} API symbols`).toEqual(
        extractApiTableSymbols(zhParsed.body),
      )
    }

    const listMd = (dir: string) =>
      fs.existsSync(dir)
        ? fs
            .readdirSync(dir, { withFileTypes: true })
            .filter((e) => e.isFile() && e.name.endsWith('.md'))
            .map((e) => e.name)
            .sort()
        : []
    const zhGuides = listMd(LULU_GUIDES_ROOT)
    const enGuidesDir = path.join(LULU_GUIDES_ROOT, 'en')
    const enGuides = listMd(enGuidesDir)
    expect(enGuides).toEqual(zhGuides)
    for (const file of enGuides) {
      if (CJK_RE.test(fs.readFileSync(path.join(enGuidesDir, file), 'utf8'))) {
        issues.push(`guides/en/${file}: CJK characters remain`)
      }
    }
    expect(issues).toEqual([])
    expect(fs.readFileSync(path.join(LULU_COMPONENTS_ROOT, 'form/index.en.md'), 'utf8')).toContain(
      '## LuFormItem Props',
    )
  })

  it('loads matching zh/en LuLu metas and emits clean EN llms markdown', () => {
    expect(loadAllLuluGuideMetas('en').map((g) => g.slug)).toEqual(
      loadAllLuluGuideMetas('zh').map((g) => g.slug),
    )
    expect(loadAllComponentMetas('en').map((c) => c.slug)).toEqual(
      loadAllComponentMetas('zh').map((c) => c.slug),
    )
    const luluFiles = createLuluFiles()
    const enMdKeys = Object.keys(luluFiles).filter(
      (k) => k.startsWith('en/lulu/') && k.endsWith('.md'),
    )
    expect(enMdKeys.length).toBeGreaterThanOrEqual(55)
    for (const key of enMdKeys) {
      const prose = stripFencedCodeBlocks(String(luluFiles[key]))
      expect(prose, `${key} should not contain CJK prose`).not.toMatch(CJK_RE)
      expect(prose, `${key} should not use Chinese demo heading`).not.toContain('### 演示：')
    }
  })
})

describe('R3 sites/framework EN guides & API seeAlso parity', () => {
  it('translates all 25 framework guides with zero Chinese fallback notices', () => {
    expect(TRANSLATED_DOC_SLUGS.size).toBe(docArticles.length)
    expect(enDocArticles.length).toBe(docArticles.length)

    const zhBySlug = new Map(docArticles.map((doc) => [doc.slug, doc]))
    const issues: string[] = []
    for (const enDoc of enDocArticles) {
      if (!TRANSLATED_DOC_SLUGS.has(enDoc.slug))
        issues.push(`${enDoc.slug}: missing from TRANSLATED_DOC_SLUGS`)
      const zhDoc = zhBySlug.get(enDoc.slug)
      expect(zhDoc, `missing zh doc for ${enDoc.slug}`).toBeDefined()
      for (const field of [enDoc.title, enDoc.summary, enDoc.group]) {
        if (!field.trim() || CJK_RE.test(field))
          issues.push(`${enDoc.slug}: invalid metadata "${field}"`)
      }
      expect(
        enDoc.sections.map((s) => s.id),
        `${enDoc.slug} section IDs`,
      ).toEqual(zhDoc!.sections.map((s) => s.id))
      for (const sec of enDoc.sections) {
        const chunks = [
          sec.heading,
          sec.badge ?? '',
          ...sec.paragraphs,
          ...(sec.bullets ?? []),
          sec.tip?.title ?? '',
          sec.tip?.body ?? '',
          ...(sec.table?.headers ?? []),
          ...(sec.table?.rows.flat() ?? []),
          sec.demo?.title ?? '',
          sec.demo?.description ?? '',
        ]
        for (const text of chunks) {
          if (CJK_RE.test(text))
            issues.push(`${enDoc.slug}#${sec.id}: CJK in "${text.slice(0, 60)}"`)
        }
      }
    }
    expect(issues).toEqual([])
  })

  it('translates every Chinese API seeAlso label with zero CJK in enApiSeeAlsoLabels', () => {
    for (const [zhLabel, enLabel] of Object.entries(enApiSeeAlsoLabels)) {
      expect(enLabel.trim().length, `empty translation for "${zhLabel}"`).toBeGreaterThan(0)
      expect(enLabel, `CJK in enApiSeeAlsoLabels["${zhLabel}"]`).not.toMatch(CJK_RE)
    }
    const missing: string[] = []
    for (const page of apiPages) {
      for (const item of page.items) {
        for (const link of item.seeAlso ?? []) {
          if (CJK_RE.test(link.label)) {
            const mapped = enApiSeeAlsoLabels[link.label]
            if (!mapped || CJK_RE.test(mapped))
              missing.push(`${page.slug}#${item.id}: "${link.label}"`)
          }
        }
      }
    }
    expect(missing).toEqual([])
  })
})

describe.runIf(isFreshSiteDist())('built sites/dist/ parity checks', () => {
  it('verifies built CSS dark tokens, EN LuLu HTML/MD, and EN Framework HTML have zero fallbacks', () => {
    const allFiles = listFilesRecursive(SITES_DIST)
    const read = (rel: string) => fs.readFileSync(path.join(SITES_DIST, rel), 'utf8')

    for (const prefix of [
      'assets/css/',
      'framework/assets/css/',
      'lulu/assets/css/',
      'hooks/assets/css/',
    ]) {
      const cssFiles = allFiles.filter((f) => f.startsWith(prefix) && f.endsWith('.css'))
      expect(cssFiles.length, `missing built CSS under ${prefix}`).toBeGreaterThan(0)
      const combined = cssFiles.map(read).join('\n')
      expect(combined, `${prefix} must use #09090b`).toContain('#09090b')
      expect(combined, `${prefix} must not contain #141519`).not.toContain('#141519')
    }

    const enLuluHtml = allFiles.filter((f) => f.startsWith('en/lulu/') && f.endsWith('.html'))
    expect(enLuluHtml.length).toBeGreaterThanOrEqual(55)
    for (const rel of enLuluHtml) {
      const html = read(rel)
      expect(html, `${rel} must not render lulu-en-notice`).not.toContain('lulu-en-notice')
      expect(html).not.toMatch(
        /<(?:h[23]|th)\b[^>]*>\s*(?:代码演示|名称|类型|默认值|说明|事件名|插槽名|参数)\s*<\/(?:h[23]|th)>/,
      )
    }

    const enLuluMd = allFiles.filter((f) => f.startsWith('en/lulu/') && f.endsWith('.md'))
    expect(enLuluMd.length).toBeGreaterThanOrEqual(55)
    for (const rel of enLuluMd) {
      expect(stripFencedCodeBlocks(read(rel)), `${rel} prose must have zero CJK`).not.toMatch(
        CJK_RE,
      )
    }

    const zhNoticeTitle = getFrameworkUi('en').docs.zhNoticeTitle
    const enFwDocs = allFiles.filter(
      (f) => f.startsWith('en/framework/docs/') && f.endsWith('.html'),
    )
    expect(enFwDocs.length).toBe(docArticles.length)
    for (const rel of enFwDocs) {
      expect(read(rel), `${rel} must not render zhFallback notice`).not.toContain(zhNoticeTitle)
    }

    const enFwApi = allFiles.filter((f) => f.startsWith('en/framework/api/') && f.endsWith('.html'))
    expect(enFwApi.length).toBeGreaterThanOrEqual(11)
    for (const rel of enFwApi) {
      for (const ulMatch of read(rel).matchAll(/<ul class="fw-see-also">([\s\S]*?)<\/ul>/g)) {
        const text = (ulMatch[1] ?? '').replace(/<[^>]+>/g, '')
        expect(text, `${rel} seeAlso must not contain CJK`).not.toMatch(CJK_RE)
      }
    }
  })
})
