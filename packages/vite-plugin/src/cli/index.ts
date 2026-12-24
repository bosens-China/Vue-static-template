#!/usr/bin/env node
import path from 'node:path'
import {
  VueStaticCompileError,
  enrichCompileDiagnostic,
  formatCompileDiagnostic,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import { formatTimings } from '../assets/timings/index.js'
import { inspectSite } from '../dev/devtools/site.js'
import { checkSite } from './check.js'
import { watchCheckSite, writeCheckOutput } from './watch/index.js'

const rawStdoutWrite = process.stdout.write.bind(process.stdout)
const cliStdout = {
  write: (chunk: string): boolean => rawStdoutWrite(chunk),
}

class CliUsageError extends Error {
  readonly code = 'CLI_USAGE_ERROR'
  readonly hint = 'Run `vue-static --help` to see supported commands and options.'
}

function detectRequestedFormat(argv: readonly string[]): 'text' | 'json' {
  let format: 'text' | 'json' = 'text'
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--format=json') format = 'json'
    else if (arg === '--format=text') format = 'text'
    else if (arg === '--format') {
      const next = argv[i + 1]
      if (next === 'json' || next === 'text') {
        format = next
        i++
      }
    }
  }
  return format
}

function extractConfigHintFile(argv: readonly string[]): string | undefined {
  let root: string | undefined
  let config: string | undefined
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (arg === '--root' && argv[i + 1] && !argv[i + 1]!.startsWith('-')) {
      root = argv[++i]
    } else if (arg.startsWith('--root=')) {
      root = arg.slice('--root='.length) || root
    } else if (arg === '--config' && argv[i + 1] && !argv[i + 1]!.startsWith('-')) {
      config = argv[++i]
    } else if (arg.startsWith('--config=')) {
      config = arg.slice('--config='.length) || config
    }
  }
  if (!config) return undefined
  return path.resolve(root ? path.resolve(root) : process.cwd(), config)
}

function toCliErrorDiagnostic(err: unknown, argv: readonly string[]): CompileDiagnostic {
  if (err instanceof VueStaticCompileError) {
    return enrichCompileDiagnostic({ ...err.diagnostic, severity: 'error' })
  }
  const message = err instanceof Error ? err.message : String(err)
  if (err instanceof CliUsageError) {
    return {
      code: err.code,
      severity: 'error',
      file: '',
      message,
      hint: err.hint,
    }
  }
  const meta =
    typeof err === 'object' && err !== null
      ? (err as {
          id?: unknown
          loc?: { file?: unknown; line?: unknown; column?: unknown }
        })
      : undefined
  const file =
    typeof meta?.loc?.file === 'string'
      ? meta.loc.file
      : typeof meta?.id === 'string'
        ? meta.id
        : extractConfigHintFile(argv)
  const isConfigError =
    /vite\.config|failed to load config|transform failed|parse/i.test(message) ||
    Boolean(file && /vite\.config/i.test(file))
  return {
    code: isConfigError ? 'CONFIG_LOAD_ERROR' : 'CLI_ERROR',
    severity: 'error',
    file: file ?? '',
    ...(typeof meta?.loc?.line === 'number' ? { line: meta.loc.line } : {}),
    ...(typeof meta?.loc?.column === 'number' ? { column: meta.loc.column } : {}),
    message,
    ...(isConfigError
      ? { hint: 'Fix the syntax or runtime error in your Vite config file and re-run.' }
      : {}),
  }
}

const HELP_TEXT = `Usage: vue-static <check|inspect> [options]

Commands:
  check                Validate SFCs, routes, links and assets (add --full for in-memory build checks)
  inspect              Print per-page sizes plus per-component reactivity tier and reasons (use --format json)

Options:
  --root <dir>         Project root directory (default: current directory)
  --config <file>      Path to Vite config file
  --full               Run full in-memory route, prop, strictStatic, and link checks (no dist/ writes)
  -w, --watch          Watch project files and re-run \`check\` on changes (Ctrl+C to stop)
  --timings            Print a per-phase timing breakdown (check --full, inspect; included in --format json)
  --verbose            Include full source/compiled code, usedFiles, and per-page reasons in \`inspect --format json\`
  --format <type>      Output format: text (default) or json
  -h, --help           Show this help message
`

function printHelp(): void {
  cliStdout.write(HELP_TEXT)
}

interface ParsedCliArgs {
  command?: string
  root?: string
  configFile?: string
  full: boolean
  watch: boolean
  timings: boolean
  verbose: boolean
  format: 'text' | 'json'
  help: boolean
}

function readRequiredFlagValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1]
  if (!value || value.startsWith('-')) {
    throw new CliUsageError(`Missing value for ${flag}.`)
  }
  return value
}

