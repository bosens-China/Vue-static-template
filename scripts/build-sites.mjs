import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, extname, relative, resolve, sep } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = resolve(ROOT_DIR, 'sites/dist')

const SITES = [
  { id: 'home', pkg: '@site/home', dir: 'sites/home' },
  { id: 'framework', pkg: '@site/framework', dir: 'sites/framework' },
  { id: 'lulu', pkg: '@site/lulu', dir: 'sites/lulu' },
  { id: 'hooks', pkg: '@site/hooks', dir: 'sites/hooks' },
]

const DEFAULT_SITE_ORIGIN = 'https://bosens-china.github.io/Vue-static-template/'
const SKIP_LINK_RE = /^(?:https?:|mailto:|tel:|data:|javascript:|#|\/)/i
const FENCE_RE = /^(\s*)(`{3,}|~{3,})/
const INLINE_TOKEN_RE =
  /(`+)([^\r\n]*?)\1|(\[(?:`[^`\r\n]*`|[^\]`\r\n])+\]\()([^)\s]+)((?:\s+"[^"]*")?\))/g

const LLMS_FULL_SOURCES = [
  { id: 'framework', file: 'sites/framework/dist/framework/llms-full.txt', relDir: 'framework/' },
  { id: 'lulu', file: 'sites/lulu/dist/lulu/llms-full.txt', relDir: 'lulu/' },
  { id: 'hooks', file: 'sites/hooks/dist/hooks/llms-full.txt', relDir: 'hooks/' },
]

const HARMLESS_FILES = new Set(['.nojekyll'])
const IDENTICAL_SHARED_FILES = new Set(['favicon.svg'])

function normalizeSiteBase(raw) {
  const trimmed = (raw ?? '/').trim()
  if (!trimmed) return '/'
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function walkFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...walkFiles(full))
    } else if (entry.isFile()) {
      out.push(full)
    }
  }
  return out.sort()
}

