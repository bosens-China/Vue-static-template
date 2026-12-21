import { version } from '../package.json'

/**
 * Inlined at build time from this package's own `package.json`, so the CLI
 * `--version` output and the scaffolded framework dependency ranges always
 * track the release-please bumped version instead of a stale literal.
 */
export const VERSION: string = version