function parseArgs(argv: string[]): ParsedCliArgs {
  const result: ParsedCliArgs = {
    full: false,
    watch: false,
    timings: false,
    verbose: false,
    format: 'text',
    help: false,
  }
  const args = [...argv]
  if (args[0] && !args[0].startsWith('-')) {
    result.command = args.shift()
  }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (arg === '-h' || arg === '--help') {
      result.help = true
    } else if (arg === '--full') {
      result.full = true
    } else if (arg === '-w' || arg === '--watch') {
      result.watch = true
    } else if (arg === '--timings') {
      result.timings = true
    } else if (arg === '--verbose') {
      result.verbose = true
    } else if (arg === '--root') {
      result.root = readRequiredFlagValue(args, i++, '--root')
    } else if (arg.startsWith('--root=')) {
      const val = arg.slice('--root='.length)
      if (!val) throw new CliUsageError('Missing value for --root.')
      result.root = val
    } else if (arg === '--config') {
      result.configFile = readRequiredFlagValue(args, i++, '--config')
    } else if (arg.startsWith('--config=')) {
      const val = arg.slice('--config='.length)
      if (!val) throw new CliUsageError('Missing value for --config.')
      result.configFile = val
    } else if (arg === '--format') {
      const val = readRequiredFlagValue(args, i++, '--format')
      if (val === 'json' || val === 'text') result.format = val
      else
        throw new CliUsageError(`Unsupported --format value "${val}". Expected "text" or "json".`)
    } else if (arg.startsWith('--format=')) {
      const val = arg.slice('--format='.length)
      if (val === 'json' || val === 'text') result.format = val
      else
        throw new CliUsageError(`Unsupported --format value "${val}". Expected "text" or "json".`)
    } else {
      throw new CliUsageError(`Unknown option: ${arg}`)
    }
  }
  return result
}

async function main(rawArgs: string[]): Promise<void> {
  const parsed = parseArgs(rawArgs)
  if (parsed.help) {
    if (parsed.format === 'json') {
      cliStdout.write(`${JSON.stringify({ ok: true, help: HELP_TEXT }, null, 2)}\n`)
    } else {
      printHelp()
    }
    return
  }
  if (!parsed.command) {
    if (parsed.format === 'json') {
      throw new CliUsageError('Missing command. Expected one of: "check", "inspect".')
    }
    printHelp()
    return
  }
  if (parsed.watch && parsed.command !== 'check') {
    throw new CliUsageError('--watch is only supported with the "check" command.')
  }
  if (parsed.command === 'inspect') {
    const inspection = await inspectSite({
      root: parsed.root,
      configFile: parsed.configFile,
      timings: parsed.timings,
      includeCode: parsed.verbose,
    })
    if (parsed.format === 'json') {
      cliStdout.write(`${JSON.stringify(inspection, null, 2)}\n`)
      return
    }
    const s = inspection.summary
    const unknownPart = s.unknownComponents > 0 ? ` / ${s.unknownComponents} unknown` : ''
    cliStdout.write(
      `[vue-static inspect] ${s.pages} pages (${s.staticPages} static), ${s.components} components (${s.staticComponents} static / ${s.erasedComponents} erased / ${s.runtimeComponents} runtime${unknownPart})\n`,
    )
    for (const c of inspection.components.filter((item) => item.tier === 'runtime')) {
      for (const r of c.reasons) {
        const sym = r.symbol ? `${r.symbol} ` : ''
        cliStdout.write(`  ${c.file}:${r.line ?? '?'} [${r.code}] ${sym}${r.message}\n`)
      }
    }
    if (inspection.timings)
      cliStdout.write(`${formatTimings(inspection.timings, 'inspect timings')}\n`)
    return
  }
  if (parsed.command !== 'check') {
    throw new CliUsageError(
      `Unknown command "${parsed.command}". Supported commands: "check", "inspect".`,
    )
  }

  if (parsed.watch) {
    const controller = new AbortController()
    const stop = (): void => controller.abort()
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
    const handle = watchCheckSite({
      root: parsed.root,
      configFile: parsed.configFile,
      full: parsed.full,
      timings: parsed.timings,
      format: parsed.format,
      signal: controller.signal,
      stdout: cliStdout,
      stderr: process.stderr,
    })
    await handle.ready
    await new Promise<void>((resolve) => {
      if (controller.signal.aborted) {
        resolve()
        return
      }
      controller.signal.addEventListener('abort', () => resolve(), { once: true })
    })
    await handle.close()
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
    return
  }

  const res = await checkSite({
    root: parsed.root,
    configFile: parsed.configFile,
    full: parsed.full,
    timings: parsed.timings,
  })

  const ok = writeCheckOutput({
    res,
    format: parsed.format,
    stdout: cliStdout,
    stderr: process.stderr,
  })
  process.exitCode = ok ? 0 : 1
}

const rawArgs = process.argv.slice(2)
const requestedFormat = detectRequestedFormat(rawArgs)
if (requestedFormat === 'json') {
  process.stdout.write = process.stderr.write.bind(process.stderr) as typeof process.stdout.write
}

main(rawArgs).catch((err) => {
  if (requestedFormat === 'json') {
    const diag = toCliErrorDiagnostic(err, rawArgs)
    cliStdout.write(
      `${JSON.stringify({ ok: false, errorCount: 1, warningCount: 0, diagnostics: [diag] }, null, 2)}\n`,
    )
  } else if (err instanceof VueStaticCompileError) {
    process.stderr.write(`${formatCompileDiagnostic(enrichCompileDiagnostic(err.diagnostic))}\n`)
  } else {
    const message = err instanceof Error ? err.message : String(err)
    process.stderr.write(`${message}\n`)
  }
  process.exitCode = 1
})
