import { version } from '../package.json'

/**
 * Inlined at build time from this package's own `package.json`, so the CLI
 * `--version` output always tracks `create-vue-static`'s own version
 * independently from the scaffolded framework dependency versions in
 * `template-versions.json`.
 */
export const VERSION: string = version
