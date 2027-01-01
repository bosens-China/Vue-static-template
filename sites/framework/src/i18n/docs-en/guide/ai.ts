import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const aiDocs: DocEntry[] = [
  {
    slug: 'ai',
    ...enDocMeta.ai!,
    sections: [
      {
        id: 'cli-self-check',
        heading: 'Structured Diagnostics & Non-Interactive CLI',
        paragraphs: [
          'After creating or editing files, have your AI assistant run the non-interactive scaffolder and JSON diagnostic commands directly. Every compile diagnostic includes source location, error code, fix hint, and docs URL for single-pass self-repair.',
        ],
        codes: [
          {
            lang: 'bash',
            title: 'cli-json',
            content: `# Non-interactive scaffold returning structured JSON
pnpm create vue-static my-site --template minimal --format json

# Full static check (batch routes, asset links, and external macro imports)
pnpm exec vue-static check --full --format json`,
          },
        ],
        tip: {
          title: 'Unified Pre-Commit Gate',
          body: 'The scaffolded `pnpm verify` script runs `vue-static check`, `tsc --noEmit --runExternalCode`, `oxlint`, and `vite build` in sequence. Add it to your project `AGENTS.md`.',
        },
      },
      {
        id: 'install-agent-skill',
        heading: 'Agent Skill & Online llms.txt',
        paragraphs: [
          'AI coding assistants default to standard Vue patterns like `onMounted`, `reactive`, or bare `<script>`. Install the built-in Agent Skill so tools such as Claude Code, Cursor, Codex, and Antigravity follow the syntax rules automatically and fetch docs on demand.',
        ],
        codes: [
          {
            lang: 'bash',
            title: 'skills-add',
            content: `# Project-level install (recommended; synced via skills-lock.json)
npx skills add bosens-China/Vue-static-template

# Global install or non-interactive target selection
npx skills add bosens-China/Vue-static-template -g
npx skills add bosens-China/Vue-static-template --skill vue-static-template -a claude-code cursor -y`,
          },
        ],
        table: {
          headers: ['Doc / Entry', 'How It Works', 'Location'],
          rows: [
            [
              '`skills/vue-static-template/SKILL.md`',
              'Offline syntax guardrails and verification commands for IDEs and CLIs',
              'Installed via `npx skills add`',
            ],
            [
              '`framework/llms.txt`',
              'Compact framework index guiding AI assistants to fetch individual pages',
              '[Open framework/llms.txt](../llms.txt)',
            ],
            [
              '`framework/llms-full.txt`',
              'Full merged plain-text framework reference for long-context prompts',
              '[Open framework/llms-full.txt](../llms-full.txt)',
            ],
            [
              'Per-page `.md` endpoints',
              'Clean Markdown per article (`framework/docs/<slug>.md`, `framework/api/<slug>.md`, `hooks/<slug>.md`, `lulu/<slug>.md`)',
              '[Plugin files option](../api/vite-plugin.html)',
            ],
          ],
        },
      },
      {
        id: 'canonical-rules',
        heading: 'Top 5 Authoring Rules for AI Prompts',
        paragraphs: [
          'Keep project `AGENTS.md` or system prompts lean with these five core rules; see [Templates, Slots & Static Syntax](./syntax.html) and [Compile Limits & Error Reference](./troubleshooting.html) for the full reference:',
        ],
        bullets: [
          '**Script & style blocks**: Use `<script setup lang="ts">` + native `<style>`/`<style scoped>` only (no bare `<script>`, Options API, JSX, or SCSS/Less).',
          '**Runtime imports**: Import `ref`/`computed`/`watch`/`href` from `vite-plugin-vue-static`; never import runtime symbols from `vue` inside `.vue` files (`import type` is allowed).',
          '**Event handlers**: Use `@event="fn"` or `@event="fn(arg)"` only (no inline assignments or anonymous arrow functions).',
          '**State & initialization**: Use `ref()` + top-level setup statements + `watchEffect()` (no `reactive()` or lifecycle hooks like `onMounted()`).',
          "**Internal links**: Always use `href('/docs/[slug]', { slug })` and `usePage()` (never hand-concatenate `.html` paths).",
        ],
      },
    ],
  },
]
