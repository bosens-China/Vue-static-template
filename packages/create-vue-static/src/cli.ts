#!/usr/bin/env node
import { createInterface } from 'node:readline/promises'
import {
  ScaffoldError,
  detectPackageManager,
  formatCdTarget,
  isValidPackageManager,
  isValidTemplate,
  scaffoldProject,
  type PackageManager,
  type ScaffoldErrorCode,
  type TemplateName,
} from './scaffold.js'
import { formatRunScript } from './templates/shared.js'
import { VERSION } from './version.js'

type OutputFormat = 'text' | 'json'

type CliErrorCode =
  | ScaffoldErrorCode
  | 'MISSING_FLAG_VALUE'
  | 'INVALID_FORMAT'
  | 'UNKNOWN_OPTION'
  | 'UNEXPECTED_ARGUMENT'
  | 'MISSING_TARGET_DIR'
  | 'SCAFFOLD_FAILED'

class CliError extends Error {
  readonly code: CliErrorCode
  readonly hint?: string

  constructor(code: CliErrorCode, message: string, hint?: string) {
    super(message)
    this.name = 'CliError'
    this.code = code
    if (hint !== undefined) this.hint = hint
  }
}

interface ParsedCliArgs {
  targetDir?: string
  template?: TemplateName
  packageManager?: PackageManager
  format: OutputFormat
  force: boolean
  help: boolean
  version: boolean
}

const HELP_TEXT = `Usage: create-vue-static <target-dir> [options]

Options:
  -t, --template <name>   Template to use: minimal (default) or blog
      --pm <name>         Package manager: pnpm, npm, or yarn
      --format <type>     Output format: text (default) or json
  -f, --force             Overwrite template files in a non-empty directory
  -v, --version           Show version number
  -h, --help              Show this help message

When <target-dir> is provided, scaffolding runs immediately with zero prompts.
`

function printHelp(): void {
  process.stdout.write(HELP_TEXT)
}

function detectRequestedFormat(argv: string[]): OutputFormat {
  let format: OutputFormat = 'text'
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--format') {
      const next = argv[i + 1]
      if (next === 'json' || next === 'text') {
        format = next
        i++
      }
    } else if (arg === '--format=json') {
      format = 'json'
    } else if (arg === '--format=text') {
      format = 'text'
    }
  }
  return format
}

function readFlagValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1]
  if (!value || value.startsWith('-')) {
    throw new CliError(
      'MISSING_FLAG_VALUE',
      `Missing value for ${flag}.`,
      `Pass a value after ${flag}. Run with --help to see valid options.`,
    )
  }
  return value
}

function parseTemplate(value: string): TemplateName {
  if (isValidTemplate(value)) return value
  throw new CliError(
    'INVALID_TEMPLATE',
    `Unsupported --template value "${value}". Expected "minimal" or "blog".`,
    'Use --template minimal or --template blog.',
  )
}

function parsePackageManager(value: string): PackageManager {
  if (isValidPackageManager(value)) return value
  throw new CliError(
    'INVALID_PACKAGE_MANAGER',
    `Unsupported --pm value "${value}". Expected "pnpm", "npm", or "yarn".`,
    'Use --pm pnpm, --pm npm, or --pm yarn.',
  )
}

function parseFormat(value: string): OutputFormat {
  if (value === 'text' || value === 'json') return value
  throw new CliError(
    'INVALID_FORMAT',
    `Unsupported --format value "${value}". Expected "text" or "json".`,
    'Use --format text or --format json.',
  )
}

function parseArgs(argv: string[]): ParsedCliArgs {
  const parsed: ParsedCliArgs = {
    format: 'text',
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
    } else if (arg === '--format') {
      parsed.format = parseFormat(readFlagValue(argv, i++, arg))
    } else if (arg.startsWith('--format=')) {
      parsed.format = parseFormat(arg.slice('--format='.length))
    } else if (arg.startsWith('-')) {
      throw new CliError(
        'UNKNOWN_OPTION',
        `Unknown option: ${arg}`,
        'Run with --help to see supported options.',
      )
    } else if (!parsed.targetDir) {
      parsed.targetDir = arg
    } else {
      throw new CliError(
        'UNEXPECTED_ARGUMENT',
        `Unexpected extra argument: ${arg}`,
        'Usage: create-vue-static <target-dir> [options]',
      )
    }
  }

  return parsed
}

async function promptMissingOptions(parsed: ParsedCliArgs): Promise<{
  targetDir: string
  template: TemplateName
}> {
  if (parsed.format === 'json' || !process.stdin.isTTY || !process.stdout.isTTY) {
    throw new CliError(
      'MISSING_TARGET_DIR',
      'Missing <target-dir>. Pass a directory explicitly in non-interactive environments: create-vue-static my-site --template minimal',
      parsed.format === 'json'
        ? 'create-vue-static my-site --template minimal --format json'
        : 'create-vue-static my-site --template minimal',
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

function formatErrorPayload(err: unknown): {
  code: CliErrorCode
  message: string
  hint?: string
} {
  if (err instanceof CliError || err instanceof ScaffoldError) {
    return {
      code: err.code,
      message: err.message,
      ...(err.hint ? { hint: err.hint } : {}),
    }
  }
  return {
    code: 'SCAFFOLD_FAILED',
    message: err instanceof Error ? err.message : String(err),
  }
}

async function main(argv: string[]): Promise<void> {
  const parsed = parseArgs(argv)
  if (parsed.help) {
    if (parsed.format === 'json') {
      process.stdout.write(`${JSON.stringify({ ok: true, help: HELP_TEXT }, null, 2)}\n`)
    } else {
      printHelp()
    }
    return
  }
  if (parsed.version) {
    if (parsed.format === 'json') {
      process.stdout.write(`${JSON.stringify({ ok: true, version: VERSION }, null, 2)}\n`)
    } else {
      process.stdout.write(`${VERSION}\n`)
    }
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

  if (parsed.format === 'json') {
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: true,
          targetDir: result.targetDir,
          packageName: result.packageName,
          template: result.template,
          packageManager: result.packageManager,
          files: result.filesWritten,
        },
        null,
        2,
      )}\n`,
    )
    return
  }

  const cdTarget = formatCdTarget(result.targetDir)
  process.stdout.write(
    `Created ${result.template} project "${result.packageName}" in ${result.targetDir} (${result.filesWritten.length} files).\n\n`,
  )
  process.stdout.write('Next steps:\n')
  if (cdTarget !== null) {
    process.stdout.write(`  cd ${cdTarget}\n`)
  }
  process.stdout.write(`  ${packageManager} install\n`)
  process.stdout.write(`  ${formatRunScript(packageManager, 'dev')}\n`)
  process.stdout.write(`  ${formatRunScript(packageManager, 'verify')}\n`)
  process.stdout.write(`  ${formatRunScript(packageManager, 'build')}\n`)
}

const rawArgv = process.argv.slice(2)

main(rawArgv).catch((err) => {
  if (detectRequestedFormat(rawArgv) === 'json') {
    process.stdout.write(
      `${JSON.stringify({ ok: false, error: formatErrorPayload(err) }, null, 2)}\n`,
    )
  } else {
    const message = err instanceof Error ? err.message : String(err)
    process.stderr.write(`${message}\n`)
  }
  process.exitCode = 1
})
