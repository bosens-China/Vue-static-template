import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { syncProjectRoutesDts, writeRoutesDtsIfChanged } from '../../src/routing/routes-dts.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

describe('routes.d.ts reliability helpers', () => {
  it('emits an actionable warning when writing routes.d.ts fails instead of swallowing errors', () => {
    const root = createTempProject({
      // Create a regular file at .vue-static so mkdirSync/writeFileSync fails
      '.vue-static': 'blocking-file',
    })
    const warnings: string[] = []
    const res = writeRoutesDtsIfChanged(root, 'export {}', (msg) => warnings.push(msg))
    expect(res).toBeNull()
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('Failed to write')
    expect(warnings[0]).toContain('routes.d.ts')

    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(writeRoutesDtsIfChanged(root, 'export {}')).toBeNull()
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy.mock.calls[0]?.[0]).toContain('routes.d.ts')
    } finally {
      spy.mockRestore()
    }
  })

  it('removes stale routes on rename and deletes routes.d.ts when the last page is removed', () => {
    const root = createTempProject({
      'src/pages/old-name.vue': '<template><p>Old</p></template>',
    })
    const dtsFile = path.join(root, '.vue-static', 'routes.d.ts')

    syncProjectRoutesDts({ root, pagesDirOption: 'src/pages' })
    expect(fs.readFileSync(dtsFile, 'utf-8')).toContain('"/old-name"')

    // Rename page
    fs.renameSync(
      path.join(root, 'src/pages/old-name.vue'),
      path.join(root, 'src/pages/new-name.vue'),
    )
    syncProjectRoutesDts({ root, pagesDirOption: 'src/pages' })
    const renamed = fs.readFileSync(dtsFile, 'utf-8')
    expect(renamed).toContain('"/new-name"')
    expect(renamed).not.toContain('"/old-name"')

    // Delete last page
    fs.unlinkSync(path.join(root, 'src/pages/new-name.vue'))
    const empty = syncProjectRoutesDts({ root, pagesDirOption: 'src/pages' })
    expect(empty.patterns).toEqual([])
    expect(fs.existsSync(dtsFile)).toBe(false)
  })
})
