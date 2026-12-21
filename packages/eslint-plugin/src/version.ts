import { version } from '../package.json'

/**
 * Inlined at build time from this package's own `package.json`, so plugin and
 * parser `meta.version` always track the release-please bumped version.
 */
export const VERSION: string = version
