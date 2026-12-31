<script setup lang="ts">
const { isEn = false } = defineProps<{
  isEn?: boolean
}>()

const ariaLabel = isEn
  ? 'Compile-time pipeline: Vue 3 SFC compiled by Vite 8 into 0 B Static, 0 B Erasure, or 3.7 KB Signal output'
  : '编译期流水线：Vue 3 SFC 经 Vite 8 编译器按需输出 0 B Static、0 B Erasure 或 3.7 KB Signal 三级产物'

const compilerSub = isEn ? 'Zero VDOM · Zero Hydration' : '零 VDOM · 零水合 · 按需分层'
const tier1Sub = isEn ? 'Pure HTML + CSS' : '纯静态 HTML 直出'
const tier2Sub = isEn ? 'Direct DOM Ops' : '标量编译期擦除'
const tier3Sub = isEn ? 'Lazy Proxy Kernel' : '按需惰性响应式内核'
</script>

<template>
  <figure class="fw-hero-graphic" :aria-label="ariaLabel">
    <svg
      class="fw-hero-svg"
      viewBox="0 0 520 424"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      :aria-label="ariaLabel"
    >
      <defs>
        <pattern id="fw-hero-dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="var(--fw-border-strong)" opacity="0.5" />
        </pattern>
        <linearGradient
          id="fw-hero-glow"
          x1="260"
          y1="154"
          x2="260"
          y2="294"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stop-color="var(--fw-acc)" stop-opacity="0.16" />
          <stop offset="100%" stop-color="var(--fw-acc)" stop-opacity="0" />
        </linearGradient>
      </defs>

      <!-- Architectural canvas frame -->
      <rect
        x="4"
        y="4"
        width="512"
        height="416"
        rx="18"
        fill="var(--fw-surface)"
        stroke="var(--fw-rule)"
        stroke-width="1"
      />
      <rect x="4" y="4" width="512" height="416" rx="18" fill="url(#fw-hero-dots)" />
      <ellipse cx="260" cy="212" rx="190" ry="74" fill="url(#fw-hero-glow)" />

      <!-- Stage 1: Vue 3 SFC Source Card -->
      <g>
        <rect
          x="88"
          y="24"
          width="344"
          height="108"
          rx="12"
          fill="var(--fw-elevated)"
          stroke="var(--fw-border-strong)"
          stroke-width="1"
        />
        <line x1="88" y1="54" x2="432" y2="54" stroke="var(--fw-rule)" stroke-width="1" />
        <circle cx="106" cy="39" r="3" fill="var(--fw-border-strong)" />
        <circle cx="118" cy="39" r="3" fill="var(--fw-border-strong)" />
        <circle cx="130" cy="39" r="3" fill="var(--fw-border-strong)" />

        <text
          x="146"
          y="43"
          fill="var(--fw-ink)"
          font-family="var(--fw-mono)"
          font-size="11.5"
          font-weight="600"
        >
          Page.vue
        </text>

        <rect
          x="342"
          y="30"
          width="76"
          height="18"
          rx="9"
          fill="var(--fw-acc-wash)"
          stroke="var(--fw-acc-border)"
          stroke-width="1"
        />
        <text
          x="380"
          y="42.5"
          text-anchor="middle"
          fill="var(--fw-acc)"
          font-family="var(--fw-mono)"
          font-size="9.5"
          font-weight="650"
        >
          Vue 3 SFC
        </text>

        <!-- Minimal SFC code lines -->
        <text x="106" y="75" font-family="var(--fw-mono)" font-size="11" fill="var(--fw-ink-muted)">
          &lt;<tspan fill="var(--fw-acc)">script setup</tspan> lang="ts"&gt;
        </text>
        <text x="116" y="95" font-family="var(--fw-mono)" font-size="11" fill="var(--fw-ink)">
          const count = <tspan fill="var(--fw-acc)" font-weight="600">ref</tspan>(0)
        </text>
        <text
          x="106"
          y="115"
          font-family="var(--fw-mono)"
          font-size="11"
          fill="var(--fw-ink-muted)"
        >
          &lt;<tspan fill="var(--fw-ink-2)">button</tspan> @click="inc"&gt;{{
            '{' + '{ count }' + '}'
          }}&lt;/button&gt;
        </text>
      </g>

      <!-- Connector 1 -> 2 -->
      <path d="M260 132V168" stroke="var(--fw-acc)" stroke-width="1.5" stroke-dasharray="3 3" />
      <circle cx="260" cy="132" r="3" fill="var(--fw-acc)" />
      <path
        d="M255.5 162.5L260 168L264.5 162.5"
        stroke="var(--fw-acc)"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />

      <!-- Stage 2: Vite 8 Compiler Hub -->
      <g>
        <rect
          x="116"
          y="170"
          width="288"
          height="64"
          rx="14"
          fill="var(--fw-elevated)"
          stroke="var(--fw-acc)"
          stroke-width="1.5"
        />
        <rect
          x="130"
          y="184"
          width="36"
          height="36"
          rx="9"
          fill="var(--fw-acc-wash)"
          stroke="var(--fw-acc-border)"
          stroke-width="1"
        />
        <!-- Crisp geometric V + bolt mark -->
        <path
          d="M140 195L148 210L156 195"
          stroke="var(--fw-acc)"
          stroke-width="2.1"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M144.2 195L148 202L151.8 195"
          stroke="var(--fw-acc)"
          stroke-width="2.1"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        <text
          x="178"
          y="198"
          fill="var(--fw-ink)"
          font-family="var(--fw-sans)"
          font-size="13.5"
          font-weight="700"
        >
          Vite 8 Compiler
        </text>
        <text
          x="178"
          y="216"
          fill="var(--fw-acc)"
          font-family="var(--fw-mono)"
          font-size="10.5"
          font-weight="600"
        >
          {{ compilerSub }}
        </text>
      </g>

      <!-- Connector 2 -> 3 (3-branch smooth routing) -->
      <path
        d="M260 234V256Q260 264 252 264H104Q96 264 96 272V292"
        stroke="var(--fw-border-strong)"
        stroke-width="1.5"
      />
      <path d="M260 234V292" stroke="var(--fw-acc)" stroke-width="1.5" />
      <path
        d="M260 234V256Q260 264 268 264H416Q424 264 424 272V292"
        stroke="var(--fw-acc-border)"
        stroke-width="1.5"
      />
      <circle cx="96" cy="292" r="3" fill="var(--fw-border-strong)" />
      <circle cx="260" cy="292" r="3.5" fill="var(--fw-acc)" />
      <circle cx="424" cy="292" r="3.5" fill="var(--fw-acc)" />

      <!-- Stage 3: 3-Tier Progressive Output Ladder -->
      <!-- Tier 1: 0 B Static -->
      <g>
        <rect
          x="24"
          y="294"
          width="144"
          height="104"
          rx="12"
          fill="var(--fw-elevated)"
          stroke="var(--fw-rule)"
          stroke-width="1"
        />
        <rect x="36" y="306" width="46" height="17" rx="8.5" fill="var(--fw-surface-2)" />
        <text
          x="59"
          y="317.5"
          text-anchor="middle"
          fill="var(--fw-ink-muted)"
          font-family="var(--fw-mono)"
          font-size="9"
          font-weight="650"
        >
          TIER 1
        </text>
        <text
          x="36"
          y="344"
          fill="var(--fw-ink)"
          font-family="var(--fw-mono)"
          font-size="13.5"
          font-weight="700"
        >
          0 B Static
        </text>
        <text
          x="36"
          y="362"
          fill="var(--fw-ink-muted)"
          font-family="var(--fw-sans)"
          font-size="10.5"
        >
          {{ tier1Sub }}
        </text>
        <!-- Progressive ladder meter (1/3) -->
        <rect x="36" y="378" width="36" height="4" rx="2" fill="var(--fw-acc)" />
        <rect x="76" y="378" width="36" height="4" rx="2" fill="var(--fw-surface-2)" />
        <rect x="116" y="378" width="36" height="4" rx="2" fill="var(--fw-surface-2)" />
      </g>

      <!-- Tier 2: 0 B Erasure -->
      <g>
        <rect
          x="188"
          y="294"
          width="144"
          height="104"
          rx="12"
          fill="var(--fw-elevated)"
          stroke="var(--fw-acc-border)"
          stroke-width="1.25"
        />
        <rect x="200" y="306" width="46" height="17" rx="8.5" fill="var(--fw-acc-wash)" />
        <text
          x="223"
          y="317.5"
          text-anchor="middle"
          fill="var(--fw-acc)"
          font-family="var(--fw-mono)"
          font-size="9"
          font-weight="650"
        >
          TIER 2
        </text>
        <text
          x="200"
          y="344"
          fill="var(--fw-acc)"
          font-family="var(--fw-mono)"
          font-size="13.5"
          font-weight="700"
        >
          0 B Erasure
        </text>
        <text
          x="200"
          y="362"
          fill="var(--fw-ink-muted)"
          font-family="var(--fw-sans)"
          font-size="10.5"
        >
          {{ tier2Sub }}
        </text>
        <!-- Progressive ladder meter (2/3) -->
        <rect x="200" y="378" width="36" height="4" rx="2" fill="var(--fw-acc)" />
        <rect x="240" y="378" width="36" height="4" rx="2" fill="var(--fw-acc)" />
        <rect x="280" y="378" width="36" height="4" rx="2" fill="var(--fw-surface-2)" />
      </g>

      <!-- Tier 3: 3.7 KB Signal -->
      <g>
        <rect
          x="352"
          y="294"
          width="144"
          height="104"
          rx="12"
          fill="var(--fw-elevated)"
          stroke="var(--fw-acc)"
          stroke-width="1.25"
        />
        <rect x="364" y="306" width="46" height="17" rx="8.5" fill="var(--fw-acc-wash)" />
        <text
          x="387"
          y="317.5"
          text-anchor="middle"
          fill="var(--fw-acc)"
          font-family="var(--fw-mono)"
          font-size="9"
          font-weight="650"
        >
          TIER 3
        </text>
        <text
          x="364"
          y="344"
          fill="var(--fw-ink)"
          font-family="var(--fw-mono)"
          font-size="13.5"
          font-weight="700"
        >
          3.7 KB Signal
        </text>
        <text
          x="364"
          y="362"
          fill="var(--fw-ink-muted)"
          font-family="var(--fw-sans)"
          font-size="10.5"
        >
          {{ tier3Sub }}
        </text>
        <!-- Progressive ladder meter (3/3) -->
        <rect x="364" y="378" width="36" height="4" rx="2" fill="var(--fw-acc)" />
        <rect x="404" y="378" width="36" height="4" rx="2" fill="var(--fw-acc)" />
        <rect x="444" y="378" width="36" height="4" rx="2" fill="var(--fw-acc)" />
      </g>
    </svg>
  </figure>
</template>
