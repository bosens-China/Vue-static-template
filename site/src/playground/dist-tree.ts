export type DistFileLang = 'html' | 'css' | 'js'

export interface DistOutputFile {
  path: string
  lang: DistFileLang
  sizeText: string
  code: string
  highlightedHtml?: string
}

export interface DistTreeNode {
  kind: 'folder' | 'file'
  name: string
  depth: number
  filePath: string
  lang: DistFileLang | ''
  sizeText: string
}

export function formatByteSize(text: string): string {
  const bytes = new TextEncoder().encode(text).length
  if (bytes === 0) return '0 B'
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} kB`
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function indentLines(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces)
  return text
    .trim()
    .split('\n')
    .map((line) => (line.trim().length > 0 ? `${pad}${line}` : ''))
    .join('\n')
}

export function buildFullIndexHtml(options: {
  title: string
  bodyHtml: string
  cssPaths: string[]
  jsPaths: string[]
}): string {
  const { title, bodyHtml, cssPaths, jsPaths } = options
  const headLines = [
    '    <meta charset="UTF-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `    <title>${escapeHtml(title)}</title>`,
    ...cssPaths.map((p) => `    <link rel="stylesheet" href="./${escapeHtml(p)}" />`),
  ]
  const bodyLines: string[] = []
  if (bodyHtml.trim()) {
    bodyLines.push(indentLines(bodyHtml, 4))
  }
  for (const jsPath of jsPaths) {
    bodyLines.push(`    <script type="module" src="./${escapeHtml(jsPath)}"></script>`)
  }
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '  <head>',
    ...headLines,
    '  </head>',
    '  <body>',
    ...bodyLines,
    '  </body>',
    '</html>',
  ].join('\n')
}

export function buildDistFilesFromSfc(options: {
  title: string
  pageSlug?: string
  html: string
  css: string
  js: string
}): DistOutputFile[] {
  const slug = options.pageSlug || 'index'
  const cssCode = options.css.trim()
  const jsCode = options.js.trim()
  const cssPath = `assets/css/pages/${slug}.css`
  const jsPath = `assets/js/pages/${slug}.js`

  const fullHtml = buildFullIndexHtml({
    title: options.title,
    bodyHtml: options.html,
    cssPaths: cssCode ? [cssPath] : [],
    jsPaths: jsCode ? [jsPath] : [],
  })

  const files: DistOutputFile[] = [
    {
      path: 'index.html',
      lang: 'html',
      sizeText: formatByteSize(fullHtml),
      code: fullHtml,
    },
  ]
  if (cssCode) {
    files.push({
      path: cssPath,
      lang: 'css',
      sizeText: formatByteSize(cssCode),
      code: cssCode,
    })
  }
  if (jsCode) {
    files.push({
      path: jsPath,
      lang: 'js',
      sizeText: formatByteSize(jsCode),
      code: jsCode,
    })
  }
  return files
}

export function buildDistFilesFromPage(options: {
  title: string
  html: string
  styles: Array<{ fileName: string; code: string }>
  scripts: Array<{ fileName: string; code: string }>
}): DistOutputFile[] {
  const styles = options.styles.filter((s) => s.code.trim().length > 0)
  const scripts = options.scripts.filter((s) => s.code.trim().length > 0)
  const entryScripts = scripts.filter((s) => s.fileName.startsWith('assets/js/pages/'))
  const htmlScriptPaths = (entryScripts.length > 0 ? entryScripts : scripts).map((s) => s.fileName)

  const fullHtml = buildFullIndexHtml({
    title: options.title,
    bodyHtml: options.html,
    cssPaths: styles.map((s) => s.fileName),
    jsPaths: htmlScriptPaths,
  })

  const files: DistOutputFile[] = [
    {
      path: 'index.html',
      lang: 'html',
      sizeText: formatByteSize(fullHtml),
      code: fullHtml,
    },
  ]
  for (const style of styles) {
    const code = style.code.trim()
    files.push({
      path: style.fileName,
      lang: 'css',
      sizeText: formatByteSize(code),
      code,
    })
  }
  for (const script of scripts) {
    const code = script.code.trim()
    files.push({
      path: script.fileName,
      lang: 'js',
      sizeText: formatByteSize(code),
      code,
    })
  }
  return files
}

interface InternalDir {
  name: string
  dirs: Map<string, InternalDir>
  files: DistOutputFile[]
}

export function buildDistTreeNodes(files: DistOutputFile[]): DistTreeNode[] {
  const root: InternalDir = { name: 'dist', dirs: new Map(), files: [] }
  for (const file of files) {
    const parts = file.path.split('/')
    let current = root
    for (let i = 0; i < parts.length - 1; i += 1) {
      const seg = parts[i]!
      let child = current.dirs.get(seg)
      if (!child) {
        child = { name: seg, dirs: new Map(), files: [] }
        current.dirs.set(seg, child)
      }
      current = child
    }
    current.files.push(file)
  }

  const nodes: DistTreeNode[] = [
    { kind: 'folder', name: 'dist/', depth: 0, filePath: '', lang: '', sizeText: '' },
  ]

  const walk = (dir: InternalDir, depth: number) => {
    const sortedFiles = [...dir.files].sort((a, b) => a.path.localeCompare(b.path))
    for (const file of sortedFiles) {
      const name = file.path.split('/').pop() ?? file.path
      nodes.push({
        kind: 'file',
        name,
        depth,
        filePath: file.path,
        lang: file.lang,
        sizeText: file.sizeText,
      })
    }
    const sortedDirs = [...dir.dirs.values()].sort((a, b) => a.name.localeCompare(b.name))
    for (const sub of sortedDirs) {
      nodes.push({
        kind: 'folder',
        name: `${sub.name}/`,
        depth,
        filePath: '',
        lang: '',
        sizeText: '',
      })
      walk(sub, depth + 1)
    }
  }

  walk(root, 1)
  return nodes
}

export function formatDistSummary(files: DistOutputFile[]): string {
  const hasJs = files.some((f) => f.lang === 'js')
  return hasJs ? `${files.length} 个文件` : `${files.length} 个文件 · 0 B JS`
}

export function renderDistTree(options: {
  host: HTMLElement
  files: DistOutputFile[]
  activePath: string
  onSelect: (filePath: string) => void
}): void {
  const { host, files, activePath, onSelect } = options
  const nextKey = files.map((file) => `${file.path}:${file.sizeText}`).join('|')
  if (host.dataset.treeKey === nextKey) {
    const buttons = host.querySelectorAll<HTMLButtonElement>('button[data-file]')
    for (const btn of buttons) {
      const isActive = btn.dataset.file === activePath
      btn.classList.toggle('is-active', isActive)
      btn.setAttribute('aria-current', isActive ? 'true' : 'false')
    }
    return
  }
  host.dataset.treeKey = nextKey
  const nodes = buildDistTreeNodes(files)
  const frag = document.createDocumentFragment()

  for (const node of nodes) {
    if (node.kind === 'folder') {
      const row = document.createElement('div')
      row.className =
        'flex items-center gap-1.5 py-1 pr-2 text-xs font-mono text-muted-foreground select-none'
      row.style.paddingLeft = `${node.depth * 12 + 8}px`

      const icon = document.createElement('span')
      icon.className = 'i-lucide-folder-open text-xs text-primary/80 shrink-0'
      icon.setAttribute('aria-hidden', 'true')

      const name = document.createElement('span')
      name.className = 'truncate'
      name.textContent = node.name

      row.append(icon, name)
      frag.appendChild(row)
      continue
    }

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.dataset.file = node.filePath
    const isActive = node.filePath === activePath
    btn.className =
      'pg-tree-file w-full flex items-center justify-between gap-2 py-1.5 pr-2 rounded-md text-xs font-mono cursor-pointer text-left' +
      (isActive ? ' is-active' : '')
    btn.style.paddingLeft = `${node.depth * 12 + 8}px`
    btn.setAttribute('aria-current', isActive ? 'true' : 'false')
    btn.addEventListener('click', () => onSelect(node.filePath))

    const left = document.createElement('span')
    left.className = 'inline-flex items-center gap-1.5 min-w-0'

    const icon = document.createElement('span')
    icon.className = 'i-lucide-file-code-2 text-xs shrink-0'
    icon.setAttribute('aria-hidden', 'true')

    const name = document.createElement('span')
    name.className = 'truncate'
    name.textContent = node.name

    left.append(icon, name)

    const size = document.createElement('span')
    size.className = 'text-[10px] opacity-75 shrink-0'
    size.textContent = node.sizeText

    btn.append(left, size)
    frag.appendChild(btn)
  }

  host.replaceChildren(frag)
}
