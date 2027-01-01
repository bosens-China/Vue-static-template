import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const oxlintDocs: DocEntry[] = [
  {
    slug: 'oxlint',
    ...enDocMeta.oxlint!,
    sections: [
      {
        id: 'oxlint-and-check',
        heading: 'Minimal .oxlintrc.json & External Macro Guard',
        paragraphs: [
          'Create `.oxlintrc.json` at the repo root with the `typescript` and `vue` plugins enabled, and load `vite-plugin-vue-static/oxlint` via `jsPlugins` to block plain `.ts` / `.js` modules from importing compile-only macros (`usePage`, `href`, `definePageMeta`).',
          'Full two-way `.vue` template/script validation (undeclared identifiers, missing component imports, `useTemplateRef` checks, required props, dead links, and `strictStatic`) lives in `vue-static check --full`—no heavy ESLint template parser required.',
        ],
        codes: [
          {
            lang: 'json',
            title: '.oxlintrc.json',
            content: `{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["typescript", "vue"],
  "categories": { "correctness": "error" },
  "env": { "builtin": true, "browser": true },
  "ignorePatterns": ["dist/**", "node_modules/**", ".vue-static/**"],
  "rules": {
    "typescript/no-explicit-any": "error",
    "no-unused-vars": ["error", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }]
  },
  "overrides": [
    {
      "files": ["src/**/*.{ts,mts,js,mjs}"],
      "jsPlugins": [{ "name": "vue-static", "specifier": "vite-plugin-vue-static/oxlint" }],
      "rules": { "vue-static/no-external-compile-macro": "error" }
    }
  ]
}`,
          },
          {
            lang: 'bash',
            title: 'commands',
            content: `pnpm add -D oxlint
pnpm exec oxlint .
pnpm exec vue-static check --full`,
          },
        ],
        tip: {
          variant: 'default',
          title: 'Three-Layer Static Verification',
          body: 'Running `pnpm verify` chains `vue-static check --full` (templates & routes), `tsc --noEmit --runExternalCode` (types), and `oxlint .` (JS/TS rules & external macro guards). See [Diagnostics, CLI & Extensions](../api/diagnostics-and-cli.html).',
        },
      },
    ],
  },
]
