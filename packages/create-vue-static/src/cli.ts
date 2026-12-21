#!/usr/bin/env node
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import {
  detectPackageManager,
  isValidPackageManager,
  isValidTemplate,
  scaffoldProject,
  type PackageManager,
  type TemplateName,
} from './scaffold.js'
import { VERSION } from './version.js'

interface ParsedCliArgs {
  targetDir?: string
  template?: TemplateName
  packageManager?: PackageManager
  force: boolean
  help: boolean
  version: boolean
}

function printHelp(): void {
  process.stdout.write(`Usage: create-vue-static <target-dir> [options]

Options:
  -t, --template <name>   Template to use: minimal (default) or blog
      --pm <name>         Package manager: pnpm, npm, or yarn
  -f, --force             Overwrite template files in a non-empty directory
  -v, --version           Show version number
  -h, --help              Show this help message

When <target-dir> is provided, scaffolding runs immediately with zero prompts.
`)
}

function readFlagValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1]
  if (!value || value.startsWith('-')) {
    throw new Error(`Missing value for ${flag}.`)
  }
  return value
}

function parseTemplate(value: string): TemplateName {
  if (isValidTemplate(value)) return value
  throw new Error(`Unsupported --template value "${value}". Expected "minimal" or "blog".`)
}

function parsePackageManager(value: string): PackageManager {
  if (isValidPackageManager(value)) return value
  throw new Error(`Unsupported --pm value "${value}". Expected "pnpm", "npm", or "yarn".`)
}

function parseArgs(argv: string[]): ParsedCliArgs {
  const parsed: ParsedCliArgs = {
    force: false,
    help: false,
    version: false,
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (arg === '-h' || arg === '--help') {
      parsed.help = true
    } else if (arg === '-v' || arg === '--version') {
      parsed.version = true
    } else if (arg === '-f' || arg === '--force') {
      parsed.force = true
    } else if (arg === '-t' || arg === '--template') {
      parsed.template = parseTemplate(readFlagValue(argv, i++, arg))
    } else if (arg.startsWith('--template=')) {
      parsed.template = parseTemplate(arg.slice('--template='.length))
    } else if (arg === '--pm') {
      parsed.packageManager = parsePackageManager(readFlagValue(argv, i++, arg))
    } else if (arg.startsWith('--pm=')) {
      parsed.packageManager = parsePackageManager(arg.slice('--pm='.length))
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`)
    } else if (!parsed.targetDir) {
      parsed.targetDir = arg
    } else {
      throw new Error(`Unexpected extra argument: ${arg}`)
    }
  }

  return parsed
}

async function promptMissingOptions(parsed: ParsedCliArgs): Promise<{
  targetDir: string
  template: TemplateName
}> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      'Missing <target-dir>. Pass a directory explicitly in non-interactive environments: create-vue-static my-site --template minimal',
    )
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    const rawDir = (await rl.question('Project directory (my-vue-static-app): ')).trim()
    const targetDir = rawDir || 'my-vue-static-app'

    let template: TemplateName = parsed.template ?? 'minimal'
    if (!parsed.template) {
      const rawTemplate = (await rl.question('Template [minimal/blog] (minimal): '))
        .trim()
        .toLowerCase()
      if (rawTemplate) {
        template = parseTemplate(rawTemplate)
      }
    }

    return { targetDir, template }
  } finally {
    rl.close()
  }
}

function formatRunScript(pm: PackageManager, script: string): string {
  return pm === 'npm' ? `npm run ${script}` : `${pm} ${script}`
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2))
  if (parsed.help) {
    printHelp()
    return
  }
  if (parsed.version) {
    process.stdout.write(`${VERSION}\n`)
    return
  }

  const resolved = parsed.targetDir
    ? { targetDir: parsed.targetDir, template: parsed.template ?? 'minimal' }
    : await promptMissingOptions(parsed)

  const packageManager = parsed.packageManager ?? detectPackageManager()
  const result = scaffoldProject({
    targetDir: resolved.targetDir,
    template: resolved.template,
    packageManager,
    force: parsed.force,
  })

  const relDir = path.relative(process.cwd(), result.targetDir) || '.'
  process.stdout.write(
    `Created ${result.template} project "${result.packageName}" in ${result.targetDir} (${result.filesWritten.length} files).\n\n`,
  )
  process.stdout.write('Next steps:\n')
  if (relDir !== '.') {
    process.stdout.write(`  cd ${relDir}\n`)
  }
  process.stdout.write(`  ${packageManager} install\n`)
  process.stdout.write(`  ${formatRunScript(packageManager, 'dev')}\n`)
  process.stdout.write(`  ${formatRunScript(packageManager, 'check')}\n`)
  process.stdout.write(`  ${formatRunScript(packageManager, 'build')}\n`)
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err)
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
})
