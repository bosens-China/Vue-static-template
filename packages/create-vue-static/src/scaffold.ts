import fs from 'node:fs'
import path from 'node:path'
import { createBlogTemplate } from './templates/blog.js'
import { createMinimalTemplate } from './templates/minimal.js'
import type { PackageManager, TemplateName } from './templates/shared.js'

export type { PackageManager, TemplateName } from './templates/shared.js'

export type ScaffoldErrorCode =
  | 'INVALID_TEMPLATE'
  | 'INVALID_PACKAGE_MANAGER'
  | 'TARGET_NOT_DIRECTORY'
  | 'TARGET_NOT_EMPTY'

export class ScaffoldError extends Error {
  readonly code: ScaffoldErrorCode
  readonly hint?: string

  constructor(code: ScaffoldErrorCode, message: string, hint?: string) {
    super(message)
    this.name = 'ScaffoldError'
    this.code = code
    if (hint !== undefined) this.hint = hint
  }
}

export interface ScaffoldOptions {
  targetDir: string
  template?: TemplateName
  packageManager?: PackageManager
  force?: boolean
  packageName?: string
}

export interface ScaffoldResult {
  targetDir: string
  packageName: string
  template: TemplateName
  packageManager: PackageManager
  filesWritten: string[]
}

const VALID_TEMPLATES = new Set<TemplateName>(['minimal', 'blog'])
const VALID_PMS = new Set<PackageManager>(['pnpm', 'npm', 'yarn'])

export function isValidTemplate(value: string): value is TemplateName {
  return VALID_TEMPLATES.has(value as TemplateName)
}

export function isValidPackageManager(value: string): value is PackageManager {
  return VALID_PMS.has(value as PackageManager)
}

export function detectPackageManager(
  userAgent = process.env.npm_config_user_agent,
): PackageManager {
  if (userAgent?.startsWith('npm/')) return 'npm'
  if (userAgent?.startsWith('yarn/')) return 'yarn'
  return 'pnpm'
}

export function toValidPackageName(rawName: string): string {
  const normalized = rawName
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/^[._]+/, '')
    .replace(/[^a-z0-9-~]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  return normalized || 'vue-static-app'
}

function getTemplateFiles(
  template: TemplateName,
  packageName: string,
  pm: PackageManager,
): Record<string, string> {
  const ctx = { packageName, pm, template }
  return template === 'blog' ? createBlogTemplate(ctx) : createMinimalTemplate(ctx)
}

export function formatCdTarget(targetDir: string, cwd = process.cwd()): string | null {
  const absTarget = path.resolve(cwd, targetDir)
  const rel = path.relative(cwd, absTarget)
  if (!rel || rel === '.') return null
  const isOutside = rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)
  const display = isOutside ? absTarget : rel
  return /\s/.test(display) ? `"${display}"` : display
}

export function scaffoldProject(options: ScaffoldOptions): ScaffoldResult {
  const template: TemplateName = options.template ?? 'minimal'
  if (!isValidTemplate(template)) {
    throw new ScaffoldError(
      'INVALID_TEMPLATE',
      `Unsupported template "${String(template)}". Expected "minimal" or "blog".`,
      'Use --template minimal or --template blog.',
    )
  }

  const packageManager: PackageManager = options.packageManager ?? detectPackageManager()
  if (!isValidPackageManager(packageManager)) {
    throw new ScaffoldError(
      'INVALID_PACKAGE_MANAGER',
      `Unsupported package manager "${String(packageManager)}". Expected "pnpm", "npm", or "yarn".`,
      'Use --pm pnpm, --pm npm, or --pm yarn.',
    )
  }

  const targetDir = path.resolve(options.targetDir)
  if (fs.existsSync(targetDir)) {
    const stat = fs.statSync(targetDir)
    if (!stat.isDirectory()) {
      throw new ScaffoldError(
        'TARGET_NOT_DIRECTORY',
        `Target path "${targetDir}" exists and is not a directory.`,
        'Choose a different target path or remove the existing file.',
      )
    }
    const entries = fs.readdirSync(targetDir)
    if (entries.length > 0 && !options.force) {
      throw new ScaffoldError(
        'TARGET_NOT_EMPTY',
        `Target directory "${targetDir}" is not empty. Choose an empty directory or pass --force to overwrite template files.`,
        'Choose an empty directory or pass --force to overwrite template files.',
      )
    }
  } else {
    fs.mkdirSync(targetDir, { recursive: true })
  }

  const packageName = options.packageName
    ? toValidPackageName(options.packageName)
    : toValidPackageName(path.basename(targetDir))
  const files = getTemplateFiles(template, packageName, packageManager)
  const filesWritten: string[] = []

  for (const [relativePath, content] of Object.entries(files)) {
    const fullPath = path.join(targetDir, relativePath)
    fs.mkdirSync(path.dirname(fullPath), { recursive: true })
    fs.writeFileSync(fullPath, content, 'utf-8')
    filesWritten.push(relativePath)
  }

  filesWritten.sort()

  return {
    targetDir,
    packageName,
    template,
    packageManager,
    filesWritten,
  }
}
