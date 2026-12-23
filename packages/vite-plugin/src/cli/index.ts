#!/usr/bin/env node
import { formatCompileDiagnostic } from '@vue-static-template/core'
import { formatTimings } from '../assets/timings/index.js'
import { inspectSite } from '../dev/devtools/site.js'
import { checkSite } from './check.js'
import { typecheckSite } from './typecheck.js'
import { watchCheckSite, writeCheckOutput } from './watch/index.js'

function printHelp(): void {
  process.stdout.write(`Usage: vue-static <check|typecheck|inspect> [options]

Commands:
  check                Validate SFCs, routes, links and assets (add --full for in-memory build checks)
  typecheck            Run TypeScript checks across .ts and .vue files (syncs routes.d.ts automatically)
  inspect              Print per-page sizes plus per-component reactivity tier and reasons (use --format json)

Options:
  --root <dir>         Project root directory (default: current directory)
  --config <file>      Path to Vite config file
  --full               Run full in-memory route, prop, strictStatic, and link checks (no dist/ writes)
  -w, --watch          Watch project files and re-run \`check\` on changes (Ctrl+C to stop)
  --timings            Print a per-phase timing breakdown (check --full, inspect; included in --format json)
  --typecheck          Also run TypeScript checks across .ts and .vue files after \`check\`
  --format <type>      Output format: text (default) or json
  -h, --help           Show this help message
`)
}

interface ParsedCliArgs {
  command?: string
  root?: string
  configFile?: string
  full: boolean
  watch: boolean
  timings: boolean
  typecheck: boolean
  format: 'text' | 'json'
  help: boolean
}

function readRequiredFlagValue(args: string[], index: number, flag: string): string {
  const value = args[index + 1]
  if (!value || value.startsWith('-')) {
    throw new Error(`Missing value for ${flag}.`)
  }
  return value
}

function parseArgs(argv: string[]): ParsedCliArgs {
  const result: ParsedCliArgs = {
    full: false,
    watch: false,
    timings: false,
    typecheck: false,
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
    } else if (arg === '--typecheck') {
      result.typecheck = true
    } else if (arg === '--root') {
      result.root = readRequiredFlagValue(args, i++, '--root')
    } else if (arg.startsWith('--root=')) {
      const val = arg.slice('--root='.length)
      if (!val) throw new Error('Missing value for --root.')
      result.root = val
    } else if (arg === '--config') {
      result.configFile = readRequiredFlagValue(args, i++, '--config')
    } else if (arg.startsWith('--config=')) {
      const val = arg.slice('--config='.length)
      if (!val) throw new Error('Missing value for --config.')
      result.configFile = val
    } else if (arg === '--format') {
      const val = readRequiredFlagValue(args, i++, '--format')
      if (val === 'json' || val === 'text') result.format = val
      else throw new Error(`Unsupported --format value "${val}". Expected "text" or "json".`)
    } else if (arg.startsWith('--format=')) {
      const val = arg.slice('--format='.length)
      if (val === 'json' || val === 'text') result.format = val
      else throw new Error(`Unsupported --format value "${val}". Expected "text" or "json".`)
    } else {
      throw new Error(`Unknown option: ${arg}`)
    }
  }
  return result
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2))
  if (parsed.help || !parsed.command) {
    printHelp()
    return
  }
  if (parsed.watch && parsed.command !== 'check') {
    throw new Error('--watch is only supported with the "check" command.')
  }
  if (parsed.command === 'inspect') {
    const inspection = await inspectSite({
      root: parsed.root,
      configFile: parsed.configFile,
      timings: parsed.timings,
    })
    if (parsed.format === 'json') {
      process.stdout.write(`${JSON.stringify(inspection, null, 2)}\n`)
      return
    }
    const s = inspection.summary
    const unknownPart = s.unknownComponents > 0 ? ` / ${s.unknownComponents} unknown` : ''
    process.stdout.write(
      `[vue-static inspect] ${s.pages} pages (${s.staticPages} static), ${s.components} components (${s.staticComponents} static / ${s.erasedComponents} erased / ${s.runtimeComponents} runtime${unknownPart})\n`,
    )
    for (const c of inspection.components.filter((item) => item.tier === 'runtime')) {
      for (const r of c.reasons) {
        const sym = r.symbol ? `${r.symbol} ` : ''
        process.stdout.write(`  ${c.file}:${r.line ?? '?'} [${r.code}] ${sym}${r.message}\n`)
      }
    }
    if (inspection.timings)
      process.stdout.write(`${formatTimings(inspection.timings, 'inspect timings')}\n`)
    return
  }
  if (parsed.command === 'typecheck') {
    const res = await typecheckSite({
      root: parsed.root,
      configFile: parsed.configFile,
    })
    if (parsed.format === 'json') {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`)
    } else {
      for (const diag of res.diagnostics) {
        const out = diag.severity === 'error' ? process.stderr : process.stdout
        out.write(`${formatCompileDiagnostic(diag)}\n\n`)
      }
      const summary = `[vue-static typecheck] ${res.filesChecked} files (${res.vueFilesChecked} .vue), ${res.errorCount} error(s) in ${res.durationMs}ms\n`
      if (res.ok) process.stdout.write(summary)
      else process.stderr.write(summary)
    }
    process.exitCode = res.ok ? 0 : 1
    return
  }
  if (parsed.command !== 'check') {
    throw new Error(
      `Unknown command "${parsed.command}". Supported commands: "check", "typecheck", "inspect".`,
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
      typecheck: parsed.typecheck,
      timings: parsed.timings,
      format: parsed.format,
      signal: controller.signal,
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
  const tcRes = parsed.typecheck
    ? await typecheckSite({ root: parsed.root, configFile: parsed.configFile })
    : null

  const combinedOk = writeCheckOutput({
    res,
    tcRes,
    format: parsed.format,
    stdout: process.stdout,
    stderr: process.stderr,
  })
  process.exitCode = combinedOk ? 0 : 1
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err)
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
})