function buildSite(site, siteBase) {
  console.log(`\n[build-sites] Building ${site.pkg} (SITE_BASE=${siteBase})`)
  const res = spawnSync('pnpm', ['--filter', site.pkg, 'build'], {
    cwd: ROOT_DIR,
    env: { ...process.env, SITE_BASE: siteBase },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (res.error) throw res.error
  if (res.status !== 0) {
    throw new Error(`[build-sites] Build failed for ${site.pkg} (exit code ${res.status})`)
  }
}

function assembleSites() {
  rmSync(OUT_DIR, { recursive: true, force: true })
  mkdirSync(OUT_DIR, { recursive: true })

  const seen = new Map()
  const collisions = []
  const summaries = []

  for (const site of SITES) {
    const distDir = resolve(ROOT_DIR, site.dir, 'dist')
    if (!existsSync(distDir)) {
      throw new Error(`[build-sites] Missing dist directory for ${site.pkg}: ${distDir}`)
    }

    const stats = { id: site.id, html: 0, css: 0, js: 0, files: 0, bytes: 0 }
    for (const srcFile of walkFiles(distDir)) {
      const relPosix = relative(distDir, srcFile).split(sep).join('/')
      if (HARMLESS_FILES.has(relPosix)) continue

      const destFile = resolve(OUT_DIR, relPosix)
      const prevSite = seen.get(relPosix)
      if (prevSite) {
        if (
          IDENTICAL_SHARED_FILES.has(relPosix) &&
          readFileSync(srcFile).equals(readFileSync(destFile))
        ) {
          continue
        }
        const reason = IDENTICAL_SHARED_FILES.has(relPosix) ? 'content mismatch' : 'collision'
        collisions.push(`  - ${relPosix} (${reason}: "${prevSite}" and "${site.id}")`)
        continue
      }
      seen.set(relPosix, site.id)

      mkdirSync(dirname(destFile), { recursive: true })
      copyFileSync(srcFile, destFile)

      const size = statSync(srcFile).size
      const ext = extname(relPosix).toLowerCase()
      if (ext === '.html') stats.html += 1
      else if (ext === '.css') stats.css += 1
      else if (ext === '.js' || ext === '.mjs') stats.js += 1
      stats.files += 1
      stats.bytes += size
    }
    summaries.push(stats)
  }

  if (collisions.length > 0) {
    throw new Error(
      `[build-sites] File collision(s) detected while assembling sites/dist:\n${collisions.join('\n')}`,
    )
  }

  return { seen, summaries }
}

function rewriteRelativeMarkdownLinks(md, docRelDir, siteOrigin = DEFAULT_SITE_ORIGIN) {
  const origin = siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`
  const normalizedDir = docRelDir.replace(/^\/+/, '').replace(/\/?$/, '/')
  const baseDirUrl = new URL(normalizedDir === '/' ? '' : normalizedDir, origin)

  let activeFenceChar = ''
  let activeFenceLen = 0
  const lines = md.split('\n')

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fenceMatch = FENCE_RE.exec(line)
    if (fenceMatch) {
      const marker = fenceMatch[2]
      const ch = marker[0]
      if (!activeFenceChar) {
        activeFenceChar = ch
        activeFenceLen = marker.length
      } else if (ch === activeFenceChar && marker.length >= activeFenceLen) {
        activeFenceChar = ''
        activeFenceLen = 0
      }
      continue
    }
    if (activeFenceChar) continue

    lines[i] = line.replace(
      INLINE_TOKEN_RE,
      (match, codeTicks, _codeBody, prefix, target, suffix) => {
        if (codeTicks || !prefix || !target || !suffix) return match
        if (SKIP_LINK_RE.test(target)) return match
        try {
          return `${prefix}${new URL(target, baseDirUrl).href}${suffix}`
        } catch {
          return match
        }
      },
    )
  }

  return lines.join('\n')
}

function mergeLlmsFull(seen) {
  if (seen.has('llms-full.txt')) {
    const owner = seen.get('llms-full.txt')
    throw new Error(
      `[build-sites] Unexpected root llms-full.txt emitted by "${owner}"; root llms-full.txt is reserved for merged output.`,
    )
  }

  const siteOrigin = (process.env.SITE_ORIGIN || DEFAULT_SITE_ORIGIN).trim()
  const sections = []
  const included = []
  for (const source of LLMS_FULL_SOURCES) {
    const absPath = resolve(ROOT_DIR, source.file)
    if (!existsSync(absPath)) {
      throw new Error(`[build-sites] Missing expected llms-full.txt source: ${source.file}`)
    }
    const raw = readFileSync(absPath, 'utf8').trim()
    if (!raw) {
      throw new Error(`[build-sites] Empty llms-full.txt source: ${source.file}`)
    }
    sections.push(rewriteRelativeMarkdownLinks(raw, source.relDir, siteOrigin))
    included.push(source.id)
  }

  if (sections.length === 0) return null

  const header = [
    '# Vue Static Template — Full Documentation Bundle',
    '',
    `> Assembled from standalone sub-sites: ${included.join(', ')}.`,
    '> Individual site indexes: `framework/llms.txt`, `lulu/llms.txt`, `hooks/llms.txt`.',
  ].join('\n')

  const merged = `${header}\n\n---\n\n${sections.join('\n\n---\n\n')}\n`
  const outPath = resolve(OUT_DIR, 'llms-full.txt')
  writeFileSync(outPath, merged, 'utf8')
  return { included, bytes: Buffer.byteLength(merged, 'utf8') }
}

function printSummary(summaries, llmsInfo, siteBase, elapsedMs) {
  console.log(
    `\n[build-sites] Assembled sites/dist (SITE_BASE=${siteBase}) in ${(elapsedMs / 1000).toFixed(2)}s`,
  )
  const totals = { html: 0, css: 0, js: 0, files: 0, bytes: 0 }
  for (const s of summaries) {
    totals.html += s.html
    totals.css += s.css
    totals.js += s.js
    totals.files += s.files
    totals.bytes += s.bytes
    console.log(
      `  - ${s.id.padEnd(10)} HTML: ${String(s.html).padStart(3)} | CSS: ${String(s.css).padStart(3)} | JS: ${String(s.js).padStart(3)} | Files: ${String(s.files).padStart(4)} | Size: ${formatBytes(s.bytes)}`,
    )
  }
  console.log(
    `  - ${'total'.padEnd(10)} HTML: ${String(totals.html).padStart(3)} | CSS: ${String(totals.css).padStart(3)} | JS: ${String(totals.js).padStart(3)} | Files: ${String(totals.files).padStart(4)} | Size: ${formatBytes(totals.bytes)}`,
  )
  if (llmsInfo) {
    console.log(
      `  - llms-full.txt merged from [${llmsInfo.included.join(', ')}] (${formatBytes(llmsInfo.bytes)})`,
    )
  }
}

function main() {
  const startedAt = Date.now()
  const siteBase = normalizeSiteBase(process.env.SITE_BASE)

  for (const site of SITES) {
    buildSite(site, siteBase)
  }

  const { seen, summaries } = assembleSites()
  const llmsInfo = mergeLlmsFull(seen)
  writeFileSync(resolve(OUT_DIR, '.nojekyll'), '', 'utf8')
  printSummary(summaries, llmsInfo, siteBase, Date.now() - startedAt)
}

main()
